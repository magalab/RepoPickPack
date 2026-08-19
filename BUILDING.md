# Building RepoPickPack

## Prerequisites

- Node.js 24 or newer (see `.nvmrc`)
- npm 11 or newer

Install exactly the locked dependencies with `npm ci`.

## Commands

| Command                    | Purpose                                         |
| -------------------------- | ----------------------------------------------- |
| `npm run dev`              | Start Chrome development mode                   |
| `npm run dev:firefox`      | Start Firefox development mode                  |
| `npm run check`            | Run formatting, lint, type, and unit-test gates |
| `npm run audit`            | Audit vulnerabilities and locked licenses       |
| `npm run build:chrome`     | Build the Chrome extension                      |
| `npm run build:firefox`    | Build the Firefox extension                     |
| `npm run build:edge`       | Build the Edge extension                        |
| `npm run build:all`        | Build all browser targets                       |
| `npm run zip:all`          | Create store-ready archives                     |
| `npm run test:e2e`         | Build all targets and run Chromium/Edge E2E     |
| `npm run test:e2e:firefox` | Install and smoke-test the Firefox release ZIP  |
| `npm run release:prepare`  | Build ZIPs, verify them, and write checksums    |

Build output is written to `.output/`. Production failures are fatal; no source file fallback is used.

The E2E test requires Playwright Chromium. Install it once with `npx playwright install chromium`. Repository-page and GitHub API responses are controlled by the test, so it does not consume API quota or depend on production page content.

## Browser review

Before a release, load each unpacked build and verify the repository selector, popup, options, token clearing, ZIP contents, and generated manifest. Compare generated manifests with the assertions in `tests/manifest.test.ts`. Edge uses its explicit WXT target even though its runtime is Chromium-based.

## Release reproducibility

`package.json` is the only version source. Release tags must be `v<package-version>`. CI builds from `npm ci`, uploads browser archives, and records SHA-256 checksums.

See [docs/publishing.md](docs/publishing.md) for the draft-release workflow and store submission checklist.

## Reproducing source archives

The Firefox source archive contains the files needed to reproduce the
extension package. It intentionally excludes local planning files, generated
output, test reports, and dependency directories.

From the extracted source archive, run:

```sh
npm ci
npm run zip:firefox
```

The resulting extension archive is written to
`.output/repopickpack-<version>-firefox.zip`. `package.json` is the version
source and `package-lock.json` pins the complete dependency graph. No
environment variable or remote build service is required.
