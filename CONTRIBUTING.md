# Contributing

Use a focused branch and keep changes small enough to review. Before opening a pull request:

1. Run `npm ci` and `npm run check`.
2. Run the builds affected by your change.
3. Add tests for behavior changes and update public documentation.
4. Confirm no token, private repository content, fixture secret, or generated archive is committed.

Commit messages should follow Conventional Commits when practical. Pull requests must explain user impact, permissions changes, test evidence, and any migration risk.

Security issues must be reported privately as described in [SECURITY.md](SECURITY.md).
