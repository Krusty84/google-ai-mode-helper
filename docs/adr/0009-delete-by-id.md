# ADR-0009: Identify each deletion target by chat ID

**Status:** Accepted
**Date:** 2026-12-29
**Record Type:** Retrospective
**Evidence:** Git History

## Context

Two chats can have the same title. A title can also change or appear in a shorter form.

## Decision

Identify the selected chat by its unique `data-thread-id`. Check its pin state again before deletion.

## Rationale

The ID distinguishes chats when their titles match. A change to the pin state invalidates the selection.

## Alternatives

The previous implementation also required the title to match.

## Consequences

A title change alone no longer stops deletion. The list, filter and export still use titles.

## Implementation

`deleteTarget()` sends the ID and pin state. `selection()` rejects duplicate IDs. After scrolling, the script finds the row again and checks its ID and pin state.

## Related Symbols

| Symbol | File | Type | Lines |
|---|---|---|---|
| `deleteTarget` | `extension/main.js` | constant | [extension/main.js:247](../../extension/main.js#L247) |
| `identity` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:107](../../extension/googleAiModeProcessor.js#L107) |
| `selection` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:1191](../../extension/googleAiModeProcessor.js#L1191) |
| `selectedThread` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:134](../../extension/googleAiModeProcessor.js#L134) |

## Implementation Commit

- https://github.com/Krusty84/google-ai-mode-helper/commit/212bbf4b50e9029e564b5b27b4b41300863674f4
- https://github.com/Krusty84/google-ai-mode-helper/commit/7ebed3ce77a8dca7c5ea311ef9c601dbb77226ae
