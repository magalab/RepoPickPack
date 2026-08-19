import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { chromium, expect, test, type BrowserContext } from "@playwright/test";
import JSZip from "jszip";

const COMMIT_SHA = "0123456789abcdef0123456789abcdef01234567";
const repositoryHtml = `<!doctype html>
<html><head><meta charset="utf-8"><title>Mock repository</title></head>
<body><main><h1>acme/widgets</h1><p>Controlled fixture page</p></main></body></html>`;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

interface DownloadRecord {
  id: number;
  filename: string;
  state: string;
}

function completedDownload(value: unknown): DownloadRecord | null {
  if (!Array.isArray(value)) return null;
  for (const candidate of value as unknown[]) {
    if (
      isRecord(candidate) &&
      typeof candidate.id === "number" &&
      typeof candidate.filename === "string" &&
      candidate.state === "complete"
    ) {
      return {
        id: candidate.id,
        filename: candidate.filename,
        state: candidate.state,
      };
    }
  }
  return null;
}

async function launchExtension(): Promise<{
  context: BrowserContext;
  profile: string;
  downloadsPath: string;
}> {
  const localEdge =
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge";
  const usesEdge = existsSync(localEdge);
  const extensionPath = path.resolve(
    usesEdge ? ".output/edge-mv3" : ".output/chrome-mv3",
  );
  const profile = await mkdtemp(path.join(tmpdir(), "repopickpack-e2e-"));
  const downloadsPath = path.join(profile, "downloads");
  const defaultProfile = path.join(profile, "Default");
  await mkdir(defaultProfile, { recursive: true });
  await mkdir(downloadsPath, { recursive: true });
  await writeFile(
    path.join(defaultProfile, "Preferences"),
    JSON.stringify({
      download: {
        default_directory: downloadsPath,
        directory_upgrade: true,
        prompt_for_download: false,
      },
    }),
  );
  const context = await chromium.launchPersistentContext(profile, {
    ...(usesEdge ? { executablePath: localEdge } : { channel: "chromium" }),
    headless: true,
    acceptDownloads: true,
    downloadsPath,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
    ],
  });
  return { context, profile, downloadsPath };
}

async function mockRepository(context: BrowserContext): Promise<void> {
  await context.route("https://github.com/acme/widgets**", (route) =>
    route.fulfill({ contentType: "text/html", body: repositoryHtml }),
  );
  await context.route("https://api.github.com/repos/acme/widgets", (route) =>
    route.fulfill({ json: { default_branch: "main" } }),
  );
  await context.route(
    "https://api.github.com/repos/acme/widgets/commits/main",
    (route) => route.fulfill({ json: { sha: COMMIT_SHA } }),
  );
  await context.route(
    `https://api.github.com/repos/acme/widgets/git/trees/${COMMIT_SHA}?recursive=1`,
    (route) =>
      route.fulfill({
        json: {
          truncated: false,
          tree: [
            {
              path: "README.md",
              mode: "100644",
              type: "blob",
              sha: "blob-a",
              size: 12,
            },
            {
              path: "src/index.ts",
              mode: "100644",
              type: "blob",
              sha: "blob-b",
              size: 20,
            },
            {
              path: "src/index.test.ts",
              mode: "100644",
              type: "blob",
              sha: "blob-c",
              size: 25,
            },
          ],
        },
      }),
  );
}

