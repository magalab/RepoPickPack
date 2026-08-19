export interface LfsPointer {
  oid: string;
  size: number;
}

const LFS_VERSION = "version https://git-lfs.github.com/spec/v1";
const MAX_POINTER_BYTES = 1024;

export function detectLfsPointer(data: ArrayBuffer): LfsPointer | null {
  if (data.byteLength === 0 || data.byteLength > MAX_POINTER_BYTES) return null;
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    return null;
  }
  const lines = text.replace(/\r\n/g, "\n").trimEnd().split("\n");
  if (lines[0] !== LFS_VERSION) return null;
  const oidLine = lines.find((line) => line.startsWith("oid sha256:"));
  const sizeLine = lines.find((line) => line.startsWith("size "));
  const oid = oidLine?.slice("oid sha256:".length);
  const sizeText = sizeLine?.slice("size ".length);
  if (
    !oid ||
    !/^[a-f0-9]{64}$/.test(oid) ||
    !sizeText ||
    !/^\d+$/.test(sizeText)
  ) {
    return null;
  }
  const size = Number(sizeText);
  if (!Number.isSafeInteger(size) || size < 0) return null;
  return { oid: `sha256:${oid}`, size };
}
