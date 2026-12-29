# ADR-0017: Keep diagnostic warnings and remove the event log

**Status:** Accepted
**Date:** 2026-12-29
**Record Type:** Retrospective
**Evidence:** Git History

## Context

An accessible label can include a private chat title.

## Decision

Use fixed console warnings and command checks for page errors. Remove the optional event recorder and its popup controls.

## Rationale

Command checks can identify a missing marker or a blocked command without copying the label.

## Alternatives

The previous version kept up to 256 events in the tab and offered a JSON download.

## Consequences

Users can inspect warnings in the tab console. They can no longer save the event log or start a manual menu test.

## Implementation

`diagnostics()` reports command positions and flags. `errorText()` sends page warnings to the console. The package tests check that all three archives exclude the recorder.

## Related Symbols

| Symbol | File | Type | Lines |
|---|---|---|---|
| `errorText` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:26](../../extension/googleAiModeProcessor.js#L26) |
| `diagnostics` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:251](../../extension/googleAiModeProcessor.js#L251) |

## Implementation Commit

- https://github.com/Krusty84/google-ai-mode-helper/commit/1abe55aa8c28d8c93b00e26d8ad29459b6d644cf
- https://github.com/Krusty84/google-ai-mode-helper/commit/e0c6b1a7e5f7e04bd0bd5615f5893c0582037f50
- https://github.com/Krusty84/google-ai-mode-helper/commit/7ebed3ce77a8dca7c5ea311ef9c601dbb77226ae
- https://github.com/Krusty84/google-ai-mode-helper/commit/438ba386d4b5ecbbafd16a40032f841e42821657
