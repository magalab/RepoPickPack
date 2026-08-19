import type {
  ApiStatus,
  RepositoryContext,
  RepositoryFile,
  PullRequestFile,
  PullRequestInfo,
  ResolvedRepository,
} from "../../shared/types";
import { fetchWithRetry } from "../../core/retry";

interface CommitResponse {
  sha: string;
}

interface RepositoryResponse {
  default_branch: string;
}

export interface GitTreeItem {
  path: string;
  mode: string;
  type: string;
  sha: string;
  size?: number;
}

export function scopeFilesToPath(
  files: RepositoryFile[],
  pathHint: string | undefined,
): RepositoryFile[] {
  const normalized = pathHint?.replace(/^\/+|\/+$/g, "") ?? "";
  if (!normalized) return files;
  return files.filter(
    (file) =>
      file.path === normalized || file.path.startsWith(`${normalized}/`),
  );
}

interface TreeResponse {
  truncated: boolean;
  tree: GitTreeItem[];
}

interface PullResponse {
  number: number;
  base: { sha: string; repo: { full_name: string } };
  head: { sha: string; repo: { full_name: string } | null };
  merge_commit_sha: string | null;
}

export interface PullFileResponse {
  filename: string;
  previous_filename?: string;
  status: string;
  additions: number;
  deletions: number;
  changes: number;
}

const PULL_FILE_STATUSES = new Set([
  "added",
  "removed",
  "modified",
  "renamed",
  "copied",
  "changed",
  "unchanged",
]);

export async function collectPullFiles(
  loadPage: (page: number) => Promise<PullFileResponse[]>,
): Promise<{
  files: PullRequestFile[];
  partial: boolean;
  paginated: boolean;
}> {
  const files: PullRequestFile[] = [];
  const pageSize = 100;
  const maximumPages = 30;
  for (let page = 1; page <= maximumPages; page += 1) {
    const response = await loadPage(page);
    for (const file of response) {
      files.push({
        path: file.filename,
        ...(file.previous_filename
          ? { previousPath: file.previous_filename }
          : {}),
        status: PULL_FILE_STATUSES.has(file.status)
          ? (file.status as PullRequestFile["status"])
          : "changed",
        additions: file.additions,
        deletions: file.deletions,
        changes: file.changes,
      });
    }
    if (response.length < pageSize)
      return { files, partial: false, paginated: page > 1 };
  }
  return { files, partial: true, paginated: true };
}

function splitFullName(value: string): { owner: string; repo: string } {
  const [owner, repo] = value.split("/");
  if (!owner || !repo)
    throw new Error("GitHub returned an invalid repository name.");
  return { owner, repo };
}

export class GitHubTreeLimitError extends Error {}

export async function walkGitTree(
  rootSha: string,
  loadTree: (sha: string) => Promise<TreeResponse>,
  maximumEntries = 100_000,
): Promise<GitTreeItem[]> {
  const files: GitTreeItem[] = [];
  const pending: Array<{ sha: string; prefix: string }> = [
    { sha: rootSha, prefix: "" },
  ];
  let visited = 0;
  while (pending.length > 0) {
    const current = pending.pop();
    if (!current) break;
    const result = await loadTree(current.sha);
    if (result.truncated) {
      throw new GitHubTreeLimitError(
        "GitHub returned an incomplete directory tree. Narrow the repository or try again later.",
      );
    }
    visited += result.tree.length;
    if (visited > maximumEntries) {
      throw new GitHubTreeLimitError(
        `Repository exceeds the ${maximumEntries.toLocaleString()} entry safety limit.`,
      );
    }
    for (const item of result.tree) {
      const path = current.prefix
        ? `${current.prefix}/${item.path}`
        : item.path;
      if (item.type === "tree") pending.push({ sha: item.sha, prefix: path });
      else files.push({ ...item, path });
    }
  }
  return files;
}

export class GitHubApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function encodedPath(parts: string[]): string {
  return parts.map(encodeURIComponent).join("/");
}

export class GitHubApi {
  private readonly status: ApiStatus = {
    requestCount: 0,
    rateLimitRemaining: null,
    paginated: false,
    truncated: false,
    rateLimited: false,
    permissionDegraded: false,
  };

  constructor(private readonly token = "") {}

  getStatus(): ApiStatus {
    return { ...this.status };
  }

