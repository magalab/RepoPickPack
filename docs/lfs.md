# Git LFS behavior

RepoPickPack recognizes canonical Git LFS pointer files locally after download. A recognized pointer must use the v1 specification URL, a lowercase 64-character SHA-256 OID, and a non-negative safe integer size.

The pack policy has two modes:

- **Keep pointer files** preserves the pointer text in the ZIP and records the LFS OID and declared object size in the Pack Manifest.
- **Skip pointer files** omits the pointer text and records a `skipped` file result, reason, LFS OID, and declared object size.

The declared LFS size is metadata from the pointer, not a size verified against an object server. RepoPickPack does not currently download actual LFS objects and does not claim that the object is accessible. This avoids adding unverified authentication, cross-origin, and memory behavior.
