# Architecture

RepoPickPack separates browser entrypoints, platform APIs, GitHub integration, and pure domain logic.

- `entrypoints/` contains WXT lifecycle code and UI composition only.
- `src/core/` contains selection, filtering, task, naming, archive, and manifest logic with no browser or DOM dependency.
- `src/adapters/github/` parses GitHub URLs and implements API operations without exposing GitHub response shapes to core modules.
- `src/platform/` wraps storage and runtime behavior so browser-specific APIs stay at the boundary.
- `src/shared/` owns cross-entrypoint types and validated message contracts.

Downloads follow a fixed sequence: parse page context, resolve the visible ref to a commit SHA, scan the tree, snapshot the selection, fetch selected blobs, generate a manifest, create a ZIP locally, and pass the encoded archive to the browser download API. A task never silently changes commit after resolution.

If a recursive tree response is truncated, the GitHub adapter walks each directory tree separately. It stops with an explicit incomplete-result error if a directory response is itself truncated or the scan exceeds 100,000 entries. Active task snapshots are versioned in extension storage; after an extension-context restart, interrupted work becomes an explainable failed task instead of silently disappearing. History is capped at 100 entries.

Each active download owns an `AbortController` keyed by an unguessable task ID. A cancel message aborts in-flight fetches and prevents archive saving. Transient network, rate-limit, and server failures use bounded exponential retry; authentication and other permanent client failures do not. Packs are currently limited to 500 files and 100 MB per file, with a memory warning above 250 MB of known input size.

After handing an archive to the browser Downloads API, the task remains in `saving` until the browser reports `complete`. An `interrupted` event becomes a failed task, and cancellation aborts both fetch work and an active browser download. A returned download ID alone is never treated as successful persistence.

All repository names, refs, paths, API payloads, and stored values are untrusted. UI code uses DOM text nodes, URL allowlists, path normalization, and typed message validation.
