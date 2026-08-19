import { describe, expect, it } from "vitest";

import {
  MAX_FILE_BYTES,
  MAX_PACK_FILES,
  validateFileBytes,
  validatePackFiles,
} from "../src/core/limits";
import type { RepositoryFile } from "../src/shared/types";

function file(index: number, size = 1): RepositoryFile {
  return {
    path: `src/file-${index}.ts`,
    size,
    blobSha: String(index),
    downloadUrl: `https://example.test/${index}`,
  };
}

describe("pack limits", () => {
  it("accepts a pack at the file-count boundary", () => {
    expect(() =>
      validatePackFiles(
        Array.from({ length: MAX_PACK_FILES }, (_, index) => file(index)),
      ),
    ).not.toThrow();
  });

  it("rejects too many files", () => {
    expect(() =>
      validatePackFiles(
        Array.from({ length: MAX_PACK_FILES + 1 }, (_, index) => file(index)),
      ),
    ).toThrow(/at most 500/);
  });

  it("rejects files over 100 MB", () => {
    expect(() => validatePackFiles([file(1, MAX_FILE_BYTES + 1)])).toThrow(
      /100 MB/,
    );
  });

  it("enforces the same limit on downloaded bytes", () => {
    expect(() =>
      validateFileBytes("unknown-size.bin", MAX_FILE_BYTES),
    ).not.toThrow();
    expect(() =>
      validateFileBytes("unknown-size.bin", MAX_FILE_BYTES + 1),
    ).toThrow(/100 MB/);
  });
});
