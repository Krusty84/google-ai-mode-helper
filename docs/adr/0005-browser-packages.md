# ADR-0005: Build three browser packages from one extension

**Status:** Accepted
**Date:** 2026-12-29
**Record Type:** Retrospective
**Evidence:** Git History

## Context

Firefox, Chrome and Safari use different icons and manifest settings.

## Decision

Keep common files in `extension/`. Merge the settings and files for each browser during the build.

## Rationale

A separate merge of `action` keeps the common popup path and title when a browser supplies its own icons.

## Alternatives

Not recorded.

## Consequences

Each browser has a separate folder and ZIP file. The common manifest supplies the version for all packages.

## Implementation

`files()` reads the common files and the files for each browser. `save()` creates the ZIP file and checks its CRC values before it writes the file.

## Related Symbols

| Symbol | File | Type | Lines |
|---|---|---|---|
| `files` | `build.mjs` | function | [build.mjs:18](../../build.mjs#L18) |
| `save` | `build.mjs` | function | [build.mjs:29](../../build.mjs#L29) |

## Implementation Commit

- https://github.com/Krusty84/google-ai-mode-helper/commit/101f1e2361eb9aa8b8308ba38509ffec75429f50
