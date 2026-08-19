import { describe, expect, it, vi } from "vitest";

import { collectPullFiles } from "../src/adapters/github/api";
import { parseGitHubUrl } from "../src/adapters/github/url-parser";

const file = (index: number) => ({
  filename: `src/file-${index}.ts`,
  status: index === 0 ? "renamed" : "modified",
  ...(index === 0 ? { previous_filename: "src/old.ts" } : {}),
  additions: 1,
  deletions: 1,
  changes: 2,
});

describe("pull request provider", () => {
  it("parses pull request routes and ignores route suffixes", () => {
    expect(
      parseGitHubUrl("https://github.com/acme/widgets/pull/42/files"),
    ).toEqual({
      owner: "acme",
      repo: "widgets",
      pullNumber: 42,
    });
  });

  it("paginates changed files and preserves rename metadata", async () => {
    const load = vi.fn((page: number) =>
      Promise.resolve(
        page === 1
          ? Array.from({ length: 100 }, (_, index) => file(index))
          : [file(100)],
      ),
    );
    const result = await collectPullFiles(load);
    expect(result.partial).toBe(false);
    expect(result.files).toHaveLength(101);
    expect(result.files[0]).toEqual(
      expect.objectContaining({
        path: "src/file-0.ts",
        previousPath: "src/old.ts",
        status: "renamed",
      }),
    );
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("marks a full 3000-file response as potentially partial", async () => {
    const result = await collectPullFiles((page) =>
      Promise.resolve(
        Array.from({ length: 100 }, (_, index) =>
          file((page - 1) * 100 + index),
        ),
      ),
    );
    expect(result.files).toHaveLength(3000);
    expect(result.partial).toBe(true);
  });
});
