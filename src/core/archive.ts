import JSZip from "jszip";

import { mapConcurrent } from "./concurrency";
import { createPackManifest } from "./manifest";
import { MAX_FILE_BYTES, validateFileBytes, validatePackFiles } from "./limits";
import { detectLfsPointer } from "./lfs";
import { safeRepositoryPath, sanitizeArchiveName } from "./naming";
import { fetchWithRetry } from "./retry";
import type { PackFileResult, StartPackPayload } from "../shared/types";

interface ArchiveResult {
  dataUrl: string;
  filename: string;
  failed: number;
  fileResults: PackFileResult[];
}

interface ArchiveHooks {
  onPacking?: () => void | Promise<void>;
}

const DOWNLOAD_CONCURRENCY = 5;

export async function readResponseWithLimit(
  response: Response,
  path: string,
  maxBytes = MAX_FILE_BYTES,
): Promise<ArrayBuffer> {
  const contentLength = response.headers.get("content-length");
  if (
    contentLength !== null &&
    /^\d+$/.test(contentLength) &&
    Number(contentLength) > maxBytes
  ) {
    throw new Error(`${path} exceeds the 100 MB per-file limit.`);
  }
  if (!response.body) {
    const data = await response.arrayBuffer();
    if (data.byteLength > maxBytes)
      throw new Error(`${path} exceeds the 100 MB per-file limit.`);
    return data;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new Error(`${path} exceeds the 100 MB per-file limit.`);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const data = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return data.buffer;
}

type DownloadedFile =
  | {
      result: PackFileResult;
      data: ArrayBuffer;
      rateLimited?: never;
      permissionDegraded?: never;
    }
  | {
      result: PackFileResult;
      data?: never;
      rateLimited?: boolean;
      permissionDegraded?: boolean;
    };

class FileResponseError extends Error {
  constructor(
    readonly status: number,
    readonly exhaustedRateLimit: boolean,
  ) {
    super(`HTTP ${status}`);
  }
}

async function sha256(data: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function buildArchive(
  payload: StartPackPayload,
  token: string,
  appVersion: string,
  signal?: AbortSignal,
  hooks: ArchiveHooks = {},
): Promise<ArchiveResult> {
  validatePackFiles(payload.files);
  const zip = new JSZip();
  const downloaded = await mapConcurrent(
    payload.files,
    DOWNLOAD_CONCURRENCY,
    async (file): Promise<DownloadedFile> => {
      try {
        const headers: Record<string, string> = token
          ? { Authorization: `Bearer ${token}` }
          : {};
        const response = await fetchWithRetry(file.downloadUrl, {
          headers,
          ...(signal ? { signal } : {}),
        });
        if (!response.ok)
          throw new FileResponseError(
            response.status,
            response.headers.get("x-ratelimit-remaining") === "0",
          );
        const data = await readResponseWithLimit(response, file.path);
        validateFileBytes(file.path, data.byteLength);
        const path = safeRepositoryPath(file.path);
        const lfs = detectLfsPointer(data);
        if (lfs && payload.lfsHandling === "skip") {
          return {
            result: {
              path,
              size: data.byteLength,
              blobSha: file.blobSha,
              lfsOid: lfs.oid,
              lfsSize: lfs.size,
              status: "skipped",
              reason: "Git LFS pointer skipped by pack policy",
            },
          };
        }
        return {
          data,
          result: {
            path,
            size: data.byteLength,
            blobSha: file.blobSha,
            sha256: await sha256(data),
            ...(lfs ? { lfsOid: lfs.oid, lfsSize: lfs.size } : {}),
            status: "included",
          },
        };
      } catch (error) {
        if (signal?.aborted) throw error;
        return {
          result: {
            path: file.path,
            size: file.size ?? 0,
            blobSha: file.blobSha,
            status: "failed",
            reason: error instanceof Error ? error.message : "Unknown error",
          },
          rateLimited:
            error instanceof FileResponseError &&
            (error.status === 429 || error.exhaustedRateLimit),
          permissionDegraded:
            error instanceof FileResponseError &&
            (error.status === 401 || error.status === 403),
        };
      }
    },
    signal,
  );
  const results = downloaded.map(({ result }) => result);
  for (const item of downloaded) {
    if (item.data) zip.file(item.result.path, item.data);
  }
  if (payload.includeManifest) {
    const manifestResults: PackFileResult[] = [
      ...results,
      ...payload.excludedFiles.map((file) => ({
        path: file.path,
        size: file.size ?? 0,
        blobSha: file.blobSha,
        status: "skipped" as const,
        reason: "Excluded by selection rules",
      })),
      ...payload.additionalSkipped.map((file) => ({
        ...file,
        status: "skipped" as const,
      })),
    ];
    const manifest = createPackManifest({
      repository: payload.repository,
      createdAt: new Date().toISOString(),
      appVersion,
      files: manifestResults,
      include: payload.rules.include,
      exclude: payload.rules.exclude,
      ...(payload.rules.minBytes !== undefined
        ? { minBytes: payload.rules.minBytes }
        : {}),
      ...(payload.rules.maxBytes !== undefined
        ? { maxBytes: payload.rules.maxBytes }
        : {}),
      lfsHandling: payload.lfsHandling,
      api: {
        ...payload.api,
        rateLimited:
          payload.api.rateLimited ||
          downloaded.some((item) => item.rateLimited === true),
        permissionDegraded:
          payload.api.permissionDegraded ||
          downloaded.some((item) => item.permissionDegraded === true),
      },
      ...(payload.pullRequest ? { pullRequest: payload.pullRequest } : {}),
    });
    zip.file(
      ".repopickpack/manifest.json",
      `${JSON.stringify(manifest, null, 2)}\n`,
    );
  }
  if (signal?.aborted) throw abortReason(signal);
  await hooks.onPacking?.();
  const base64 = await zip.generateAsync({
    type: "base64",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
  if (signal?.aborted) throw abortReason(signal);
  return {
    dataUrl: `data:application/zip;base64,${base64}`,
    filename: `${sanitizeArchiveName(`${payload.repository.repo}-${payload.repository.commitSha.slice(0, 8)}`)}.zip`,
    failed: results.filter((item) => item.status === "failed").length,
    fileResults: results,
  };
}

function abortReason(signal: AbortSignal): Error {
  return signal.reason instanceof Error
    ? signal.reason
    : new DOMException("Aborted", "AbortError");
}
