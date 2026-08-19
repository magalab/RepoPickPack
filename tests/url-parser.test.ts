import { describe, expect, it } from "vitest";

import { parseGitHubUrl } from "../src/adapters/github/url-parser";

describe("parseGitHubUrl", () => {
  it("parses a repository root", () => {
    expect(parseGitHubUrl("https://github.com/openai/example")).toEqual({
      owner: "openai",
      repo: "example",
    });
  });

  it("retains a tree ref hint for API resolution", () => {
    expect(
      parseGitHubUrl("https://github.com/acme/widgets/tree/feature/docs/guide"),
    ).toEqual({
      owner: "acme",
      repo: "widgets",
      refHint: "feature/docs/guide",
    });
  });

  it("rejects lookalike and insecure hosts", () => {
    expect(parseGitHubUrl("https://github.com.evil.test/a/b")).toBeNull();
    expect(parseGitHubUrl("http://github.com/a/b")).toBeNull();
    expect(parseGitHubUrl("not a URL")).toBeNull();
    expect(parseGitHubUrl("https://github.com/only-an-owner")).toBeNull();
    expect(parseGitHubUrl("https://github.com:444/acme/widgets")).toBeNull();
    expect(parseGitHubUrl("https://github.com/%E0%A4%A/foo/bar")).toBeNull();
  });

  it("parses pull requests and blob refs", () => {
    expect(
      parseGitHubUrl("https://github.com/acme/widgets/pull/42/files"),
    ).toEqual({ owner: "acme", repo: "widgets", pullNumber: 42 });
    expect(
      parseGitHubUrl("https://github.com/acme/widgets/blob/main/README.md"),
    ).toEqual({
      owner: "acme",
      repo: "widgets",
      refHint: "main/README.md",
    });
  });
});
