# RepoPickPack

Pick files, not the whole repo.

RepoPickPack is a privacy-friendly browser extension for selecting files and directories on GitHub and downloading only the content you need. Files are fetched from GitHub and packed locally in the browser.

## Status

RepoPickPack is under active development. The first release targets Chrome, Firefox, and Edge with:

- file and directory selection on repository pages;
- downloads pinned to an immutable commit;
- local ZIP creation;
- an optional, versioned pack manifest;
- anonymous access by default and optional personal access token authentication.

Pull-request packs support immutable Head, Base, or available Merge Commit content selection. Additional hosting providers are planned separately.

## Scope

The current development version includes GitHub repository file and directory
selection, immutable Commit resolution, local ZIP generation, Pack Manifest,
Smart Pick rules, PR Pick, local Pick Recipes, download history, optional PAT
authentication, and Git LFS Pointer preserve/skip handling.

It does not download actual LFS objects, provide OAuth Worker authentication,
support other hosting providers, upload unselected repository content, or act
as a Git client, editor, issue manager, or cloud synchronization service.

Smart Pick Include/Exclude rules are available in the repository picker. Their exact, cross-platform semantics are documented in [docs/smart-pick.md](docs/smart-pick.md).

Smart Pick rules can be saved as local Pick Recipes and managed with download history from the options page. Recipes never contain authentication tokens.

PR Pick behavior, rename/delete semantics, fork handling, and the 3,000-file API boundary are documented in [docs/pr-pick.md](docs/pr-pick.md).
GitHub stops exposing PR file results at 3,000 files; RepoPickPack blocks an incomplete PR pack instead of claiming it is complete.

## Development

Requirements: Node.js 24 or newer and npm 11 or newer.

```sh
npm ci
npm run check
npm run build:all
```

Use `npm run dev` for Chrome development or `npm run dev:firefox` for Firefox. See [BUILDING.md](BUILDING.md) for packaging and browser-specific details.

Security and platform boundaries are documented in [the threat model](docs/threat-model.md), [the API capability matrix](docs/api-capabilities.md), and [the permissions guide](docs/permissions.md).

## Privacy and security

Repository content is requested directly from GitHub and processed locally. RepoPickPack has no telemetry and does not upload repository content to a project-operated service. See [PRIVACY.md](PRIVACY.md), [SECURITY.md](SECURITY.md), and [docs/permissions.md](docs/permissions.md).

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md) before opening a change.

## License

Copyright © 2026 RepoPickPack contributors. Licensed under the MIT License. See [LICENSE](LICENSE).
