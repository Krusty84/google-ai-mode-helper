# ADR-0007: Delete the open chat last

**Status:** Accepted
**Date:** 2026-12-29
**Record Type:** Retrospective
**Evidence:** Git History

## Context

Google can change `mtid` or reload the page when the user deletes the open chat.

## Decision

Put the open chat last in the review list and in the deletion queue. Check its ID again when the batch starts.

## Rationale

A reload during the last deletion cannot interrupt earlier deletions.

## Alternatives

Not recorded.

## Consequences

A change to the open chat between review and confirmation can stop the batch.

## Implementation

`activeChatId()` checks the active row, then the URL, then visible session IDs. `startBatch()` checks the ID and sorts the selection. During verification of the open chat, the script uses `withoutThread()` to compare URLs without `mtid`.

## Related Symbols

| Symbol | File | Type | Lines |
|---|---|---|---|
| `activeIds` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:154](../../extension/googleAiModeProcessor.js#L154) |
| `activeChatId` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:162](../../extension/googleAiModeProcessor.js#L162) |
| `startBatch` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:1232](../../extension/googleAiModeProcessor.js#L1232) |
| `withoutThread` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:706](../../extension/googleAiModeProcessor.js#L706) |

## Implementation Commit

- https://github.com/Krusty84/google-ai-mode-helper/commit/305671b9584ac80998f1d6e6a2bc678c8ed83dd0
- https://github.com/Krusty84/google-ai-mode-helper/commit/6eb00290c4947fd7a7de18973907e14043ad5dac
