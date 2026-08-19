# Permission usage

| Permission                            | Reason                                                          |
| ------------------------------------- | --------------------------------------------------------------- |
| `storage`                             | Save settings, optional token, and versioned task state locally |
| `downloads`                           | Save the completed ZIP through the browser download manager     |
| `https://github.com/*`                | Add selection controls to repository pages                      |
| `https://api.github.com/*`            | Resolve commits, scan trees, and fetch selected file content    |
| `https://raw.githubusercontent.com/*` | Fetch immutable selected content when required                  |

RepoPickPack does not request access to unrelated sites, browsing history, tabs, cookies, clipboard, or identity. New permissions require a documented user-facing need, tests, and manual manifest review.

Firefox 140 or later is required. Its built-in data disclosure records repository-page activity sent to GitHub as required for the primary feature. Authentication information is optional and is requested only when a user chooses to save a personal access token; declining leaves anonymous access available. Clearing the token also removes that optional consent. No telemetry or project-operated collection service is used.
