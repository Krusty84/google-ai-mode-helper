# ADR-0008: Store favorite title filters in the browser profile

**Status:** Accepted
**Date:** 2026-12-29
**Record Type:** Retrospective
**Evidence:** Git History

## Context

The user can save a title filter and use it again after the popup closes.

## Decision

Store the full text of each favorite in `localStorage` under `favoriteFilters`.

## Rationale

Not recorded.

## Alternatives

Not recorded.

## Consequences

The extension does not synchronize favorites between devices. The filter still works if the browser blocks storage.

## Implementation

`favoriteIndex()` compares filters without regard to case. `renderFavorites()` shows a short tag for a phrase. When the user selects the tag, the popup restores the full text.

## Related Symbols

| Symbol | File | Type | Lines |
|---|---|---|---|
| `favoriteIndex` | `extension/main.js` | function | [extension/main.js:33](../../extension/main.js#L33) |
| `renderFavorites` | `extension/main.js` | function | [extension/main.js:46](../../extension/main.js#L46) |

## Implementation Commit

- https://github.com/Krusty84/google-ai-mode-helper/commit/3b3ebe15c2e5c0a3f211ceab176130138e9ef126
