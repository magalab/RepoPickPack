import { describe, expect, it } from "vitest";

import { commonDirectories, filesUnderPrefix } from "../src/core/selection";
import type { RepositoryFile } from "../src/shared/types";

const files: RepositoryFile[] = [
  {
    path: "README.md",
    size: 1,
    blobSha: "a",
    downloadUrl: "https://example.test/a",
  },
  {
    path: "src/index.ts",
    size: 2,
    blobSha: "b",
    downloadUrl: "https://example.test/b",
  },
  {
    path: "src/core/a.ts",
    size: 3,
    blobSha: "c",
    downloadUrl: "https://example.test/c",
  },
];

describe("selection", () => {
  it("selects recursively by directory", () => {
    expect(filesUnderPrefix(files, "src").map((file) => file.path)).toEqual([
      "src/index.ts",
      "src/core/a.ts",
    ]);
  });

  it("discovers directory filters", () => {
    expect(commonDirectories(files)).toEqual(["src", "src/core"]);
  });
});
