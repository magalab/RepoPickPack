# Pick Recipes

Pick Recipes are versioned local records for reusing a pack configuration. A recipe records:

- Include and Exclude rules;
- optional inclusive minimum and maximum file sizes in bytes;
- whether to include the Pack Manifest;
- the archive naming template, archive format, and directory structure fields;
- the LFS handling preference.

The naming template is currently fixed to `{repo}-{sha}`, the archive format is
ZIP, and the directory structure is preserved. These fields are part of the
versioned schema for future configuration, but are not user-editable yet.

Recipes never contain a personal access token, repository content, or download history. They are stored in browser extension storage, limited to 50 records, and can be deleted from the options page. Recipe import and export are intentionally deferred until a schema validation and conflict-handling design is available.
