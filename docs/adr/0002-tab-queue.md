# ADR-0002: Run each batch in the Google tab

**Status:** Accepted
**Date:** 2026-12-29
**Record Type:** Retrospective
**Evidence:** Git History

## Context

The user can close the popup during a batch.

## Decision

Keep the selection in the popup until the user starts a batch. Run one batch at a time in the content script.

## Rationale

The tab can continue the work after the popup closes. A new popup can check progress without sending the command again.

## Alternatives

Not recorded.

## Consequences

Closing the popup clears an unconfirmed selection. A `pagehide` event invalidates a running batch.

## Implementation

`startBatch()` assigns a batch ID. `executeBatch()` processes the request. `monitor()` requests progress reports. The tab accepts a stop request only for the current batch ID.

## Related Symbols

| Symbol | File | Type | Lines |
|---|---|---|---|
| `monitor` | `extension/main.js` | function | [extension/main.js:178](../../extension/main.js#L178) |
| `startBatch` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:1232](../../extension/googleAiModeProcessor.js#L1232) |
| `executeBatch` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:1186](../../extension/googleAiModeProcessor.js#L1186) |
| `progress` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:974](../../extension/googleAiModeProcessor.js#L974) |

## Implementation Commit

- https://github.com/Krusty84/google-ai-mode-helper/commit/de47738748a2d3c6f02459c79272b2b30b472e46
- https://github.com/Krusty84/google-ai-mode-helper/commit/f23c8c6ae4a69c3d79b734427053bbc22148d9a3
- https://github.com/Krusty84/google-ai-mode-helper/commit/10c44c40999101800cf5e46b968a6cc099fde313
- https://github.com/Krusty84/google-ai-mode-helper/commit/212bbf4b50e9029e564b5b27b4b41300863674f4
