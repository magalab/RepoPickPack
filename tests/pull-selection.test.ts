import { describe, expect, it, vi } from "vitest";

import { preparePullSelection } from "../src/github-page/pull-selection";
import type { PullRequestInfo, RepositoryFile } from "../src/shared/types";

const file = (path: string): RepositoryFile => ({
  path,
  size: 1,
  blobSha: `blob-${path}`,
  downloadUrl: `https://raw.githubusercontent.com/acme/widgets/${"a".repeat(40)}/${path}`,
});

const pull: PullRequestInfo = {
  number: 42,
  baseSha: "b".repeat(40),
  headSha: "a".repeat(40),
  baseOwner: "acme",
  baseRepo: "widgets",
  headOwner: "contributor",
  headRepo: "widgets-fork",
  mergeCommitSha: "c".repeat(40),
  files: [
    { path: "new.ts", status: "added", additions: 1, deletions: 0, changes: 1 },
    {
      path: "renamed.ts",
      previousPath: "old.ts",
      status: "renamed",
      additions: 1,
      deletions: 1,
      changes: 2,
    },
    {
      path: "gone.ts",
      status: "removed",
      additions: 0,
      deletions: 1,
      changes: 1,
    },
  ],
  partial: false,
  paginated: false,
};

describe("pull request selection", () => {
  it("uses the fork head and records deletions without content", async () => {
    const getFiles = vi.fn().mockResolvedValue({
      files: [file("new.ts"), file("renamed.ts")],
      truncated: false,
      usedFallback: false,
    });
    const result = await preparePullSelection(
      { getFiles },
      pull,
      "head",
      false,
    );
    expect(result.repository).toEqual(
      expect.objectContaining({
        owner: "contributor",
        commitSha: "a".repeat(40),
      }),
    );
    expect(result.files.map((entry) => entry.path)).toEqual([
      "new.ts",
      "renamed.ts",
    ]);
    expect(
      result.skipped.find((entry) => entry.path === "gone.ts")?.reason,
    ).toContain("Deleted");
  });

  it("maps a rename to its previous path at the base commit", async () => {
    const getFiles = vi.fn().mockResolvedValue({
      files: [file("old.ts"), file("gone.ts")],
      truncated: false,
      usedFallback: false,
    });
    const result = await preparePullSelection(
      { getFiles },
      pull,
      "base",
      false,
    );
    expect(result.files.map((entry) => entry.path)).toEqual(["old.ts"]);
    expect(
      result.skipped.find((entry) => entry.path === "new.ts")?.reason,
    ).toContain("base");
    expect(
      result.skipped.find((entry) => entry.path === "gone.ts")?.reason,
    ).toContain("Deleted");
  });

  it("reads an available merge commit from the base repository", async () => {
    const getFiles = vi.fn().mockResolvedValue({
      files: [file("new.ts"), file("renamed.ts")],
      truncated: false,
      usedFallback: false,
    });
    const result = await preparePullSelection(
      { getFiles },
      pull,
      "merge",
      false,
    );

    expect(result.repository).toEqual(
      expect.objectContaining({
        owner: "acme",
        repo: "widgets",
        commitSha: "c".repeat(40),
        resolvedRef: "pull/42/merge",
      }),
    );
    expect(result.files.map((entry) => entry.path)).toEqual([
      "new.ts",
      "renamed.ts",
    ]);
  });

  it("does not silently fall back when the merge commit is unavailable", async () => {
    const withoutMergeCommit = structuredClone(pull);
    delete withoutMergeCommit.mergeCommitSha;
    await expect(
      preparePullSelection(
        { getFiles: vi.fn() },
        withoutMergeCommit,
        "merge",
        false,
      ),
    ).rejects.toThrow("no accessible merge commit");
  });
});
