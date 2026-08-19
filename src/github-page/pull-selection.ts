import type { GitHubApi } from "../adapters/github/api";
import type {
  PullRequestInfo,
  RepositoryFile,
  ResolvedRepository,
} from "../shared/types";

export interface SkippedPullFile {
  path: string;
  size: number;
  blobSha: string;
  reason: string;
}

type TreeReader = Pick<GitHubApi, "getFiles">;

export async function preparePullSelection(
  api: TreeReader,
  pull: PullRequestInfo,
  source: "base" | "head" | "merge",
  additionsOnly: boolean,
): Promise<{
  repository: ResolvedRepository;
  files: RepositoryFile[];
  skipped: SkippedPullFile[];
}> {
  if (source === "merge" && !pull.mergeCommitSha) {
    throw new Error("This pull request has no accessible merge commit.");
  }
  const repository: ResolvedRepository = {
    owner: source === "head" ? pull.headOwner : pull.baseOwner,
    repo: source === "head" ? pull.headRepo : pull.baseRepo,
    commitSha:
      source === "head"
        ? pull.headSha
        : source === "merge"
          ? pull.mergeCommitSha!
          : pull.baseSha,
    resolvedRef: `pull/${pull.number}/${source}`,
  };
  const tree = await api.getFiles(repository);
  const byPath = new Map(tree.files.map((file) => [file.path, file]));
  const selected: RepositoryFile[] = [];
  const skipped: SkippedPullFile[] = [];
  const changes = additionsOnly
    ? pull.files.filter((file) => file.status === "added")
    : pull.files.filter((file) => file.status !== "removed");
  for (const change of changes) {
    const path =
      source === "base" && change.status === "renamed"
        ? (change.previousPath ?? change.path)
        : change.path;
    if (
      ((source === "head" || source === "merge") &&
        change.status === "removed") ||
      (source === "base" && change.status === "added")
    ) {
      skipped.push({
        path,
        size: 0,
        blobSha: "",
        reason: `No content exists at the selected ${source} commit`,
      });
      continue;
    }
    const file = byPath.get(path);
    if (file) selected.push(file);
    else
      skipped.push({
        path,
        size: 0,
        blobSha: "",
        reason: `File is unavailable at the selected ${source} commit`,
      });
  }
  if (!additionsOnly) {
    for (const removed of pull.files.filter(
      (file) => file.status === "removed",
    )) {
      skipped.push({
        path: removed.path,
        size: 0,
        blobSha: "",
        reason: "Deleted file is recorded in the manifest without content",
      });
    }
  }
  return { repository, files: selected, skipped };
}
