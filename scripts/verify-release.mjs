import { readFile } from "node:fs/promises";
import path from "node:path";

import JSZip from "jszip";

const root = process.cwd();
const packageJson = JSON.parse(
  await readFile(path.join(root, "package.json"), "utf8"),
);
const version = packageJson.version;
const requestedTag = process.argv[2] ?? `v${version}`;
if (requestedTag !== `v${version}`) {
  throw new Error(
    `Release tag ${requestedTag} does not match package version v${version}`,
  );
}

const targets = [
  { browser: "chrome", manifestVersion: 3 },
  { browser: "firefox", manifestVersion: 2 },
  { browser: "edge", manifestVersion: 3 },
];
const iconSizes = ["16", "32", "48", "96", "128"];

for (const target of targets) {
  const filename = `repopickpack-${version}-${target.browser}.zip`;
  const bytes = await readFile(path.join(root, ".output", filename));
  const zip = await JSZip.loadAsync(bytes);
  const manifestFile = zip.file("manifest.json");
  if (!manifestFile) throw new Error(`${filename} has no manifest.json`);
  const manifest = JSON.parse(await manifestFile.async("string"));
  if (manifest.version !== version) {
    throw new Error(`${filename} manifest version is ${manifest.version}`);
  }
  if (manifest.manifest_version !== target.manifestVersion) {
    throw new Error(
      `${filename} uses Manifest V${manifest.manifest_version}, expected V${target.manifestVersion}`,
    );
  }
  for (const required of ["background.js", "options.html", "popup.html"]) {
    if (!zip.file(required))
      throw new Error(`${filename} is missing ${required}`);
  }
  for (const size of iconSizes) {
    const iconPath = `icon/${size}.png`;
    if (manifest.icons?.[size] !== iconPath || !zip.file(iconPath)) {
      throw new Error(`${filename} is missing its ${size}px icon`);
    }
  }

  const backgroundEntries =
    target.manifestVersion === 2
      ? manifest.background?.scripts
      : [manifest.background?.service_worker];
  if (!backgroundEntries?.includes("background.js")) {
    throw new Error(`${filename} does not register background.js`);
  }

  const action =
    target.manifestVersion === 2 ? manifest.browser_action : manifest.action;
  if (action?.default_popup !== "popup.html") {
    throw new Error(`${filename} does not register popup.html`);
  }
  if (manifest.options_ui?.page !== "options.html") {
    throw new Error(`${filename} does not register options.html`);
  }

  const githubContentScript = manifest.content_scripts?.find(
    (entry) =>
      entry.matches?.includes("https://github.com/*/*") &&
      entry.js?.includes("content-scripts/github.js"),
  );
  if (!githubContentScript) {
    throw new Error(`${filename} does not register the GitHub content script`);
  }
  if (target.browser === "firefox") {
    const gecko = manifest.browser_specific_settings?.gecko;
    if (gecko?.strict_min_version !== "140.0") {
      throw new Error(
        `${filename} does not target the consent-capable Firefox baseline`,
      );
    }
    const dataPermissions = gecko?.data_collection_permissions;
    if (
      !dataPermissions?.required?.includes("websiteActivity") ||
      !dataPermissions?.optional?.includes("authenticationInfo")
    ) {
      throw new Error(`${filename} has incomplete Firefox data disclosures`);
    }
  }
}

const sourcesName = `repopickpack-${version}-sources.zip`;
const sources = await JSZip.loadAsync(
  await readFile(path.join(root, ".output", sourcesName)),
);
for (const required of [
  "package.json",
  "package-lock.json",
  "LICENSE",
  "BUILDING.md",
  ".nvmrc",
  ".oxlintrc.json",
  ".oxfmtrc.json",
  "wxt.config.ts",
]) {
  if (!sources.file(required))
    throw new Error(`${sourcesName} is missing ${required}`);
}
const forbiddenPrefixes = [
  "tmp/",
  ".git/",
  "node_modules/",
  ".output/",
  "coverage/",
];
const forbiddenFiles = Object.keys(sources.files).filter((name) =>
  forbiddenPrefixes.some((prefix) => name.startsWith(prefix)),
);
if (forbiddenFiles.length > 0) {
  throw new Error(
    `${sourcesName} contains local/generated paths: ${forbiddenFiles.join(", ")}`,
  );
}
if (Object.keys(sources.files).some((name) => /^\.env(?:\.|$)/.test(name))) {
  throw new Error(`${sourcesName} contains an environment file`);
}

console.log(`Verified release v${version}: 3 extension ZIPs and 1 source ZIP`);