test("mounts, pins a commit, applies rules, and remounts once", async () => {
  const { context, profile } = await launchExtension();
  try {
    await mockRepository(context);
    const page = await context.newPage();
    await page.goto("https://github.com/acme/widgets");
    const launch = page.getByRole("button", { name: "Pick & Pack" });
    await expect(launch).toHaveCount(1);
    await launch.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(`Pinned to ${COMMIT_SHA}`)).toBeVisible();
    await dialog.getByText("Smart Pick rules").click();
    await dialog.getByPlaceholder("src/**, README.md, LICENSE").fill("src/**");
    await dialog
      .getByPlaceholder("**/*.test.*, **/fixtures/**, **/*.map")
      .fill("**/*.test.*");
    await dialog.getByLabel("Minimum file size in MiB").fill("0.000019");
    await dialog.getByLabel("Maximum file size in MiB").fill("0.00002");
    await dialog.getByRole("button", { name: "Apply rules" }).click();
    await expect(dialog.getByText("1 matched · 2 excluded")).toBeVisible();
    await expect(
      dialog.locator('.rpp-list input[type="checkbox"]:checked'),
    ).toHaveCount(1);
    await dialog.getByRole("button", { name: "Invert" }).click();
    await expect(
      dialog.locator('.rpp-list input[type="checkbox"]:checked'),
    ).toHaveCount(2);
    await dialog.getByRole("button", { name: "Clear", exact: true }).click();
    await expect(
      dialog.locator('.rpp-list input[type="checkbox"]:checked'),
    ).toHaveCount(0);
    await dialog.getByRole("button", { name: "Select all" }).click();
    await expect(
      dialog.locator('.rpp-list input[type="checkbox"]:checked'),
    ).toHaveCount(3);
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await page.evaluate(() => {
      history.pushState({}, "", "/acme/widgets/tree/main/src");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await expect(page.getByRole("button", { name: "Pick & Pack" })).toHaveCount(
      1,
    );
  } finally {
    await context.close();
    await rm(profile, { recursive: true, force: true });
  }
});

test("downloads a ZIP and persists its completed task", async () => {
  const { context, profile } = await launchExtension();
  try {
    await mockRepository(context);
    const page = await context.newPage();
    await page.goto("https://github.com/acme/widgets");
    const worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent("serviceworker"));
    await worker.evaluate(
      ({ url, body }) => {
        const originalFetch = globalThis.fetch;
        globalThis.fetch = (input, init) => {
          const requestUrl =
            typeof input === "string"
              ? input
              : input instanceof URL
                ? input.href
                : input.url;
          return requestUrl === url
            ? Promise.resolve(
                new Response(body, {
                  status: 200,
                  headers: { "content-type": "text/plain" },
                }),
              )
            : originalFetch(input, init);
        };
      },
      {
        url: `https://raw.githubusercontent.com/acme/widgets/${COMMIT_SHA}/README.md`,
        body: "Hello pack!\n",
      },
    );
    await page.getByRole("button", { name: "Pick & Pack" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByPlaceholder("Filter paths").fill("README.md");
    await dialog.getByRole("button", { name: "Select visible" }).click();
    await dialog.getByRole("button", { name: "Download ZIP" }).click();
    await expect(dialog).not.toBeVisible({ timeout: 15_000 });

    await expect
      .poll(async () => {
        const records: unknown = await worker.evaluate(
          "chrome.downloads.search({})",
        );
        return completedDownload(records)?.state;
      })
      .toBe("complete");
    const downloadRecords: unknown = await worker.evaluate(
      "chrome.downloads.search({})",
    );
    const download = completedDownload(downloadRecords);
    if (!download) throw new Error("Completed browser download was not found");
    // Playwright stores accepted downloads under an internal UUID; the archive
    // content and browser download completion are authoritative in this test.
    const zip = await JSZip.loadAsync(await readFile(download.filename));
    expect(await zip.file("README.md")?.async("string")).toBe("Hello pack!\n");
    const manifest = JSON.parse(
      (await zip.file(".repopickpack/manifest.json")?.async("string")) ?? "{}",
    ) as {
      source: { commitSha: string };
      files: Array<{ path: string; status: string }>;
    };
    expect(manifest.source.commitSha).toBe(COMMIT_SHA);
    expect(manifest.files).toContainEqual(
      expect.objectContaining({ path: "README.md", status: "included" }),
    );

    const stored: unknown = await worker.evaluate(
      'chrome.storage.local.get(["packTasksV1", "downloadHistoryV1"])',
    );
    if (!isRecord(stored))
      throw new Error("Extension storage result was invalid");
    expect(stored.packTasksV1).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ status: "completed" }),
      ]),
    );
    expect(stored.downloadHistoryV1).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ status: "completed" }),
      ]),
    );
    await worker.evaluate(
      `chrome.downloads.removeFile(${download.id}).then(() => chrome.downloads.erase({ id: ${download.id} }))`,
    );
  } finally {
    await context.close();
    await rm(profile, { recursive: true, force: true });
  }
});

