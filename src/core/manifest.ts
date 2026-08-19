import type {
  PackFileResult,
  PackManifest,
  ResolvedRepository,
} from "../shared/types";

interface ManifestInput {
  repository: ResolvedRepository;
  createdAt: string;
  appVersion: string;
  files: PackFileResult[];
  include: string[];
  exclude: string[];
  minBytes?: number;
  maxBytes?: number;
  lfsHandling: "pointer" | "skip";
  pullRequest?: PackManifest["pullRequest"];
  api: PackManifest["api"];
}

export function createPackManifest(input: ManifestInput): PackManifest {
  return {
    schemaVersion: 1,
    source: {
      platform: "github",
      repositoryUrl: `https://github.com/${input.repository.owner}/${input.repository.repo}`,
      owner: input.repository.owner,
      repo: input.repository.repo,
      ref: input.repository.resolvedRef,
      commitSha: input.repository.commitSha,
    },
    createdAt: input.createdAt,
    appVersion: input.appVersion,
    selection: {
      include: [...input.include],
      exclude: [...input.exclude],
      ...(input.minBytes !== undefined ? { minBytes: input.minBytes } : {}),
      ...(input.maxBytes !== undefined ? { maxBytes: input.maxBytes } : {}),
      lfsHandling: input.lfsHandling,
    },
    files: input.files.map((file) => ({ ...file })),
    api: { ...input.api },
    ...(input.pullRequest ? { pullRequest: { ...input.pullRequest } } : {}),
  };
}
