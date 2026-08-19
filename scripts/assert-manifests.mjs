import { access, readFile } from "node:fs/promises";

const targets = ["chrome-mv3", "firefox-mv2", "edge-mv3"];
const allowedPermissions = new Set(["storage", "downloads"]);
const allowedHosts = new Set([
  "https://github.com/*",
  "https://api.github.com/*",
  "https://raw.githubusercontent.com/*",
]);
const iconSizes = ["16", "32", "48", "96", "128"];
for (const target of targets) {
  const path = `.output/${target}/manifest.json`;
  const manifest = JSON.parse(await readFile(path, "utf8"));
  const unexpected = (manifest.permissions ?? []).filter(
    (permission) =>
      !allowedPermissions.has(permission) &&
      !(target === "firefox-mv2" && allowedHosts.has(permission)),
  );
  if (unexpected.length > 0)
    throw new Error(
      `${target} has unexpected permissions: ${unexpected.join(", ")}`,
    );
  const matches =
    manifest.content_scripts?.flatMap((script) => script.matches ?? []) ?? [];
  if (!matches.includes("https://github.com/*/*"))
    throw new Error(`${target} is missing the expected content-script scope`);
  for (const size of iconSizes) {
    const iconPath = `icon/${size}.png`;
    if (manifest.icons?.[size] !== iconPath)
      throw new Error(`${target} is missing its ${size}px manifest icon`);
    await access(`.output/${target}/${iconPath}`);
  }
}
