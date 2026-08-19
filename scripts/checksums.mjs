import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const output = path.resolve(".output");
const files = (await readdir(output))
  .filter((name) => name.endsWith(".zip"))
  .sort((left, right) => left.localeCompare(right));
if (files.length !== 4) {
  throw new Error(`Expected 4 release ZIPs, found ${files.length}`);
}
const lines = [];
for (const filename of files) {
  const digest = createHash("sha256")
    .update(await readFile(path.join(output, filename)))
    .digest("hex");
  lines.push(`${digest}  ${filename}`);
}
await writeFile(
  path.join(output, "checksums-sha256.txt"),
  `${lines.join("\n")}\n`,
);
console.log(lines.join("\n"));
