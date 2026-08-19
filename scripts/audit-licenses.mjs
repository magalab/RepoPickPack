import { readFile } from "node:fs/promises";

const lock = JSON.parse(await readFile("package-lock.json", "utf8"));
const allowed = new Set([
  "(MIT AND Zlib)",
  "(MIT OR GPL-3.0-or-later)",
  "Apache-2.0",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "BlueOak-1.0.0",
  "ISC",
  "MIT",
  "Python-2.0",
]);
const packages = Object.entries(lock.packages).filter(([path]) => path !== "");
const failures = packages.filter(
  ([, metadata]) => !allowed.has(licenseExpression(metadata.license)),
);
if (failures.length > 0) {
  const details = failures
    .map(
      ([path, metadata]) => `${path}: ${licenseExpression(metadata.license)}`,
    )
    .join("\n");
  throw new Error(`Unreviewed dependency licenses:\n${details}`);
}

console.log(
  `Verified ${packages.length} locked dependency license declarations (${allowed.size} approved expressions).`,
);

function licenseExpression(value) {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && typeof value.type === "string") {
    return value.type;
  }
  return "missing";
}
