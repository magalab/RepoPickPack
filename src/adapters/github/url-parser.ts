import type { RepositoryContext } from "../../shared/types";

const OWNER_REPO = /^[A-Za-z0-9_.-]+$/;

export function parseGitHubUrl(input: string | URL): RepositoryContext | null {
  let url: URL;
  try {
    url = input instanceof URL ? input : new URL(input);
  } catch {
    return null;
  }
  if (
    url.protocol !== "https:" ||
    url.hostname !== "github.com" ||
    url.port !== ""
  )
    return null;
  let parts: string[];
  try {
    parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  } catch {
    return null;
  }
  const owner = parts[0];
  const repo = parts[1]?.replace(/\.git$/i, "");
  if (!owner || !repo || !OWNER_REPO.test(owner) || !OWNER_REPO.test(repo))
    return null;
  const kind = parts[2];
  if (kind === "pull" && /^\d+$/.test(parts[3] ?? "")) {
    return { owner, repo, pullNumber: Number(parts[3]) };
  }
  const remainder = parts.slice(3);
  if ((kind === "tree" || kind === "blob") && remainder.length > 0) {
    return { owner, repo, refHint: remainder.join("/") };
  }
  return { owner, repo };
}
