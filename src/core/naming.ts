const RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

export function sanitizeArchiveName(value: string): string {
  const withoutControls = Array.from(value, (character) =>
    character.charCodeAt(0) < 32 ? "-" : character,
  ).join("");
  const cleaned = withoutControls
    .normalize("NFKC")
    .replace(/[<>:"/\\|?*]/g, "-")
    .replace(/[. ]+$/g, "")
    .replace(/\s+/g, "-")
    .slice(0, 120);
  if (!cleaned || RESERVED_NAMES.test(cleaned)) return "repository-pack";
  return cleaned;
}

export function safeRepositoryPath(value: string): string {
  const path = value.replaceAll("\\", "/").replace(/^\/+/, "");
  const segments = path.split("/").filter(Boolean);
  if (
    segments.some(
      (part) =>
        part === "." ||
        part === ".." ||
        Array.from(part).some((character) => {
          const code = character.charCodeAt(0);
          return code < 32 || code === 127;
        }),
    )
  ) {
    throw new Error(`Unsafe repository path: ${value}`);
  }
  return segments.join("/");
}