test("cancels an active fetch and persists the cancelled task", async () => {
  const { context, profile } = await launchExtension();
  try {
    await mockRepository(context);
    const page = await context.newPage();
    await page.goto("https://github.com/acme/widgets");
    const worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent("serviceworker"));
    await worker.evaluate((url) => {
      const workerGlobal = globalThis as typeof globalThis & {
        __rppFetchStarted?: boolean;
      };
      const originalFetch = globalThis.fetch;
      globalThis.fetch = (input, init) => {
        const requestUrl =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.href
              : input.url;
        if (requestUrl !== url) return originalFetch(input, init);
        workerGlobal.__rppFetchStarted = true;
        return new Promise<Response>((_resolve, reject) => {
          const rejectAbort = (): void =>
            reject(new DOMException("Aborted", "AbortError"));
          if (init?.signal?.aborted) rejectAbort();
          else
            init?.signal?.addEventListener("abort", rejectAbort, {
              once: true,
            });
        });
      };
    }, `https://raw.githubusercontent.com/acme/widgets/${COMMIT_SHA}/README.md`);

    await page.getByRole("button", { name: "Pick & Pack" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByPlaceholder("Filter paths").fill("README.md");
    await dialog.getByRole("button", { name: "Select visible" }).click();
    await dialog.getByRole("button", { name: "Download ZIP" }).click();
    await expect
      .poll(() => worker.evaluate("Boolean(globalThis.__rppFetchStarted)"))
      .toBe(true);
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog.getByText("Download cancelled.")).toBeVisible();
    await expect
      .poll(async () => {
        const stored: unknown = await worker.evaluate(
          'chrome.storage.local.get("packTasksV1")',
        );
        if (!isRecord(stored) || !Array.isArray(stored.packTasksV1))
          return null;
        const task = (stored.packTasksV1 as unknown[]).find(
          (entry) => isRecord(entry) && entry.status === "cancelled",
        );
        return isRecord(task) ? task.status : null;
      })
      .toBe("cancelled");
  } finally {
    await context.close();
    await rm(profile, { recursive: true, force: true });
  }
});

test("saves, restores, and clears options in extension storage", async () => {
  const { context, profile } = await launchExtension();
  try {
    const worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent("serviceworker"));
    const workerUrl = new URL(worker.url());
    const extensionOrigin = `${workerUrl.protocol}//${workerUrl.host}`;
    const page = await context.newPage();
    await page.goto(`${extensionOrigin}/options.html`);
    const token = page.getByLabel("GitHub personal access token");
    const manifest = page.getByLabel(/Include/);
    await token.fill("test-token-that-is-never-exported");
    await manifest.uncheck();
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.getByText("Settings saved.")).toBeVisible();

    await page.reload();
    await expect(token).toHaveValue("test-token-that-is-never-exported");
    await expect(manifest).not.toBeChecked();
    await page.getByRole("button", { name: "Clear token" }).click();
    await expect(page.getByText("Token cleared.")).toBeVisible();
    await expect(token).toHaveValue("");

    const stored: unknown = await worker.evaluate(
      'chrome.storage.local.get("settingsV1")',
    );
    if (!isRecord(stored) || !isRecord(stored.settingsV1))
      throw new Error("Settings storage result was invalid");
    expect(stored.settingsV1.token).toBe("");
    expect(stored.settingsV1.includeManifest).toBe(false);
  } finally {
    await context.close();
    await rm(profile, { recursive: true, force: true });
  }
});
