# Publishing

## Release preparation

1. Update `package.json`; it is the only version source.
2. Update `CHANGELOG.md` and public documentation.
3. Run `npm ci`, `npm run check`, and `npm run test:e2e`.
4. Run `npm run release:prepare`.
5. Inspect every generated manifest and archive.
6. Load the unpacked Chrome, Firefox, and Edge builds, complete `docs/release-validation.md`, and retain the completed record with the release evidence.
7. Create and push the exact tag `v<package-version>` only after review.

The tag workflow repeats all gates, verifies the Tag/Package/Manifest versions, creates three store ZIPs plus the Firefox source ZIP, generates `checksums-sha256.txt`, uploads an immutable workflow artifact, and creates a draft GitHub Release. It never publishes directly to a browser store.

## Artifacts

- `repopickpack-<version>-chrome.zip`
- `repopickpack-<version>-firefox.zip`
- `repopickpack-<version>-edge.zip`
- `repopickpack-<version>-sources.zip`
- `checksums-sha256.txt`

The release verifier opens the ZIPs and checks their versions, Manifest versions, required entrypoints, and source-package exclusions. The source ZIP must be rebuildable using the [source archive instructions](../BUILDING.md#reproducing-source-archives).

## Store submission

Store submission remains a deliberate manual gate. Before uploading, confirm listing text, privacy-policy URL, support URL, screenshots, permissions disclosure, minimum browser version, and the stable Firefox extension ID. Record the submitted artifact checksum and store review result in the release notes.

Chrome and Edge use Manifest V3 packages. Firefox currently uses Manifest V2 and also requires the source archive. Do not substitute one browser ZIP for another even when the runtime engines are related.

## Rollback

Do not overwrite an existing release artifact or tag. If a package is invalid, withdraw it from store review, document the reason, increment the patch version, rebuild from a clean checkout, and create a new tag.
