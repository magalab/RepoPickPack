import type { RepositoryFile } from "../shared/types";

export function filesUnderPrefix(
  files: RepositoryFile[],
  prefix: string,
): RepositoryFile[] {
  const normalized = prefix.replace(/^\/+|\/+$/g, "");
  if (!normalized) return [...files];
  return files.filter(
    (file) =>
      file.path === normalized || file.path.startsWith(`${normalized}/`),
  );
}

export function commonDirectories(files: RepositoryFile[]): string[] {
  const directories = new Set<string>();
  for (const file of files) {
    const parts = file.path.split("/");
    parts.pop();
    let current = "";
    for (const part of parts) {
      current = current ? `${current}/${part}` : part;
      directories.add(current);
    }
  }
  return [...directories].sort((a, b) => a.localeCompare(b));
}
