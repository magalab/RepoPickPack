import type { RuntimeMessage, StartPackPayload } from "./types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

const REPOSITORY_SEGMENT = /^[A-Za-z0-9_.-]+$/;
const COMMIT_SHA = /^[a-f0-9]{40}$/i;

export function isGitHubPageUrl(value: string | undefined): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname === "github.com" &&
      url.port === "" &&
      url.username === "" &&
      url.password === ""
    );
  } catch {
    return false;
  }
}

export function isAllowedDownloadUrl(
  value: string,
  repository: Record<string, unknown>,
  path: string,
): boolean {
  if (
    typeof repository.owner !== "string" ||
    typeof repository.repo !== "string" ||
    typeof repository.commitSha !== "string" ||
    !REPOSITORY_SEGMENT.test(repository.owner) ||
    !REPOSITORY_SEGMENT.test(repository.repo) ||
    !COMMIT_SHA.test(repository.commitSha)
  )
    return false;
  try {
    const url = new URL(value);
    const expectedPath = [
      repository.owner,
      repository.repo,
      repository.commitSha,
      ...path.split("/"),
    ]
      .map((part) => encodeURIComponent(part))
      .join("/");
    return (
      url.protocol === "https:" &&
      url.hostname === "raw.githubusercontent.com" &&
      url.port === "" &&
      url.username === "" &&
      url.password === "" &&
      url.search === "" &&
      url.hash === "" &&
      url.pathname === `/${expectedPath}`
    );
  } catch {
    return false;
  }
}

export function isStartPackPayload(value: unknown): value is StartPackPayload {
  if (
    !isRecord(value) ||
    !isRecord(value.repository) ||
    !Array.isArray(value.files)
  )
    return false;
  const repository = value.repository;
  return (
    typeof value.taskId === "string" &&
    value.taskId.length >= 8 &&
    typeof repository.owner === "string" &&
    REPOSITORY_SEGMENT.test(repository.owner) &&
    typeof repository.repo === "string" &&
    REPOSITORY_SEGMENT.test(repository.repo) &&
    typeof repository.commitSha === "string" &&
    COMMIT_SHA.test(repository.commitSha) &&
    typeof repository.resolvedRef === "string" &&
    typeof value.includeManifest === "boolean" &&
    isRecord(value.rules) &&
    Array.isArray(value.rules.include) &&
    value.rules.include.every((rule) => typeof rule === "string") &&
    Array.isArray(value.rules.exclude) &&
    value.rules.exclude.every((rule) => typeof rule === "string") &&
    (value.rules.minBytes === undefined ||
      (typeof value.rules.minBytes === "number" &&
        Number.isFinite(value.rules.minBytes) &&
        value.rules.minBytes >= 0)) &&
    (value.rules.maxBytes === undefined ||
      (typeof value.rules.maxBytes === "number" &&
        Number.isFinite(value.rules.maxBytes) &&
        value.rules.maxBytes >= 0)) &&
    Array.isArray(value.excludedFiles) &&
    value.excludedFiles.every(
      (file) =>
        isRecord(file) &&
        typeof file.path === "string" &&
        typeof file.blobSha === "string",
    ) &&
    (value.lfsHandling === "pointer" || value.lfsHandling === "skip") &&
    Array.isArray(value.additionalSkipped) &&
    value.additionalSkipped.every(
      (file) =>
        isRecord(file) &&
        typeof file.path === "string" &&
        typeof file.size === "number" &&
        typeof file.blobSha === "string" &&
        typeof file.reason === "string",
    ) &&
    isRecord(value.api) &&
    Number.isInteger(value.api.requestCount) &&
    (value.api.requestCount as number) >= 0 &&
    (value.api.rateLimitRemaining === null ||
      (Number.isInteger(value.api.rateLimitRemaining) &&
        (value.api.rateLimitRemaining as number) >= 0)) &&
    typeof value.api.paginated === "boolean" &&
    typeof value.api.truncated === "boolean" &&
    typeof value.api.rateLimited === "boolean" &&
    typeof value.api.permissionDegraded === "boolean" &&
    (value.pullRequest === undefined ||
      (isRecord(value.pullRequest) &&
        typeof value.pullRequest.number === "number" &&
        typeof value.pullRequest.baseSha === "string" &&
        typeof value.pullRequest.headSha === "string" &&
        (value.pullRequest.contentSource === "base" ||
          value.pullRequest.contentSource === "head" ||
          value.pullRequest.contentSource === "merge") &&
        typeof value.pullRequest.partial === "boolean" &&
        typeof value.pullRequest.paginated === "boolean")) &&
    value.files.every(
      (file) =>
        isRecord(file) &&
        typeof file.path === "string" &&
        typeof file.blobSha === "string" &&
        typeof file.downloadUrl === "string" &&
        isAllowedDownloadUrl(file.downloadUrl, repository, file.path),
    )
  );
}

export function isRuntimeMessage(value: unknown): value is RuntimeMessage {
  if (!isRecord(value) || typeof value.type !== "string") return false;
  if (value.type === "RPP_GET_SETTINGS" || value.type === "RPP_CLEAR_TOKEN")
    return true;
  if (value.type === "RPP_CANCEL_PACK")
    return typeof value.taskId === "string" && value.taskId.length >= 8;
  return value.type === "RPP_START_PACK" && isStartPackPayload(value.payload);
}
