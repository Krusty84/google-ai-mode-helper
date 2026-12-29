# ADR-0016: Use new chat IDs to measure history loading progress

**Status:** Accepted
**Date:** 2026-12-29
**Record Type:** Retrospective
**Evidence:** Git History

## Context

Google can load history slowly and return a final page with fewer chats. A loading indicator can remain visible.

## Decision

Continue while new IDs appear. Stop after eight seconds without new IDs, a loading indicator or a load button. Report a timeout after 30 seconds without new IDs.

## Rationale

New IDs show progress even after many pages. A persistent loading indicator does not establish progress.

## Alternatives

The previous loader stopped after 80 steps or three consecutive steps without new chats.

## Consequences

The loader stops if a previous ID disappears. The user can stop loading or try again after a timeout.

## Implementation

`loadHistory()` clicks the load button only once between increases in the ID count. `historyLoading()` excludes indicators for individual chats. `historyScroller()` finds the scroll area.

## Related Symbols

| Symbol | File | Type | Lines |
|---|---|---|---|
| `historyLoading` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:996](../../extension/googleAiModeProcessor.js#L996) |
| `historyScroller` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:1004](../../extension/googleAiModeProcessor.js#L1004) |
| `loadHistory` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:1011](../../extension/googleAiModeProcessor.js#L1011) |

## Implementation Commit

- https://github.com/Krusty84/google-ai-mode-helper/commit/438ba386d4b5ecbbafd16a40032f841e42821657
