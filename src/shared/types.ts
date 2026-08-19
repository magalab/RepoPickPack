export interface RepositoryContext {
  owner: string;
  repo: string;
  refHint?: string;
  pathHint?: string;
  pullNumber?: number;
}

export interface ResolvedRepository extends RepositoryContext {
  commitSha: string;
  resolvedRef: string;
}

export interface RepositoryFile {
  path: string;
  size: number | null;
  blobSha: string;
  downloadUrl: string;
}

export interface PackFileResult {
  path: string;
  size: number;
  blobSha: string;
  sha256?: string;
  lfsOid?: string;
  lfsSize?: number;
  status: "included" | "failed" | "skipped";
  reason?: string;
}

export interface PackManifest {
  schemaVersion: 1;
  source: {
    platform: "github";
    repositoryUrl: string;
    owner: string;
    repo: string;
    ref: string;
    commitSha: string;
  };
  createdAt: string;
  appVersion: string;
  selection: {
    include: string[];
    exclude: string[];
    minBytes?: number;
    maxBytes?: number;
    lfsHandling: "pointer" | "skip";
  };
  files: PackFileResult[];
  api: {
    requestCount: number;
    rateLimitRemaining: number | null;
    paginated: boolean;
    truncated: boolean;
    rateLimited: boolean;
    permissionDegraded: boolean;
  };
  pullRequest?: {
    number: number;
    baseSha: string;
    headSha: string;
    contentSource: "base" | "head" | "merge";
    mergeCommitSha?: string;
    partial: boolean;
    paginated: boolean;
  };
}

export interface ApiStatus {
  requestCount: number;
  rateLimitRemaining: number | null;
  paginated: boolean;
  truncated: boolean;
  rateLimited: boolean;
  permissionDegraded: boolean;
}

export type PullFileStatus =
  | "added"
  | "removed"
  | "modified"
  | "renamed"
  | "copied"
  | "changed"
  | "unchanged";

export interface PullRequestFile {
  path: string;
  previousPath?: string;
  status: PullFileStatus;
  additions: number;
  deletions: number;
  changes: number;
}

export interface PullRequestInfo {
  number: number;
  baseSha: string;
  headSha: string;
  baseOwner: string;
  baseRepo: string;
  headOwner: string;
  headRepo: string;
  mergeCommitSha?: string;
  files: PullRequestFile[];
  partial: boolean;
  paginated: boolean;
}

export interface StartPackPayload {
  taskId: string;
  repository: ResolvedRepository;
  files: RepositoryFile[];
  includeManifest: boolean;
  rules: {
    include: string[];
    exclude: string[];
    minBytes?: number;
    maxBytes?: number;
  };
  excludedFiles: RepositoryFile[];
  lfsHandling: "pointer" | "skip";
  additionalSkipped: Array<{
    path: string;
    size: number;
    blobSha: string;
    reason: string;
  }>;
  api: ApiStatus;
  pullRequest?: {
    number: number;
    baseSha: string;
    headSha: string;
    contentSource: "base" | "head" | "merge";
    mergeCommitSha?: string;
    partial: boolean;
    paginated: boolean;
  };
}

export type RuntimeMessage =
  | { type: "RPP_START_PACK"; payload: StartPackPayload }
  | { type: "RPP_CANCEL_PACK"; taskId: string }
  | { type: "RPP_GET_SETTINGS" }
  | { type: "RPP_CLEAR_TOKEN" };

export interface UserSettings {
  schemaVersion: 1;
  token: string;
  includeManifest: boolean;
}

export type PackTaskStatus =
  | "resolving"
  | "scanning"
  | "downloading"
  | "packing"
  | "saving"
  | "completed"
  | "cancelled"
  | "partial"
  | "failed";

export interface PersistedPackTask {
  schemaVersion: 1;
  id: string;
  status: PackTaskStatus;
  repository: {
    owner: string;
    repo: string;
    commitSha: string;
    resolvedRef: string;
  };
  selectedPaths: string[];
  completedPaths: string[];
  failedPaths: Array<{ path: string; reason: string }>;
  createdAt: string;
  updatedAt: string;
  error?: string;
}

export interface DownloadHistoryEntry {
  schemaVersion: 1;
  taskId: string;
  repository: string;
  commitSha: string;
  fileCount: number;
  failedCount: number;
  status: "completed" | "partial" | "cancelled" | "failed";
  createdAt: string;
}

export interface PickRecipe {
  schemaVersion: 1;
  id: string;
  name: string;
  include: string[];
  exclude: string[];
  minBytes?: number;
  maxBytes?: number;
  includeManifest: boolean;
  namingTemplate: "{repo}-{sha}";
  archiveFormat: "zip";
  lfsHandling: "pointer" | "skip";
  directoryStructure: "preserve";
  createdAt: string;
  updatedAt: string;
}
