import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { firefox } from "playwright";

const TIMEOUT_MS = 20_000;
const repositoryUrl = "https://github.com/octocat/Hello-World";
const packageJson = JSON.parse(await readFile("package.json", "utf8"));
const archivePath = resolve(
  `.output/repopickpack-${packageJson.version}-firefox.zip`,
);
const profilePath = await mkdtemp(join(tmpdir(), "repopickpack-firefox-"));

const reservePort = async () =>
  await new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close();
        reject(new Error("Firefox smoke could not reserve a TCP port."));
        return;
      }
      server.close((error) =>
        error ? reject(error) : resolvePort(address.port),
      );
    });
  });

const withTimeout = (promise, label, timeout = TIMEOUT_MS) => {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`${label} timed out after ${timeout} ms.`)),
        timeout,
      );
    }),
  ]).finally(() => clearTimeout(timer));
};

const probeBiDi = () =>
  new Promise((resolveProbe, rejectProbe) => {
    let probe;
    let timer;
    const finish = (callback, value) => {
      clearTimeout(timer);
      probe?.close();
      callback(value);
    };
    try {
      probe = new WebSocket(`ws://127.0.0.1:${port}/session`);
    } catch (error) {
      rejectProbe(error);
      return;
    }
    timer = setTimeout(
      () => finish(rejectProbe, new Error("Firefox BiDi probe timed out.")),
      1000,
    );
    probe.addEventListener("open", () => finish(resolveProbe), { once: true });
    probe.addEventListener(
      "error",
      () => finish(rejectProbe, new Error("Firefox BiDi is not ready.")),
      { once: true },
    );
  });

const waitForBiDi = async () => {
  const deadline = Date.now() + TIMEOUT_MS;
  let lastError;
  while (Date.now() < deadline) {
    try {
      await probeBiDi();
      return;
    } catch (error) {
      lastError = error;
      await new Promise((resolveWait) => setTimeout(resolveWait, 100));
    }
  }
  throw lastError ?? new Error("Firefox BiDi did not become ready.");
};

const port = await reservePort();
const firefoxProcess = spawn(
  firefox.executablePath(),
  [
    "--headless",
    "--profile",
    profilePath,
    "--remote-debugging-port",
    String(port),
  ],
  { stdio: ["ignore", "ignore", "pipe"] },
);

let diagnostics = "";
firefoxProcess.stderr.on("data", (chunk) => {
  diagnostics += chunk.toString();
});

let socket;
let commandId = 0;
const pending = new Map();

const command = (method, params) => {
  const id = ++commandId;
  return withTimeout(
    new Promise((resolveCommand, reject) => {
      pending.set(id, { resolve: resolveCommand, reject });
      socket.send(JSON.stringify({ id, method, params }));
    }),
    method,
  );
};

try {
  await withTimeout(
    Promise.race([
      waitForBiDi(),
      new Promise((_, reject) => {
        firefoxProcess.once("error", reject);
        firefoxProcess.once("exit", (code) =>
          reject(
            new Error(
              `Firefox exited before BiDi was ready (code ${String(code)}).`,
            ),
          ),
        );
      }),
    ]),
    "Firefox BiDi startup",
  );

  socket = new WebSocket(`ws://127.0.0.1:${port}/session`);
  await withTimeout(
    new Promise((resolveOpen, reject) => {
      socket.addEventListener("open", resolveOpen, { once: true });
      socket.addEventListener("error", reject, { once: true });
    }),
    "Firefox BiDi WebSocket",
  );
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    if (message.type === "error") {
      request.reject(new Error(`${message.error}: ${message.message}`));
    } else {
      request.resolve(message.result);
    }
  });

  const session = await command("session.new", { capabilities: {} });
  const installed = await command("webExtension.install", {
    extensionData: { type: "archivePath", path: archivePath },
  });
  const realms = await command("script.getRealms", {});
  const pageRealm = realms.realms.find((realm) => realm.type === "window");
  if (!pageRealm?.context)
    throw new Error("Firefox did not expose a page realm.");

  await command("browsingContext.navigate", {
    context: pageRealm.context,
    url: repositoryUrl,
    wait: "complete",
  });
  await new Promise((resolveWait) => setTimeout(resolveWait, 1500));

  const evaluation = await command("script.evaluate", {
    expression:
      'JSON.stringify({title: document.title, mounted: Boolean(document.querySelector("#repopickpack-root")), launchButtons: document.querySelectorAll("#repopickpack-root .rpp-launch").length})',
    target: { context: pageRealm.context },
    awaitPromise: true,
  });
  const result = JSON.parse(evaluation.result.value);
  if (!result.mounted || result.launchButtons !== 1) {
    throw new Error(
      `Firefox content-script smoke failed: ${JSON.stringify(result)}`,
    );
  }

  await command("webExtension.uninstall", { extension: installed.extension });
  await command("session.end", {});
  console.log(
    `Firefox ${session.capabilities.browserVersion} smoke passed: extension installed and mounted once on ${repositoryUrl}.`,
  );
} catch (error) {
  if (diagnostics) console.error(diagnostics.trim());
  throw error;
} finally {
  for (const request of pending.values()) {
    request.reject(
      new Error("Firefox smoke ended before the command completed."),
    );
  }
  socket?.close();
  firefoxProcess.kill("SIGTERM");
  await withTimeout(
    new Promise((resolveExit) => firefoxProcess.once("exit", resolveExit)),
    "Firefox shutdown",
    5000,
  ).catch(() => firefoxProcess.kill("SIGKILL"));
  await rm(profilePath, { recursive: true, force: true });
}
