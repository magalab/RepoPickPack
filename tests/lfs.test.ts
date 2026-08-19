import JSZip from "jszip";
import { afterEach, describe, expect, it, vi } from "vitest";

import { buildArchive } from "../src/core/archive";
import { detectLfsPointer } from "../src/core/lfs";

const pointerText = [
  "version https://git-lfs.github.com/spec/v1",
  `oid sha256:${"a".repeat(64)}`,
  "size 123456",
  "",
].join("\n");

const bytes = (value: string): ArrayBuffer =>
  new TextEncoder().encode(value).buffer;

describe("Git LFS pointers", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("recognizes a canonical pointer", () => {
    expect(detectLfsPointer(bytes(pointerText))).toEqual({
      oid: `sha256:${"a".repeat(64)}`,
      size: 123456,
    });
  });

  it("rejects malformed pointers and ordinary files", () => {
    expect(detectLfsPointer(bytes("hello"))).toBeNull();
    expect(
      detectLfsPointer(bytes(pointerText.replace("a".repeat(64), "bad"))),
    ).toBeNull();
  });

  it("skips pointer content and records its OID in the manifest", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(new Response(pointerText)),
    );
    const result = await buildArchive(
      {
        taskId: "task-lfs-1",
        repository: {
          owner: "acme",
          repo: "media",
          resolvedRef: "main",
          commitSha: "abcdef123456",
        },
        files: [
          {
            path: "assets/video.bin",
            size: pointerText.length,
            blobSha: "blob-lfs",
            downloadUrl: "https://example.test/video.bin",
          },
        ],
        includeManifest: true,
        rules: { include: [], exclude: [] },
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
        lfsHandling: "skip",
      },
      "",
      "0.1.0",
    );
    const zip = await JSZip.loadAsync(
      Buffer.from(result.dataUrl.split(",")[1] ?? "", "base64"),
    );
    expect(zip.file("assets/video.bin")).toBeNull();
    const manifest = JSON.parse(
      (await zip.file(".repopickpack/manifest.json")?.async("string")) ?? "{}",
    ) as { files: Array<{ status: string; lfsOid?: string }> };
    expect(manifest.files[0]).toEqual(
      expect.objectContaining({
        status: "skipped",
        lfsOid: `sha256:${"a".repeat(64)}`,
      }),
    );
  });
});
