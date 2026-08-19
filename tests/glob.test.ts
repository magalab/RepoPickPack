import { describe, expect, it } from "vitest";

import { compileGlob, filterByRules, parseRuleList } from "../src/core/glob";
import type { RepositoryFile } from "../src/shared/types";

const files: RepositoryFile[] = [
  {
    path: "README.md",
    size: 1,
    blobSha: "a",
    downloadUrl: "https://example.test/a",
  },
  {
    path: ".github/workflows/ci.yml",
    size: 1,
    blobSha: "b",
    downloadUrl: "https://example.test/b",
  },
  {
    path: "src/index.ts",
    size: 1,
    blobSha: "c",
    downloadUrl: "https://example.test/c",
  },
  {
    path: "src/index.test.ts",
    size: 1,
    blobSha: "d",
    downloadUrl: "https://example.test/d",
  },
  {
    path: "src/core/a.ts",
    size: 1,
    blobSha: "e",
    downloadUrl: "https://example.test/e",
  },
];

describe("glob rules", () => {
  it("parses comma and newline separated rules", () => {
    expect(parseRuleList(" /src/**, README.md\nLICENSE ")).toEqual([
      "src/**",
      "README.md",
      "LICENSE",
    ]);
  });

  it("matches double-star at root and nested levels", () => {
    const testPattern = compileGlob("**/*.test.*");
    expect(testPattern.test("index.test.ts")).toBe(true);
    expect(testPattern.test("src/index.test.ts")).toBe(true);
  });

  it("keeps star within one path segment", () => {
    const pattern = compileGlob("src/*.ts");
    expect(pattern.test("src/index.ts")).toBe(true);
    expect(pattern.test("src/core/a.ts")).toBe(false);
  });

  it("matches dot files and applies exclusion after inclusion", () => {
    const result = filterByRules(files, {
      include: ["src/**", ".github/**"],
      exclude: ["**/*.test.*"],
    });
    expect(result.included.map((file) => file.path)).toEqual([
      ".github/workflows/ci.yml",
      "src/index.ts",
      "src/core/a.ts",
    ]);
    expect(result.excluded.map((file) => file.path)).toContain(
      "src/index.test.ts",
    );
  });

  it("uses case-sensitive repository paths", () => {
    expect(compileGlob("readme.md").test("README.md")).toBe(false);
  });

  it("applies inclusive size bounds and separates unknown sizes", () => {
    const sizedFiles = [
      { ...files[0]!, size: 10 },
      { ...files[1]!, size: 20 },
      { ...files[2]!, size: null },
    ];
    const result = filterByRules(sizedFiles, {
      include: [],
      exclude: [],
      minBytes: 10,
      maxBytes: 10,
    });
    expect(result.included.map((file) => file.path)).toEqual(["README.md"]);
    expect(result.unknownSize.map((file) => file.path)).toEqual([
      "src/index.ts",
    ]);
  });
});
