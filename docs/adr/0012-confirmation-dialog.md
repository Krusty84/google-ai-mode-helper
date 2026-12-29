# ADR-0012: Check the origin of a shared confirmation dialog

**Status:** Accepted
**Date:** 2026-12-29
**Record Type:** Retrospective
**Evidence:** Mixed

## Context

Google can reuse a dialog and move it from the history panel to the page body.

## Decision

Track the dialog for each command. Reject a known origin in another row. Check the same confirmation control again before the click.

## Rationale

A dialog can lose its original parent when Google moves it. A shared container alone cannot identify a chat.

## Alternatives

Not recorded.

## Consequences

A dialog without a chat ID can remain ambiguous. In simulations, the script missed a different session ID on a parent element outside the panel.

## Implementation

`watchConfirmation()` records removals from the panel. For the shared dialog, it checks the menu return, dialog origin and focus. It also checks that the panel is hidden or inert.

## Related Symbols

| Symbol | File | Type | Lines |
|---|---|---|---|
| `watchConfirmation` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:276](../../extension/googleAiModeProcessor.js#L276) |
| `runThread` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:751](../../extension/googleAiModeProcessor.js#L751) |

## Implementation Commit

- https://github.com/Krusty84/google-ai-mode-helper/commit/62d603681b7c4023ed2cc5890101fa9b5377d2ba
- https://github.com/Krusty84/google-ai-mode-helper/commit/9a8fa88b241516ec96dc766a1c8ae7572420d759
