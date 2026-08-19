# Threat model

## Assets

- Optional personal access token
- Private repository paths and selected file bytes
- Local settings, recipes, task snapshots, and download history
- Integrity of the generated ZIP and Pack Manifest

## Trust boundaries

GitHub pages and API responses are external and untrusted. The content script
runs in an isolated extension world, and the background entrypoint accepts only
typed messages from this extension. Pack and cancel messages additionally
require an HTTPS `github.com` tab. Every raw file URL must exactly match the
selected owner, repository, 40-character commit SHA, and encoded path on the
allowed raw-content host.

Browser extension storage is local but is not an operating-system credential
vault. The browser download manager is trusted to persist completed archives;
a returned download ID is not treated as completion.

## Threats and controls

| Threat                                      | Control                                                                                                                                            | Residual risk                                                                |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Path traversal in repository names or files | Normalize archive paths, reject absolute/parent traversal, and sanitize filenames                                                                  | Unicode-confusable names remain visually ambiguous                           |
| HTML or attribute injection                 | Render external values with DOM nodes and `textContent`; avoid dynamic HTML                                                                        | A future UI change could reintroduce an unsafe sink and requires review      |
| Message spoofing or arbitrary network fetch | Validate message schema, sender ID, sender tab origin, task ID, raw host, commit, and path binding                                                 | A compromised extension context is outside this boundary                     |
| Token disclosure                            | Anonymous default, password input, local-only storage, optional Firefox consent, one-click clear, and no token fields in recipes/history/manifests | Local malware or a compromised browser profile may read extension storage    |
| Mutable-ref race                            | Resolve ref to immutable commit before tree and content requests                                                                                   | Repository access can still be revoked during a task                         |
| Incomplete API result                       | Tree fallback, PR boundary blocking, explicit API flags, and no “complete” claim after unresolved truncation                                       | GitHub can return malformed or inconsistent data                             |
| Memory exhaustion                           | 500-file and 100-MB-per-file limits, known-size warning, five-way fetch cap, cancellation                                                          | ZIP generation remains memory-backed; very large aggregate packs can fail    |
| Partial or interrupted download             | Per-file result records, partial status, persistent task snapshot, Downloads API completion event, and restart recovery                            | A browser crash during compression cannot resume individual compressed bytes |
| Dependency or build compromise              | Exact versions, lockfile, `npm ci`, vulnerability audit, reviewed license expressions, fatal builds, archive verification, and checksums           | Registry and CI account compromise require external operational controls     |

## Data flow

1. The content script reads only the active repository URL and user selection.
2. Repository identifiers and the optional token are sent to GitHub over HTTPS.
3. Selected immutable file responses enter extension memory.
4. ZIP creation and hashing occur locally.
5. The completed data URL is handed to the browser download manager.
6. Only metadata required for recovery and local history is stored locally.

There is no telemetry endpoint, project-operated authentication service, or
repository-content upload service in the release scope.
