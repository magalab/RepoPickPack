import { describe, expect, it } from "vitest";

import { createPackManifest } from "../src/core/manifest";

describe("pack manifest", () => {
  it("records immutable source and failed files", () => {
    const manifest = createPackManifest({
      repository: {
        owner: "acme",
        repo: "widgets",
        resolvedRef: "main",
        commitSha: "abc123",
      },
      createdAt: "2026-08-19T00:00:00.000Z",
      appVersion: "2.0.0",
      include: ["src/**"],
      exclude: [],
      minBytes: 1024,
      maxBytes: 2048,
      lfsHandling: "pointer",
      api: {
        requestCount: 3,
        rateLimitRemaining: 42,
        paginated: false,
        truncated: true,
        rateLimited: false,
        permissionDegraded: false,
      },
      files: [
        {
          path: "src/a.ts",
          size: 0,
          blobSha: "deadbeef",
          status: "failed",
          reason: "HTTP 404",
        },
      ],
    });
    expect(manifest.schemaVersion).toBe(1);
    expect(manifest.source.commitSha).toBe("abc123");
    expect(manifest.files[0]?.status).toBe("failed");
    expect(manifest.selection).toEqual(
      expect.objectContaining({ minBytes: 1024, maxBytes: 2048 }),
    );
    expect(manifest.api.truncated).toBe(true);
  });

  it("records pull request source and pagination state", () => {
    const manifest = createPackManifest({
      repository: {
        owner: "fork",
        repo: "widgets",
        resolvedRef: "pull/42/head",
        commitSha: "head-sha",
      },
      createdAt: "2026-08-19T00:00:00.000Z",
      appVersion: "2.0.0",
      include: [],
      exclude: [],
      lfsHandling: "pointer",
      api: {
        requestCount: 4,
        rateLimitRemaining: null,
        paginated: true,
        truncated: false,
        rateLimited: false,
        permissionDegraded: false,
      },
      files: [],
      pullRequest: {
        number: 42,
        baseSha: "base-sha",
        headSha: "head-sha",
        contentSource: "head",
        mergeCommitSha: "merge-sha",
        partial: false,
        paginated: true,
      },
    });
    expect(manifest.pullRequest?.number).toBe(42);
    expect(manifest.api.paginated).toBe(true);
  });
});
