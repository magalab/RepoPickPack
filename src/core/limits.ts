import type { RepositoryFile } from "../shared/types";

export const MAX_PACK_FILES = 500;
export const MAX_FILE_BYTES = 100 * 1024 * 1024;

export function validateFileBytes(path: string, size: number): void {
  if (size > MAX_FILE_BYTES) {
    throw new Error(`${path} exceeds the 100 MB per-file limit.`);
  }
}

export function validatePackFiles(files: RepositoryFile[]): void {
  if (files.length === 0) throw new Error("Select at least one file.");
  if (files.length > MAX_PACK_FILES) {
    throw new Error(`A pack can contain at most ${MAX_PACK_FILES} files.`);
  }
  const oversized = files.find(
    (file) => file.size !== null && file.size > MAX_FILE_BYTES,
  );
  if (oversized) {
    validateFileBytes(oversized.path, oversized.size ?? 0);
  }
}
