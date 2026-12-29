# ADR-0003: Check page changes with an observer and a timer

**Status:** Accepted
**Date:** 2026-12-29
**Record Type:** Retrospective
**Evidence:** Git History

## Context

Google can add a control before the control becomes visible. A CSS transition can change visibility.

## Decision

Check the condition again after a DOM change or a timer event.

## Rationale

The observer detects changes to elements and attributes. The timer also covers CSS transitions.

## Alternatives

Not recorded.

## Consequences

A background tab can extend the wait. The script limits how much a delayed timer can reduce the remaining time.

## Implementation

`waitForChange()` starts a `MutationObserver` and a timer. The first event stops both. `wait()` checks the condition and tracks the remaining time.

## Related Symbols

| Symbol | File | Type | Lines |
|---|---|---|---|
| `waitForChange` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:213](../../extension/googleAiModeProcessor.js#L213) |
| `wait` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:226](../../extension/googleAiModeProcessor.js#L226) |

## Implementation Commit

- https://github.com/Krusty84/google-ai-mode-helper/commit/de47738748a2d3c6f02459c79272b2b30b472e46
- https://github.com/Krusty84/google-ai-mode-helper/commit/65dd475477bf4f3dc96157fee0c0aa4a66c757ef
- https://github.com/Krusty84/google-ai-mode-helper/commit/1abe55aa8c28d8c93b00e26d8ad29459b6d644cf
