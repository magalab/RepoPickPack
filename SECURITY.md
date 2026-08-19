# Security Policy

## Supported versions

Security updates are provided for the latest published version.

## Reporting a vulnerability

Do not open a public issue for a vulnerability. Use GitHub's private vulnerability reporting feature for this repository. Include affected versions, reproduction steps, impact, and a minimal proof of concept. Do not include real tokens or private repository content.

Maintainers aim to acknowledge reports within seven days. A fix and disclosure timeline will be coordinated with the reporter.

## Security model

RepoPickPack requests repository data directly from GitHub, creates archives locally, validates runtime messages, and treats repository paths and metadata as untrusted input. Personal access tokens are optional and must never enter logs, manifests, recipes, or exported diagnostics.

The detailed assets, boundaries, abuse cases, controls, and residual risks are documented in [docs/threat-model.md](docs/threat-model.md).
