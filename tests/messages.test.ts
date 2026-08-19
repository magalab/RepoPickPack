import { describe, expect, it } from "vitest";

import {
  isAllowedDownloadUrl,
  isGitHubPageUrl,
  isRuntimeMessage,
} from "../src/shared/messages";

describe("runtime message validation", () => {
  it("accepts a well-formed cancel request", () => {
    expect(
      isRuntimeMessage({ type: "RPP_CANCEL_PACK", taskId: "task-1234" }),
    ).toBe(true);
  });

  it("rejects malformed task identifiers", () => {
    expect(isRuntimeMessage({ type: "RPP_CANCEL_PACK", taskId: "x" })).toBe(
      false,
    );
  });

  it("requires the start task identifier", () => {
    expect(
      isRuntimeMessage({
        type: "RPP_START_PACK",
        payload: {
          repository: {
            owner: "acme",
            repo: "widgets",
            resolvedRef: "main",
            commitSha: "abc",
          },
          files: [],
          includeManifest: true,
        },
      }),
    ).toBe(false);
  });

  it("accepts only exact GitHub page origins", () => {
    expect(isGitHubPageUrl("https://github.com/acme/widgets")).toBe(true);
    expect(isGitHubPageUrl("https://github.com.example/acme/widgets")).toBe(
      false,
    );
    expect(isGitHubPageUrl("http://github.com/acme/widgets")).toBe(false);
  });

  it("binds raw downloads to the selected repository, commit, and path", () => {
    const repository = {
      owner: "acme",
      repo: "widgets",
      commitSha: "0123456789abcdef0123456789abcdef01234567",
    };
    expect(
      isAllowedDownloadUrl(
        "https://raw.githubusercontent.com/acme/widgets/0123456789abcdef0123456789abcdef01234567/src/index.ts",
        repository,
        "src/index.ts",
      ),
    ).toBe(true);
    expect(
      isAllowedDownloadUrl(
        "https://example.com/acme/widgets/0123456789abcdef0123456789abcdef01234567/src/index.ts",
        repository,
        "src/index.ts",
      ),
    ).toBe(false);
    expect(
      isAllowedDownloadUrl(
        "https://raw.githubusercontent.com/acme/widgets/ffffffffffffffffffffffffffffffffffffffff/src/index.ts",
        repository,
        "src/index.ts",
      ),
    ).toBe(false);
  });

  it("accepts merge-commit pull request packs", () => {
    const commitSha = "0123456789abcdef0123456789abcdef01234567";
    expect(
      isRuntimeMessage({
        type: "RPP_START_PACK",
        payload: {
          taskId: "task-merge-1234",
          repository: {
            owner: "acme",
            repo: "widgets",
            resolvedRef: "pull/42/merge",
            commitSha,
          },
          files: [
            {
              path: "src/index.ts",
              size: 10,
              blobSha: "blob-a",
              downloadUrl: `https://raw.githubusercontent.com/acme/widgets/${commitSha}/src/index.ts`,
            },
          ],
          includeManifest: true,
          rules: { include: [], exclude: [] },
          excludedFiles: [],
          lfsHandling: "pointer",
          additionalSkipped: [],
          api: {
            requestCount: 1,
            rateLimitRemaining: null,
            paginated: false,
            truncated: false,
            rateLimited: false,
            permissionDegraded: false,
          },
          pullRequest: {
            number: 42,
            baseSha: commitSha,
            headSha: "abcdefabcdefabcdefabcdefabcdefabcdefabcd",
            contentSource: "merge",
            mergeCommitSha: commitSha,
            partial: false,
            paginated: false,
          },
        },
      }),
    ).toBe(true);
  });
});
