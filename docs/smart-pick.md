# Smart Pick rules

Smart Pick filters repository-relative paths before a pack starts. Rules are case-sensitive and use `/` as the path separator on every operating system.

- `*` matches zero or more characters inside one path segment.
- `**` matches across directory boundaries.
- `**/` also matches at the repository root.
- `?` matches one character inside a path segment.
- Dot files are matched normally.
- Rules are separated by commas or new lines.
- Include rules run first. An empty Include list includes every file.
- Exclude rules run second and take precedence.
- Optional minimum and maximum sizes use MiB in the UI and inclusive byte boundaries in saved rules.
- Files with unknown size are explicitly excluded while a size condition is active; the picker reports their count instead of treating the size as zero.
- Character classes, brace expansion, negated rules, and symbolic-link traversal are not supported.

Examples:

```text
include: src/**, public/**, README.md, LICENSE
exclude: **/*.test.*, **/fixtures/**, **/*.map
```

The picker shows matched and excluded counts. Applied rules and excluded file statuses are written to the optional Pack Manifest so the selection can be audited later.
