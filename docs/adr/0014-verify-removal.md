# ADR-0014: Count removals from the history panel and correct the count if rows return

**Status:** Accepted
**Date:** 2026-12-29
**Record Type:** Retrospective
**Evidence:** Git History

## Context

Google can unload rows, add chats or restore a row after a deletion.

## Decision

Check that the selected ID disappears. Verify the remaining IDs and pin states before counting a removal. Subtract restored chats from the count.

## Rationale

A detached row alone can indicate that Google unloaded part of the list.

## Alternatives

The earlier check required the row count to decrease by one after deletion of the open chat.

## Consequences

New rows can appear during verification. If the open chat was the only row, a new row prevents confirmation. The page cannot confirm the server state.

## Implementation

`deleteSnapshot()` checks the remaining entries. The script doubles the final wait for a stable list. `checkReturns()` detects restored IDs. `reconcile()` removes each restored ID from the completed set once.

## Related Symbols

| Symbol | File | Type | Lines |
|---|---|---|---|
| `deleteSnapshot` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:144](../../extension/googleAiModeProcessor.js#L144) |
| `reconcile` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:961](../../extension/googleAiModeProcessor.js#L961) |
| `checkReturns` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:968](../../extension/googleAiModeProcessor.js#L968) |
| `executeBatch` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:1186](../../extension/googleAiModeProcessor.js#L1186) |

## Implementation Commit

- https://github.com/Krusty84/google-ai-mode-helper/commit/305671b9584ac80998f1d6e6a2bc678c8ed83dd0
- https://github.com/Krusty84/google-ai-mode-helper/commit/212bbf4b50e9029e564b5b27b4b41300863674f4
- https://github.com/Krusty84/google-ai-mode-helper/commit/7ebed3ce77a8dca7c5ea311ef9c601dbb77226ae
- https://github.com/Krusty84/google-ai-mode-helper/commit/9a8fa88b241516ec96dc766a1c8ae7572420d759
- https://github.com/Krusty84/google-ai-mode-helper/commit/51f4a9914e7fb7b2021550a7a6e6ac86e88124ba
