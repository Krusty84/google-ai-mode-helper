# ADR-0010: Check the menu owner before sending a delete command

**Status:** Accepted
**Date:** 2026-12-29
**Record Type:** Retrospective
**Evidence:** Mixed

## Context

Google can move a chat menu outside the history panel. The menu can lack a direct link to its button.

## Decision

Require the matching action control and one delete marker. Check the menu owner and visible command again before the click.

## Rationale

A menu can move while it opens. The script can track the same element across that move.

## Alternatives

Earlier versions used the chat title in the accessible label to check a menu without a direct link.

## Consequences

The queue stops if the script detects two new menus. In a simulation, the script accepted a menu whose `jsowner` identified another chat.

## Implementation

`watchHost()` tracks menu elements. `useChatMenu()` checks ID references, the row or the expanded control. `inspectDelete()` checks the visible command text and control state.

## Related Symbols

| Symbol | File | Type | Lines |
|---|---|---|---|
| `menuButton` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:377](../../extension/googleAiModeProcessor.js#L377) |
| `watchHost` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:391](../../extension/googleAiModeProcessor.js#L391) |
| `useChatMenu` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:427](../../extension/googleAiModeProcessor.js#L427) |
| `inspectDelete` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:191](../../extension/googleAiModeProcessor.js#L191) |

## Implementation Commit

- https://github.com/Krusty84/google-ai-mode-helper/commit/6eb00290c4947fd7a7de18973907e14043ad5dac
- https://github.com/Krusty84/google-ai-mode-helper/commit/207ff859900e816d932cf401635fafb646e8e26c
- https://github.com/Krusty84/google-ai-mode-helper/commit/f777b52b897760ef30ed953393f011870641a210
- https://github.com/Krusty84/google-ai-mode-helper/commit/28b8858607247f55c0f7d1e2a503f320c1552ac3
- https://github.com/Krusty84/google-ai-mode-helper/commit/7ebed3ce77a8dca7c5ea311ef9c601dbb77226ae
- https://github.com/Krusty84/google-ai-mode-helper/commit/62d603681b7c4023ed2cc5890101fa9b5377d2ba