  private async request<T>(path: string, signal?: AbortSignal): Promise<T> {
    const headers: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    this.status.requestCount += 1;
    const response = await fetchWithRetry(`https://api.github.com${path}`, {
      headers,
      ...(signal ? { signal } : {}),
    });
    const remaining = response.headers.get("x-ratelimit-remaining");
    if (remaining !== null && /^\d+$/.test(remaining)) {
      this.status.rateLimitRemaining = Number(remaining);
      if (remaining === "0") this.status.rateLimited = true;
    }
    if (response.status === 429) this.status.rateLimited = true;
    if (response.status === 401 || response.status === 403) {
      this.status.permissionDegraded = true;
    }
    if (!response.ok) {
      throw new GitHubApiError(
        `GitHub request failed (${response.status})`,
        response.status,
      );
    }
    return (await response.json()) as T;
  }

  async resolve(
    context: RepositoryContext,
    signal?: AbortSignal,
  ): Promise<ResolvedRepository> {
    let ref = context.refHint;
    if (!ref) {
      const repository = await this.request<RepositoryResponse>(
        `/repos/${encodeURIComponent(context.owner)}/${encodeURIComponent(context.repo)}`,
        signal,
      );
      ref = repository.default_branch;
    }

    const candidates = ref.split("/");
    for (let length = candidates.length; length > 0; length -= 1) {
      const candidate = candidates.slice(0, length).join("/");
      try {
        const commit = await this.request<CommitResponse>(
          `/repos/${encodeURIComponent(context.owner)}/${encodeURIComponent(context.repo)}/commits/${encodedPath([candidate])}`,
          signal,
        );
        const pathHint = candidates.slice(length).join("/");
        return {
          owner: context.owner,
          repo: context.repo,
          resolvedRef: candidate,
          commitSha: commit.sha,
          ...(pathHint ? { pathHint } : {}),
        };
      } catch (error) {
        if (
          !(error instanceof GitHubApiError) ||
          error.status !== 404 ||
          length === 1
        )
          throw error;
      }
    }
    throw new Error("Unable to resolve repository reference");
  }

  async getFiles(
    repository: ResolvedRepository,
    signal?: AbortSignal,
  ): Promise<{
    files: RepositoryFile[];
    truncated: boolean;
    usedFallback: boolean;
  }> {
    const base = `/repos/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.repo)}`;
    const result = await this.request<TreeResponse>(
      `${base}/git/trees/${encodeURIComponent(repository.commitSha)}?recursive=1`,
      signal,
    );
    if (result.truncated) this.status.truncated = true;
    const tree = result.truncated
      ? await walkGitTree(repository.commitSha, (sha) =>
          this.request<TreeResponse>(
            `${base}/git/trees/${encodeURIComponent(sha)}`,
            signal,
          ),
        )
      : result.tree;
    const files = tree
      .filter((item) => item.type === "blob" && item.mode !== "160000")
      .map((item) => ({
        path: item.path,
        size: item.size ?? null,
        blobSha: item.sha,
        downloadUrl: `https://raw.githubusercontent.com/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.repo)}/${encodeURIComponent(repository.commitSha)}/${encodedPath(item.path.split("/"))}`,
      }));
    return {
      files: scopeFilesToPath(files, repository.pathHint),
      truncated: false,
      usedFallback: result.truncated,
    };
  }

  async getPullRequest(
    owner: string,
    repo: string,
    number: number,
    signal?: AbortSignal,
  ): Promise<PullRequestInfo> {
    const basePath = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${number}`;
    const pull = await this.request<PullResponse>(basePath, signal);
    if (!pull.head.repo) {
      throw new Error(
        "The pull request head repository is no longer available.",
      );
    }
    const pageResult = await collectPullFiles((page) =>
      this.request<PullFileResponse[]>(
        `${basePath}/files?per_page=100&page=${page}`,
        signal,
      ),
    );
    this.status.paginated ||= pageResult.paginated;
    const base = splitFullName(pull.base.repo.full_name);
    const head = splitFullName(pull.head.repo.full_name);
    return {
      number: pull.number,
      baseSha: pull.base.sha,
      headSha: pull.head.sha,
      baseOwner: base.owner,
      baseRepo: base.repo,
      headOwner: head.owner,
      headRepo: head.repo,
      ...(pull.merge_commit_sha
        ? { mergeCommitSha: pull.merge_commit_sha }
        : {}),
      files: pageResult.files,
      partial: pageResult.partial,
      paginated: pageResult.paginated,
    };
  }
}
