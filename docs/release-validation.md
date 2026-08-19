# Release validation

Use one completed copy of this record for every release candidate. A
successful build, archive inspection, or a different browser engine is not a
substitute for loading the extension in the named browser.

## Release identity

- Version and tag:
- Commit SHA:
- Tester and date:
- Operating system:
- Artifact filenames and SHA-256 values:

## Automated evidence

Attach or link the complete output for each command.

- `npm ci`
- `npm run check`
- `npm run test:e2e`
- `npm run test:e2e:firefox`
- `npm run release:prepare`
- `node scripts/verify-release.mjs v<version>`

The Firefox smoke temporarily installs the unsigned packaged extension
through WebDriver BiDi and verifies that its content-script launcher mounts
exactly once on a public repository. The release verifier checks each
packaged manifest's version, Manifest version, background registration,
popup, Options page, content script, required files, and source-package
exclusions. It does not prove that a browser accepted or ran the extension.

## Manual regression checklist

Run this checklist for Chrome, Firefox, and Edge release candidates.

- Load the unpacked extension without warnings.
- Open a public repository root, branch, nested directory, and file page.
- Confirm the picker mounts once after full navigation and SPA navigation.
- Select one file, several files, and a directory-filtered set.
- Confirm the archive filename contains the repository and short commit SHA.
- Confirm file paths and bytes match the pinned commit.
- Confirm the manifest records the repository, ref, commit, app version, hashes, and failures.
- Disable the manifest and confirm it is absent.
- Save and clear a token; confirm it never appears in the archive or console.
- Cancel the file picker without starting a download.
- Exercise a rate-limited or unauthorized response and confirm a readable error appears.
- Inspect the final manifest and confirm permissions have not expanded.

## Per-browser runtime evidence

Create one section for Chrome, Firefox, and Edge.

- Browser name and exact version:
- Build or store ZIP tested:
- Installation method and temporary profile location:
- Extension-management page screenshot or log showing a warning-free load:
- Background context evidence (service worker for MV3, background page for MV2):
- Popup opened and screenshot/result:
- Options page opened, settings saved, and screenshot/result:
- GitHub repository page used:
- Content picker mounted once after initial load:
- Content picker mounted once after an SPA navigation:
- One-file download result and ZIP manifest inspection:
- Relevant console output attached:
- Result: pass / fail
- Failure notes and issue link:

For Firefox, record the stable extension ID and verify that the candidate is
Manifest V2 with `background.js`, `browser_action`, `options_ui`, and the
GitHub content script registered. For Chrome and Edge, verify the Manifest V3
service worker is active.

## Sign-off

- All manual regression items completed in all three browsers:
- Permission diff reviewed:
- Known deviations explicitly accepted by:
- Release decision and date:

Blank fields mean the candidate has not passed installation validation.
