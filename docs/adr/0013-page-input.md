# ADR-0013: Stop automatic deletion clicks after user input on the page

**Status:** Accepted
**Date:** 2026-12-29
**Record Type:** Retrospective
**Evidence:** Git History

## Context

The user can interact with the Google page while the extension waits for a dialog.

## Decision

Stop automatic deletion clicks after a trusted event on the page. Monitor `pointerdown`, `touchstart`, `click`, `keydown` and `wheel`.

## Rationale

Not recorded.

## Alternatives

Not recorded.

## Consequences

The page still processes the input. A command that the script already sent can finish. The user may need to cancel an open dialog.

## Implementation

`processThread()` registers passive listeners during deletion. It ignores synthetic events and removes the listeners when the operation ends. `runThread()` checks for an interruption before confirmation.

## Related Symbols

| Symbol | File | Type | Lines |
|---|---|---|---|
| `processThread` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:700](../../extension/googleAiModeProcessor.js#L700) |
| `runThread` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:724](../../extension/googleAiModeProcessor.js#L724) |

## Implementation Commit

- https://github.com/Krusty84/google-ai-mode-helper/commit/62d603681b7c4023ed2cc5890101fa9b5377d2ba
