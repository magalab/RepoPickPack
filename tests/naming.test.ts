import { describe, expect, it } from "vitest";

import { safeRepositoryPath, sanitizeArchiveName } from "../src/core/naming";

describe("archive paths", () => {
  it("cleans archive names", () => {
    expect(sanitizeArchiveName("my repo:<main>")).toBe("my-repo--main-");
    expect(sanitizeArchiveName("CON")).toBe("repository-pack");
  });

  it("normalizes safe paths and rejects traversal", () => {
    expect(safeRepositoryPath("/src\\index.ts")).toBe("src/index.ts");
    expect(() => safeRepositoryPath("../secret")).toThrow(/Unsafe/);
    expect(() => safeRepositoryPath("src/\u0007bell.ts")).toThrow(/Unsafe/);
    expect(() => safeRepositoryPath("src/\u007Fdel.ts")).toThrow(/Unsafe/);
  });
});
