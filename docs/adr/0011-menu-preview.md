# ADR-0011: Check the first chat menu before enabling deletion

**Status:** Accepted
**Date:** 2026-12-29
**Record Type:** Retrospective
**Evidence:** Git History

## Context

Google can change a menu or leave the history panel hidden after the menu opens.

## Decision

Check the first available menu when the popup opens. End this check before the delete command. Check each selected menu again during deletion.

## Rationale

A successful check of the first menu cannot establish that the next menu has the same commands.

## Alternatives

Not recorded.

## Consequences

A failed check disables deletion. Export can still work. A list refresh does not repeat the initial check.

## Implementation

`checkMenu()` requests a preview. Before closing the menu, `useChatMenu()` checks its owner again. The script can send `Escape` if the menu stays open.

## Related Symbols

| Symbol | File | Type | Lines |
|---|---|---|---|
| `refresh` | `extension/main.js` | function | [extension/main.js:312](../../extension/main.js#L312) |
| `checkMenu` | `extension/main.js` | function | [extension/main.js:249](../../extension/main.js#L249) |
| `useChatMenu` | `extension/googleAiModeProcessor.js` | function | [extension/googleAiModeProcessor.js:427](../../extension/googleAiModeProcessor.js#L427) |

## Implementation Commit

- https://github.com/Krusty84/google-ai-mode-helper/commit/f23c8c6ae4a69c3d79b734427053bbc22148d9a3
- https://github.com/Krusty84/google-ai-mode-helper/commit/65dd475477bf4f3dc96157fee0c0aa4a66c757ef
- https://github.com/Krusty84/google-ai-mode-helper/commit/10c44c40999101800cf5e46b968a6cc099fde313
- https://github.com/Krusty84/google-ai-mode-helper/commit/28b8858607247f55c0f7d1e2a503f320c1552ac3
- https://github.com/Krusty84/google-ai-mode-helper/commit/7ebed3ce77a8dca7c5ea311ef9c601dbb77226ae
- https://github.com/Krusty84/google-ai-mode-helper/commit/438ba386d4b5ecbbafd16a40032f841e42821657
