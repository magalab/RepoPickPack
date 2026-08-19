# GitHub API capability matrix

RepoPickPack resolves every mutable ref to a commit SHA before scanning or
downloading. Repository coordinates, refs, paths, response bodies, and headers
are untrusted input. The optional personal access token is sent only to GitHub.

| Capability              | Boundary                                                                       | Implemented behavior                                                                                                                            | Evidence                                                               |
| ----------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Commit resolution       | Branch and tag names may contain slashes                                       | Tries the longest ref candidate first and binds the task to the returned SHA                                                                    | `tests/url-parser.test.ts` and adapter tests                           |
| Recursive tree          | GitHub may mark a response as truncated; local safety limit is 100,000 entries | Walks directory trees individually; stops with an explicit incomplete-result error if fallback is also truncated or exceeds the safety limit    | `tests/github-tree.test.ts`                                            |
| File content            | Unknown sizes are possible; files above 100 MB are unsupported                 | Shows unknown size separately, blocks known oversized files, and records individual download failures                                           | `tests/archive-limits.test.ts` and `tests/archive.integration.test.ts` |
| Pull request files      | 100 items per page and at most 3,000 returned files                            | Paginates to 30 pages and blocks packing when the result reaches the incomplete boundary                                                        | `tests/pull-request.test.ts`                                           |
| Cross-fork pull request | Head repository may differ or may have been removed                            | Reads from the selected base/head owner and repository; reports a missing head repository explicitly                                            | `tests/pull-request.test.ts`                                           |
| Git LFS                 | Tree entries expose pointer blobs, not actual object size                      | Detects valid pointers after download and either preserves or skips them; does not claim actual-object download                                 | `tests/lfs.test.ts`                                                    |
| Rate limit              | Remaining quota may be absent or exhausted                                     | Records known remaining quota and rate-limit state in Pack Preview and the pack manifest; bounded retry handles 429 and retryable server errors | `tests/retry.test.ts` and `tests/manifest.test.ts`                     |
| Authentication          | Anonymous access has lower limits; token permissions vary                      | Anonymous by default, optional local token, explicit 401/403 failure, no hosted authentication service                                          | `PRIVACY.md` and `docs/permissions.md`                                 |

The Pack Manifest records request count, known remaining rate limit, pagination,
tree fallback, rate-limit, and permission-degradation flags. A successful
fallback records that truncation occurred; it does not claim the original
recursive response was complete.

## Deliberate exclusions

- Contents API directory enumeration is not used; Trees avoids the 1,000-item
  directory response shape.
- Actual LFS objects are not fetched.
- A missing pull-request merge commit never falls back silently; current PR
  packing requires an explicit base, head, or available merge source.
- Results at the 3,000-file pull-request boundary are never described as
  complete.
