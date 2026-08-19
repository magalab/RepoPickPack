import { describe, expect, it, vi } from "vitest";

import {
  GitHubTreeLimitError,
  scopeFilesToPath,
  walkGitTree,
} from "../src/adapters/github/api";
import type { RepositoryFile } from "../src/shared/types";

describe("walkGitTree", () => {
  it("scopes repository files to a tree or blob path hint", () => {
    const files: RepositoryFile[] = [
      {
        path: "src/index.ts",
        size: 1,
        blobSha: "a",
        downloadUrl: "https://example.test/a",
      },
      {
        path: "src/core/a.ts",
        size: 1,
        blobSha: "b",
        downloadUrl: "https://example.test/b",
      },
      {
        path: "README.md",
        size: 1,
        blobSha: "c",
        downloadUrl: "https://example.test/c",
      },
    ];
    expect(scopeFilesToPath(files, "src").map((file) => file.path)).toEqual([
      "src/index.ts",
      "src/core/a.ts",
    ]);
    expect(
      scopeFilesToPath(files, "README.md").map((file) => file.path),
    ).toEqual(["README.md"]);
  });

  it("walks directories and preserves complete paths", async () => {
    const load = vi.fn((sha: string) => {
      if (sha === "root")
        return Promise.resolve({
          truncated: false,
          tree: [
            { path: "README.md", mode: "100644", type: "blob", sha: "a" },
            { path: "src", mode: "040000", type: "tree", sha: "src" },
          ],
        });
      return Promise.resolve({
        truncated: false,
        tree: [{ path: "index.ts", mode: "100644", type: "blob", sha: "b" }],
      });
    });
    const files = await walkGitTree("root", load);
    expect(files.map((file) => file.path).sort()).toEqual([
      "README.md",
      "src/index.ts",
    ]);
  });

  it("fails instead of claiming completeness when a directory is truncated", async () => {
    await expect(
      walkGitTree("root", () => Promise.resolve({ truncated: true, tree: [] })),
    ).rejects.toBeInstanceOf(GitHubTreeLimitError);
  });

  it("enforces the configured safety limit", async () => {
    await expect(
      walkGitTree(
        "root",
        () =>
          Promise.resolve({
            truncated: false,
            tree: [
              { path: "a", mode: "100644", type: "blob", sha: "a" },
              { path: "b", mode: "100644", type: "blob", sha: "b" },
            ],
          }),
        1,
      ),
    ).rejects.toBeInstanceOf(GitHubTreeLimitError);
  });
});
