# ADR-0001: Access the Google page from the active tab

**Status:** Accepted
**Date:** 2026-12-29
**Record Type:** Retrospective
**Evidence:** Git History

## Context

Google can show the same sidebar button on a search page and on the home page.

## Decision

Use `activeTab` and `scripting` when the user opens the popup. Check the URL and locate the history panel before reading chats.

## Rationale

The URL can lose the `udm` parameter during navigation. A sidebar button alone cannot identify the history panel.

## Alternatives

Not recorded.

## Consequences

The extension needs access to the current tab. Changes to the page structure can prevent a scan.

## Implementation

`refresh()` calls `initialScan()` when the popup opens. `initialScan()` checks the URL and calls `installProcessor()`. `expandHistory()` can open the sidebar before Google creates the panel. `findPanel()` checks for one visible panel.

## Related Symbols

| Symbol | File | Type | Lines |
|---|---|---|---|
| `refresh` | `extension/main.js` | function | [extension/main.js:312](../../extension/main.js#L312) |
| `initialScan` | `extension/main.js` | function | [extension/main.js:277](../../extension/main.js#L277) |
| `installProcessor` | `extension/main.js` | function | [extension/main.js:271](../../extension/main.js#L271) |
| `findPanel` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:46](../../extension/googleAiModeProcessor.js#L46) |
| `expandHistory` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:627](../../extension/googleAiModeProcessor.js#L627) |

## Implementation Commit

- https://github.com/Krusty84/google-ai-mode-helper/commit/de47738748a2d3c6f02459c79272b2b30b472e46
- https://github.com/Krusty84/google-ai-mode-helper/commit/f23c8c6ae4a69c3d79b734427053bbc22148d9a3
- https://github.com/Krusty84/google-ai-mode-helper/commit/305671b9584ac80998f1d6e6a2bc678c8ed83dd0
- https://github.com/Krusty84/google-ai-mode-helper/commit/9977c214d9c5ca92b430046fc0becb8dc509dc57
- https://github.com/Krusty84/google-ai-mode-helper/commit/ef27cd322e78c3357b60ec829253253215181a1a
- https://github.com/Krusty84/google-ai-mode-helper/commit/6eb00290c4947fd7a7de18973907e14043ad5dac
- https://github.com/Krusty84/google-ai-mode-helper/commit/7ebed3ce77a8dca7c5ea311ef9c601dbb77226ae
- https://github.com/Krusty84/google-ai-mode-helper/commit/438ba386d4b5ecbbafd16a40032f841e42821657
