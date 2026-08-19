import type { RepositoryFile } from "../shared/types";

export interface PickRules {
  include: string[];
  exclude: string[];
  minBytes?: number;
  maxBytes?: number;
}

export interface RuleResult {
  included: RepositoryFile[];
  excluded: RepositoryFile[];
  unknownSize: RepositoryFile[];
}

const REGEX_SPECIAL = /[.+^${}()|[\]\\]/g;

export function parseRuleList(value: string): string[] {
  return value
    .split(/[\n,]/)
    .map((rule) => rule.trim().replace(/^\/+/, ""))
    .filter(Boolean);
}

export function compileGlob(pattern: string): RegExp {
  const normalized = pattern.replaceAll("\\", "/").replace(/^\/+/, "");
  if (!normalized || normalized.includes("\0")) {
    throw new Error("Glob pattern must not be empty or contain null bytes.");
  }
  let source = "";
  for (let index = 0; index < normalized.length; index += 1) {
    const character = normalized[index];
    if (character === "*") {
      if (normalized[index + 1] === "*") {
        index += 1;
        if (normalized[index + 1] === "/") {
          index += 1;
          source += "(?:.*/)?";
        } else source += ".*";
      } else source += "[^/]*";
    } else if (character === "?") source += "[^/]";
    else source += character?.replace(REGEX_SPECIAL, "\\$&") ?? "";
  }
  return new RegExp(`^${source}$`);
}

export function filterByRules(
  files: RepositoryFile[],
  rules: PickRules,
): RuleResult {
  const includes = rules.include.map(compileGlob);
  const excludes = rules.exclude.map(compileGlob);
  const included: RepositoryFile[] = [];
  const excluded: RepositoryFile[] = [];
  const unknownSize: RepositoryFile[] = [];
  for (const file of files) {
    const matchesInclude =
      includes.length === 0 ||
      includes.some((pattern) => pattern.test(file.path));
    const matchesExclude = excludes.some((pattern) => pattern.test(file.path));
    const hasSizeRule =
      rules.minBytes !== undefined || rules.maxBytes !== undefined;
    if (hasSizeRule && file.size === null) {
      excluded.push(file);
      unknownSize.push(file);
      continue;
    }
    const matchesMinimum =
      rules.minBytes === undefined ||
      (file.size !== null && file.size >= rules.minBytes);
    const matchesMaximum =
      rules.maxBytes === undefined ||
      (file.size !== null && file.size <= rules.maxBytes);
    if (matchesInclude && !matchesExclude && matchesMinimum && matchesMaximum)
      included.push(file);
    else excluded.push(file);
  }
  return { included, excluded, unknownSize };
}
