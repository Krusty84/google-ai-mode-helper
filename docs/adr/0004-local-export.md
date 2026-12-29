# ADR-0004: Save selected chats as local Markdown files

**Status:** Accepted
**Date:** 2026-12-29
**Record Type:** Retrospective
**Evidence:** Git History

## Context

A selection can contain several chats with the same title.

## Decision

Save one selected chat as a Markdown file. For multiple selections, put each successful export in a ZIP file.

## Rationale

The sequence number in each ZIP entry keeps files with the same title separate.

## Alternatives

Not recorded.

## Consequences

The export can skip a chat and continue. If only one of several selected chats succeeds, the extension still creates a ZIP file. Downloaded files remain after chat deletion.

## Implementation

`start()` loads the export script and loads JSZip for multiple selections. `markdown()` converts page elements to Markdown. `exportChats()` collects the files. `download()` starts the browser download.

## Related Symbols

| Symbol | File | Type | Lines |
|---|---|---|---|
| `start` | `extension/main.js` | function | [extension/main.js:343](../../extension/main.js#L343) |
| `exportChats` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:1140](../../extension/googleAiModeProcessor.js#L1140) |
| `markdown` | `extension/googleAiModeExport.js` | function | [extension/googleAiModeExport.js:47](../../extension/googleAiModeExport.js#L47) |
| `download` | `extension/googleAiModeExport.js` | function | [extension/googleAiModeExport.js:190](../../extension/googleAiModeExport.js#L190) |

## Implementation Commit

- https://github.com/Krusty84/google-ai-mode-helper/commit/10c44c40999101800cf5e46b968a6cc099fde313
- https://github.com/Krusty84/google-ai-mode-helper/commit/6eb00290c4947fd7a7de18973907e14043ad5dac
- https://github.com/Krusty84/google-ai-mode-helper/commit/9a8fa88b241516ec96dc766a1c8ae7572420d759
