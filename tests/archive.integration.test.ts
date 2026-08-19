import JSZip from "jszip";
import { afterEach, describe, expect, it, vi } from "vitest";

import { buildArchive, readResponseWithLimit } from "../src/core/archive";

describe("archive integration", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("stops reading a response after the configured byte limit", async () => {
    await expect(
      readResponseWithLimit(new Response("12345"), "large.bin", 4),
    ).rejects.toThrow(/large\.bin exceeds/);
  });

  it("packs selected content and records rules and excluded files", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response("export const value = 1;")),
    );
    const result = await buildArchive(
      {
        taskId: "task-1234",
        repository: {
          owner: "acme",
          repo: "widgets",
          resolvedRef: "main",
          commitSha: "abcdef123456",
        },
        files: [
          {
            path: "src/index.ts",
            size: 23,
            blobSha: "blob-a",
            downloadUrl: "https://example.test/src/index.ts",
          },
        ],
        includeManifest: true,
        rules: { include: ["src/**"], exclude: ["**/*.test.*"] },
        lfsHandling: "pointer",
        excludedFiles: [
          {
            path: "src/index.test.ts",
            size: 10,
            blobSha: "blob-b",
            downloadUrl: "https://example.test/src/index.test.ts",
          },
        ],
        additionalSkipped: [],
        api: {
          requestCount: 2,
          rateLimitRemaining: 58,
          paginated: false,
          truncated: true,
          rateLimited: false,
          permissionDegraded: false,
        },
      },
      "",
      "0.1.0",
    );
    const zip = await JSZip.loadAsync(
      Buffer.from(result.dataUrl.split(",")[1] ?? "", "base64"),
    );
    expect(await zip.file("src/index.ts")?.async("string")).toBe(
      "export const value = 1;",
    );
    const manifestText = await zip
      .file(".repopickpack/manifest.json")
      ?.async("string");
    const manifest = JSON.parse(manifestText ?? "{}") as {
      selection: {
        include: string[];
        exclude: string[];
        lfsHandling: "pointer" | "skip";
      };
      files: Array<{ path: string; status: string }>;
      api: { requestCount: number; truncated: boolean };
      appVersion: string;
    };
    expect(manifest.selection).toEqual({
      include: ["src/**"],
      exclude: ["**/*.test.*"],
      lfsHandling: "pointer",
    });
    expect(manifest.files).toContainEqual(
      expect.objectContaining({ path: "src/index.test.ts", status: "skipped" }),
    );
    expect(manifest.api).toEqual(
      expect.objectContaining({ requestCount: 2, truncated: true }),
    );
    expect(manifest.appVersion).toBe("0.1.0");
  });

  it("records file-level permission degradation without discarding the task", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response("denied", { status: 403 })),
    );
    const result = await buildArchive(
      {
        taskId: "task-denied",
        repository: {
          owner: "acme",
          repo: "private",
          resolvedRef: "main",
          commitSha: "a".repeat(40),
        },
        files: [
          {
            path: "secret.txt",
            size: 6,
            blobSha: "blob-secret",
            downloadUrl: "https://example.test/secret.txt",
          },
        ],
        includeManifest: true,
        rules: { include: [], exclude: [] },
        lfsHandling: "pointer",
        excludedFiles: [],
        additionalSkipped: [],
        api: {
          requestCount: 1,
          rateLimitRemaining: null,
          paginated: false,
          truncated: false,
          rateLimited: false,
          permissionDegraded: false,
        },
      },
      "",
      "0.1.0",
    );
    const zip = await JSZip.loadAsync(
      Buffer.from(result.dataUrl.split(",")[1] ?? "", "base64"),
    );
    const manifest = JSON.parse(
      (await zip.file(".repopickpack/manifest.json")?.async("string")) ?? "{}",
    ) as {
      api: { permissionDegraded: boolean };
      files: Array<{ status: string }>;
    };
    expect(result.failed).toBe(1);
    expect(manifest.api.permissionDegraded).toBe(true);
    expect(manifest.files[0]?.status).toBe("failed");
  });

  it("announces packing only after file work completes", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(new Response("content")),
    );
    const onPacking = vi.fn();
    await buildArchive(
      {
        taskId: "task-phase",
        repository: {
          owner: "acme",
          repo: "widgets",
          resolvedRef: "main",
          commitSha: "a".repeat(40),
        },
        files: [
          {
            path: "README.md",
            size: 7,
            blobSha: "blob-readme",
            downloadUrl: "https://example.test/README.md",
          },
        ],
        includeManifest: false,
        rules: { include: [], exclude: [] },
        lfsHandling: "pointer",
        excludedFiles: [],
        additionalSkipped: [],
        api: {
          requestCount: 1,
          rateLimitRemaining: null,
          paginated: false,
          truncated: false,
          rateLimited: false,
          permissionDegraded: false,
        },
      },
      "",
      "0.1.0",
      undefined,
      { onPacking },
    );
    expect(onPacking).toHaveBeenCalledOnce();
  });

  it("does not return an archive when cancellation happens during packing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(new Response("content")),
    );
    const controller = new AbortController();
    const request = buildArchive(
      {
        taskId: "task-cancel-pack",
        repository: {
          owner: "acme",
          repo: "widgets",
          resolvedRef: "main",
          commitSha: "a".repeat(40),
        },
        files: [
          {
            path: "README.md",
            size: 7,
            blobSha: "blob-readme",
            downloadUrl: "https://example.test/README.md",
          },
        ],
        includeManifest: false,
        rules: { include: [], exclude: [] },
        lfsHandling: "pointer",
        excludedFiles: [],
        additionalSkipped: [],
        api: {
          requestCount: 1,
          rateLimitRemaining: null,
          paginated: false,
          truncated: false,
          rateLimited: false,
          permissionDegraded: false,
        },
      },
      "",
      "0.1.0",
      controller.signal,
      { onPacking: () => controller.abort() },
    );
    await expect(request).rejects.toMatchObject({ name: "AbortError" });
  });
});
