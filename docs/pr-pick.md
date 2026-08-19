# PR Pick

PR Pick is available on GitHub pull-request pages. It reads change metadata through the paginated Pull Request Files API and asks the user to choose an immutable content source:

- **Head** reads added, modified, copied, and renamed paths from the head commit and supports heads hosted in a fork.
- **Base** reads corresponding paths from the base commit. For a rename it uses the previous path; an added file has no base content.
- **Merge Commit**, when GitHub provides one, reads the synthetic merge tree from the base repository. An unavailable commit fails visibly and never falls back to Head or Base.

Users can select added and modified files or added files only, then refine the result with normal checkboxes and Smart Pick rules. Deleted files are not synthesized into the archive; they are recorded as `skipped` in the Pack Manifest. The manifest records the PR number, Base SHA, Head SHA, selected source, available Merge Commit SHA, and pagination/partial state.

GitHub exposes at most 3,000 changed files through this API. If page 30 is full, RepoPickPack marks the response as potentially partial and disables packing rather than claiming the result is complete. A missing fork head also produces an explicit error. Diff and patch attachments are not yet generated.
