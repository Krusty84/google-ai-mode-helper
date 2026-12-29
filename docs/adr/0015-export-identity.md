# ADR-0015: Check session IDs and message content before export

**Status:** Accepted
**Date:** 2026-12-29
**Record Type:** Retrospective
**Evidence:** Mixed

## Context

Google can change the active chat ID before it replaces the previous messages. A session ID can occur above the message container.

## Decision

Check the selected ID against visible session IDs. When the extension switches chats, compare the new messages with the previous messages. Wait for stable Markdown.

## Rationale

A new session ID alone does not establish that Google replaced the previous answer.

## Alternatives

The earlier check accepted unchanged answer text when the nearest session ID matched.

## Consequences

Identical questions and answers can cause the extension to skip a chat. In simulations without a session ID, the extension exported another chat. It also included links from hidden sources.

## Implementation

`readChat()` checks the container, its ancestors and its descendants. `previousChat()` records answers and prompts before navigation. `read()` checks for old content during conversion.

## Related Symbols

| Symbol | File | Type | Lines |
|---|---|---|---|
| `activeIds` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:154](../../extension/googleAiModeProcessor.js#L154) |
| `readChat` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:1046](../../extension/googleAiModeProcessor.js#L1046) |
| `previousChat` | `extension/googleAiModeExport.js` | function | [extension/googleAiModeExport.js:147](../../extension/googleAiModeExport.js#L147) |
| `read` | `extension/googleAiModeExport.js` | function | [extension/googleAiModeExport.js:166](../../extension/googleAiModeExport.js#L166) |

## Implementation Commit

- https://github.com/Krusty84/google-ai-mode-helper/commit/10c44c40999101800cf5e46b968a6cc099fde313
- https://github.com/Krusty84/google-ai-mode-helper/commit/6eb00290c4947fd7a7de18973907e14043ad5dac
- https://github.com/Krusty84/google-ai-mode-helper/commit/62d603681b7c4023ed2cc5890101fa9b5377d2ba
- https://github.com/Krusty84/google-ai-mode-helper/commit/9a8fa88b241516ec96dc766a1c8ae7572420d759
