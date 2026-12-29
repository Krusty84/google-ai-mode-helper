# ARCHITECTURE: Google AI Mode Helper

**Status:** Draft
**Date:** 2026-12-29
**Record Type:** Retrospective
**Evidence:** Mixed

## Overview

Google AI Mode Helper lets users select, export and delete chats in Firefox, Chrome and Safari.
The popup collects the selection. A content script in the Google tab runs one batch at a time.
[package.json:5](../package.json#L5) [docs/adr/0002-tab-queue.md:14](adr/0002-tab-queue.md?plain=1#L14)

See [README.md:23](../README.md?plain=1#L23) for installation and [README.md:46](../README.md?plain=1#L46) for operating instructions.

## System context

The extension uses the `activeTab` and `scripting` permissions when the user opens the popup.
It reads the document object model (DOM) and operates the controls on the Google page.
Google processes the requests from that page.
[extension/manifest.json:6](../extension/manifest.json#L6) [docs/adr/0001-active-tab.md:14](adr/0001-active-tab.md?plain=1#L14) [PRIVACY.md:21](../PRIVACY.md?plain=1#L21)

```plantuml
@startuml
left to right direction
actor User
rectangle "Browser" {
  rectangle "Google AI Mode Helper" as Helper
  rectangle "Google AI Mode page" as Page
}
cloud "Google" as Google
folder "Local downloads" as Files
User --> Helper : Select chats and confirm actions
Helper --> Page : Operate page controls
Page --> Helper : History and messages
Page <--> Google : Page requests and responses
Helper --> Files : Markdown or ZIP
@enduml
```

The extension processes chat data in browser memory. It sends no chat data to the developer or to analytics services.
Deleting a chat leaves downloaded files on the device. [PRIVACY.md:13](../PRIVACY.md?plain=1#L13)

## Repository structure

| Path | Purpose | Source |
| --- | --- | --- |
| `extension/` | Common Manifest V3 settings, popup and scripts | [extension/manifest.json:2](../extension/manifest.json#L2) |
| `firefox/` | Gecko settings and keyboard shortcut | [firefox/manifest.json:2](../firefox/manifest.json#L2) |
| `chrome/` | Minimum Chrome version and icons | [chrome/manifest.json:2](../chrome/manifest.json#L2) |
| `safari/` | Extension and toolbar icons | [safari/manifest.json:2](../safari/manifest.json#L2) |
| `tests/` | Simulated Google page and package checks | [tests/googleAiModeHistory.test.mjs:26](../tests/googleAiModeHistory.test.mjs#L26) [tests/build.test.mjs:17](../tests/build.test.mjs#L17) |
| `docs/adr/` | Architecture decisions and links to implementation commits | [docs/adr/0001-active-tab.md:14](adr/0001-active-tab.md?plain=1#L14) |
| `.github/workflows/` | Release automation | [.github/workflows/release.yml:3](../.github/workflows/release.yml#L3) |
| `dist/` | Generated browser folders, browser ZIP files and source ZIP file | [build.mjs:45](../build.mjs#L45) [build.mjs:60](../build.mjs#L60) |

## System components

The popup and the content script each load a copy of `googleAiModeConfig.js`.
In the tab, `googleAiModeCommands.js` adds the command labels and the list of blocked commands to `AIM_CONFIG`.
[extension/main.html:8](../extension/main.html#L8) [extension/main.js:268](../extension/main.js#L268) [extension/googleAiModeCommands.js:6](../extension/googleAiModeCommands.js#L6)

```plantuml
@startuml
package "Extension popup" {
  component "main.html and main.css" as View
  component "main.js" as Popup
  component "googleAiModeConfig.js" as PopupConfig
}
package "Google tab" {
  component "googleAiModeConfig.js" as TabConfig
  component "googleAiModeCommands.js" as Commands
  component "googleAiModeProcessor.js" as Processor
  component "googleAiModeExport.js" as Exporter
  component "jszip.min.js" as Zip
  rectangle "Page DOM" as DOM
}
View -- Popup
Popup ..> PopupConfig : URL and timing
Popup --> Processor : Requests
Processor --> Popup : Rows and progress
Commands --> TabConfig : Add labels
Processor ..> TabConfig : Selectors and limits
Processor --> DOM : Read, observe and click
Processor --> Exporter : Read chats and start download
Exporter --> DOM : Read messages and sources
Exporter ..> Zip : Multiple chats
@enduml
```

`main.js` sends requests to frame 0 on the `google-ai-mode-helper-v1` channel.
The processor handles requests and controls the batch.
The popup loads the export script on demand. It loads JSZip only for multiple selections.
[extension/main.js:141](../extension/main.js#L141) [extension/googleAiModeProcessor.js:1181](../extension/googleAiModeProcessor.js#L1181) [extension/main.js:311](../extension/main.js#L311)

## Startup and execution

1. **Open the popup.** `refresh(true)` checks the active tab URL. It loads the configuration, command labels and processor in that order. The processor prevents duplicate installation. [extension/main.js:396](../extension/main.js#L396) [extension/main.js:265](../extension/main.js#L265) [extension/googleAiModeProcessor.js:8](../extension/googleAiModeProcessor.js#L8)
2. **Scan the tab.** If a batch is running, `scan` returns its progress. Otherwise, the initial scan can open the sidebar once and wait for the history panel and rows. [extension/googleAiModeProcessor.js:1189](../extension/googleAiModeProcessor.js#L1189) [extension/googleAiModeProcessor.js:1215](../extension/googleAiModeProcessor.js#L1215)
3. **Check the first menu.** If the scan returns rows, the opening popup requests `preview` for the first chat. The script stops before the delete command. A failed preview disables deletion. Export can still work. [extension/main.js:277](../extension/main.js#L277) [docs/adr/0011-menu-preview.md:26](adr/0011-menu-preview.md?plain=1#L26)

The popup can then start one of three operations. [extension/googleAiModeProcessor.js:1162](../extension/googleAiModeProcessor.js#L1162)

| Request | Processing in the tab | Source |
| --- | --- | --- |
| `load` | Track chat IDs. Click **Show more** once between increases in the ID count, or scroll to the bottom. Stop if an earlier ID disappears. | [extension/googleAiModeProcessor.js:955](../extension/googleAiModeProcessor.js#L955) [extension/googleAiModeProcessor.js:970](../extension/googleAiModeProcessor.js#L970) |
| `export` | The processor checks the row ID and title. It opens the chat if necessary and checks visible session IDs. It skips a failed chat if the page remains valid. | [extension/googleAiModeProcessor.js:1015](../extension/googleAiModeProcessor.js#L1015) [extension/googleAiModeProcessor.js:1033](../extension/googleAiModeProcessor.js#L1033) [extension/googleAiModeProcessor.js:1097](../extension/googleAiModeProcessor.js#L1097) |
| `start` | After user confirmation, check the selection and active chat ID. Process each deletion in sequence. Stop the batch on an error. | [extension/main.js:315](../extension/main.js#L315) [extension/googleAiModeProcessor.js:1167](../extension/googleAiModeProcessor.js#L1167) [extension/googleAiModeProcessor.js:1123](../extension/googleAiModeProcessor.js#L1123) |

**Deletion checks**

1. **Find the row.** The processor can scroll again if the row moves out of view. It checks the unique thread ID and pin state again. It requires one menu button in the matching `actions-button-<thread ID>` element. [extension/googleAiModeProcessor.js:708](../extension/googleAiModeProcessor.js#L708) [extension/googleAiModeProcessor.js:746](../extension/googleAiModeProcessor.js#L746) [extension/googleAiModeProcessor.js:377](../extension/googleAiModeProcessor.js#L377)
2. **Identify the menu.** A lost or changed ID reference stops deletion. Without a direct link, the processor checks `aria-labelledby`, the menu location, or the same menu node after a move. Expansion alone requires a new menu and no other expanded chat control. A previously hidden menu fails this check. [extension/googleAiModeProcessor.js:477](../extension/googleAiModeProcessor.js#L477) [extension/googleAiModeProcessor.js:503](../extension/googleAiModeProcessor.js#L503) [extension/googleAiModeProcessor.js:515](../extension/googleAiModeProcessor.js#L515)
3. **Check the command.** The processor requires one `data-id="deleteButton"` marker on the command or its wrapper. It waits for the menu to stop moving and checks the visible command again. Before it sends the command, it can close only the menu that it can still identify. [extension/googleAiModeProcessor.js:538](../extension/googleAiModeProcessor.js#L538) [extension/googleAiModeProcessor.js:566](../extension/googleAiModeProcessor.js#L566) [extension/googleAiModeProcessor.js:597](../extension/googleAiModeProcessor.js#L597)
4. **Check the dialog.** If a dialog opens, the processor rejects a known origin in another row or action container. A move through a shared container preserves that conflict. For a shared dialog, the same menu must return to its original container and disappear. The dialog must leave the panel and have focus. The panel must be hidden or inert. [extension/googleAiModeProcessor.js:283](../extension/googleAiModeProcessor.js#L283) [extension/googleAiModeProcessor.js:314](../extension/googleAiModeProcessor.js#L314) [extension/googleAiModeProcessor.js:360](../extension/googleAiModeProcessor.js#L360)
5. **Confirm once.** The processor checks the dialog and the same single-chat button again before the click. It does not repeat a delete or confirmation click. [extension/googleAiModeProcessor.js:586](../extension/googleAiModeProcessor.js#L586) [extension/googleAiModeProcessor.js:832](../extension/googleAiModeProcessor.js#L832) [extension/googleAiModeProcessor.js:847](../extension/googleAiModeProcessor.js#L847)

## Data and state

| Owner | Data and lifetime | Source |
| --- | --- | --- |
| Popup | A scan returns `id`, `title` and `pinned` for each row. Closing the popup clears an unconfirmed selection. | [extension/googleAiModeProcessor.js:140](../extension/googleAiModeProcessor.js#L140) [PRIVACY.md:16](../PRIVACY.md?plain=1#L16) |
| Google tab | The content script keeps the batch ID, counters, stop flag and errors. A `pagehide` event invalidates a running batch. | [extension/googleAiModeProcessor.js:1171](../extension/googleAiModeProcessor.js#L1171) [extension/googleAiModeProcessor.js:920](../extension/googleAiModeProcessor.js#L920) |
| Browser profile | `localStorage` keeps the full text of favorite filters under `favoriteFilters`. The extension does not synchronize them across devices. | [extension/main.js:338](../extension/main.js#L338) [docs/adr/0008-local-filters.md:26](adr/0008-local-filters.md?plain=1#L26) |
| Local files | One chat produces a Markdown file. For multiple chats, the script puts successful exports in a ZIP file. Sequence numbers distinguish duplicate titles. | [extension/googleAiModeExport.js:190](../extension/googleAiModeExport.js#L190) [docs/adr/0004-local-export.md:18](adr/0004-local-export.md?plain=1#L18) |

**Select all** adds only matching unpinned chats. The review list includes selected chats that the filter hides.
The popup sends only `id` and `pinned` for each deletion target. It sends `activeId` separately.
[extension/main.js:352](../extension/main.js#L352) [extension/main.js:365](../extension/main.js#L365) [extension/main.js:316](../extension/main.js#L316) [tests/googleAiModeHistory.test.mjs:3050](../tests/googleAiModeHistory.test.mjs#L3050)

The popup requests `report` until the batch ends, then requests `scan`.
A `stop` request must match the running batch ID. During export or deletion, the script finishes the current chat first.
If a removed row returns, the processor corrects the count and stops the running deletion batch.
After the batch ends, a report or scan can still correct the count until the next batch starts in that tab.
[extension/main.js:192](../extension/main.js#L192) [extension/googleAiModeProcessor.js:1183](../extension/googleAiModeProcessor.js#L1183) [tests/googleAiModeHistory.test.mjs:1436](../tests/googleAiModeHistory.test.mjs#L1436) [extension/googleAiModeProcessor.js:1127](../extension/googleAiModeProcessor.js#L1127) [extension/googleAiModeProcessor.js:904](../extension/googleAiModeProcessor.js#L904)

## Key design decisions

- **Run batches in the tab.** Users can reopen the popup and monitor progress without starting the operation again. [docs/adr/0002-tab-queue.md:18](adr/0002-tab-queue.md?plain=1#L18)
- **Observe DOM changes and use a timer.** The observer detects changes to nodes and attributes. The timer also covers CSS transitions. [extension/googleAiModeProcessor.js:213](../extension/googleAiModeProcessor.js#L213) [docs/adr/0003-dom-waits.md:18](adr/0003-dom-waits.md?plain=1#L18)
- **Identify deletion targets by ID.** Titles can repeat or change. The processor checks `data-thread-id` and pin state. It checks the visible delete command independently of the title and `aria-label`. [docs/adr/0009-delete-by-id.md:18](adr/0009-delete-by-id.md?plain=1#L18) [extension/googleAiModeProcessor.js:191](../extension/googleAiModeProcessor.js#L191)
- **Delete the open chat last.** A page reload during its removal cannot interrupt earlier deletions. [docs/adr/0007-active-chat-last.md:18](adr/0007-active-chat-last.md?plain=1#L18)
- **Verify the remaining history.** A row can disappear when Google unloads part of the list. The processor checks the remaining IDs and pin states before counting a removal. It rejects replacement rows if the open chat was the only row. [docs/adr/0014-verify-removal.md:14](adr/0014-verify-removal.md?plain=1#L14) [extension/googleAiModeProcessor.js:1130](../extension/googleAiModeProcessor.js#L1130)
- **Compare messages during export.** Google can change the session ID before it replaces an answer. `previousChat()` records the messages before navigation. The processor checks for old answers. It waits for the Markdown to stay unchanged for 1.4 seconds. [extension/googleAiModeExport.js:147](../extension/googleAiModeExport.js#L147) [extension/googleAiModeProcessor.js:1082](../extension/googleAiModeProcessor.js#L1082) [extension/googleAiModeConfig.js:85](../extension/googleAiModeConfig.js#L85) [tests/googleAiModeHistory.test.mjs:782](../tests/googleAiModeHistory.test.mjs#L782)
- **Limit diagnostics.** Console warnings use fixed messages and command flags. The packages exclude the event recorder. [docs/adr/0017-diagnostic-data.md:18](adr/0017-diagnostic-data.md?plain=1#L18) [tests/build.test.mjs:19](../tests/build.test.mjs#L19)

## External dependencies and integrations

The project targets Firefox 140 or later, Chrome 148 or later and Safari on Mac and iPad.
[firefox/manifest.json:5](../firefox/manifest.json#L5) [chrome/manifest.json:2](../chrome/manifest.json#L2) [README.md:38](../README.md?plain=1#L38)

**Build and test**

Use Node.js 22.x from 22.13.0, or Node.js 24 or later. Use npm 8 or later.
Run these commands in the repository root. [package.json:23](../package.json#L23) [.github/workflows/release.yml:55](../.github/workflows/release.yml#L55)

```sh
npm ci
npm run build
npm run lint
npm test
```

`build.mjs` merges each browser manifest with the common manifest. It merges `action` separately to keep the popup settings.
JSZip creates and checks each archive. [build.mjs:42](../build.mjs#L42) [docs/adr/0005-browser-packages.md:18](adr/0005-browser-packages.md?plain=1#L18) [build.mjs:29](../build.mjs#L29)

Run `npm run build` after source changes. For a local installation, select `dist/firefox/manifest.json` in Firefox or load `dist/chrome/` in Chrome.
The build also creates `dist/safari/`. Use `npm start` to build and start Firefox.
[build.mjs:39](../build.mjs#L39) [build.mjs:45](../build.mjs#L45) [package.json:18](../package.json#L18)

`web-ext` checks the Firefox package. Node.js runs the tests. LinkeDOM simulates the Google page.
[package.json:19](../package.json#L19) [tests/googleAiModeHistory.test.mjs:10](../tests/googleAiModeHistory.test.mjs#L10)

For manual tests, use disposable chats only.

- In each browser, check history loading, search, selection, and cancellation.
- Export one chat. Check the Markdown file. Then export two chats with the same title. Close and reopen the popup during export. Check both files in the ZIP archive.
- On iPad, test touch input in both orientations. Check the downloads in Files.

**Release and Safari distribution**

GitHub Actions uses the common manifest version to publish the three browser packages. A manual run replaces assets on an existing release.
The source ZIP stays in `dist/`. [docs/adr/0006-release-version.md:14](adr/0006-release-version.md?plain=1#L14) [.github/workflows/release.yml:67](../.github/workflows/release.yml#L67) [build.mjs:60](../build.mjs#L60)

For Safari, use the [Safari Web Extension Packager](https://developer.apple.com/documentation/safariservices/packaging-and-distributing-safari-web-extensions-with-app-store-connect).
You need an Apple Developer Program membership and access to the app in App Store Connect.

1. Select macOS and iOS for the app. The iOS build includes iPadOS.
2. Upload `dist/google-ai-mode-helper-safari-<version>.zip`. [build.mjs:32](../build.mjs#L32)
3. Check the build reports and device requirements. Add both builds to TestFlight.

**Google page selectors**

If Google changes the page, inspect the affected browser tab. In its developer console, look for warnings with the prefix `[Google AI Mode Helper]`.
These warnings omit chat titles, IDs, messages, and URLs.
[extension/googleAiModeProcessor.js:31](../extension/googleAiModeProcessor.js#L31) [extension/googleAiModeProcessor.js:251](../extension/googleAiModeProcessor.js#L251)

Reproduce the change in the test page. Update the selectors in `googleAiModeConfig.js` and the command labels in `googleAiModeCommands.js` as necessary.
Use stable attributes and roles. Avoid generated CSS classes and fixed nesting levels.
[tests/googleAiModeHistory.test.mjs:26](../tests/googleAiModeHistory.test.mjs#L26) [extension/googleAiModeConfig.js:32](../extension/googleAiModeConfig.js#L32) [extension/googleAiModeCommands.js:6](../extension/googleAiModeCommands.js#L6)

| Configuration fields | What to check | Source |
| --- | --- | --- |
| `origins`, `paths`, `startPaths`, `mode` | Start pages can show history. Chat links require a search path. | [extension/googleAiModeProcessor.js:1059](../extension/googleAiModeProcessor.js#L1059) |
| `panel`, `panelId`, `expand`, `sidebar`, `openSidebar`, `openRail` | The sidebar button can appear before the panel. | [extension/googleAiModeProcessor.js:620](../extension/googleAiModeProcessor.js#L620) |
| `thread`, `row`, `attributes.id`, `title`, `fullTitleAttributes` | Each chat needs a unique ID. A list item is optional. Deletion does not require a title. | [extension/googleAiModeProcessor.js:59](../extension/googleAiModeProcessor.js#L59) [extension/googleAiModeProcessor.js:107](../extension/googleAiModeProcessor.js#L107) |
| `activeThread`, `session`, `conversation`, `pending` | Check the active chat, message area, and loading indicators. | [extension/googleAiModeConfig.js:44](../extension/googleAiModeConfig.js#L44) |
| `turn`, `prompt`, `answer`, `sources` | Check each question, answer, and source link. | [extension/googleAiModeConfig.js:47](../extension/googleAiModeConfig.js#L47) |
| `pin`, `pinExclude` | Exclude icons inside buttons from the pin check. | [extension/googleAiModeProcessor.js:111](../extension/googleAiModeProcessor.js#L111) |
| `trigger`, `actionPrefix`, `control` | Find one button for the exact action container ID. | [extension/googleAiModeProcessor.js:377](../extension/googleAiModeProcessor.js#L377) |
| `menu`, `menuItem`, `attributes.controls`, `linked` | Check that `aria-controls` or `aria-owns` identifies one menu. | [extension/googleAiModeProcessor.js:496](../extension/googleAiModeProcessor.js#L496) |
| `popupMenu`, `popupItem`, `deleteMarker` | Without a link, require one newly visible `role="menu"` and one marked `role="menuitem"`. Check ownership separately. | [extension/googleAiModeProcessor.js:488](../extension/googleAiModeProcessor.js#L488) [extension/googleAiModeProcessor.js:542](../extension/googleAiModeProcessor.js#L542) |
| `decorative`, `icon`, `iconWords` | Exclude icon text from the command label. | [extension/googleAiModeProcessor.js:173](../extension/googleAiModeProcessor.js#L173) |
| `dialog`, `confirm` | Find the confirmation dialog and its button. | [extension/googleAiModeProcessor.js:821](../extension/googleAiModeProcessor.js#L821) |
| `deleteLabels`, `blockedLabels` | Match visible commands for one chat. Reject bulk commands. | [extension/googleAiModeCommands.js:7](../extension/googleAiModeCommands.js#L7) [extension/googleAiModeCommands.js:33](../extension/googleAiModeCommands.js#L33) |
| `attributes.label`, `more`, `moreLabels` | For history loading, check both visible text and the accessible label when present. | [extension/googleAiModeProcessor.js:199](../extension/googleAiModeProcessor.js#L199) [extension/googleAiModeCommands.js:48](../extension/googleAiModeCommands.js#L48) |
| `hidden`, `disabled` | Check whether controls are visible and available. | [extension/googleAiModeConfig.js:79](../extension/googleAiModeConfig.js#L79) |
| `ms`, `loading` | Check polling intervals, quiet periods, and timeouts in milliseconds. | [extension/googleAiModeConfig.js:83](../extension/googleAiModeConfig.js#L83) |

## Known constraints

- **Page access.** The extension checks `/`, `/webhp`, `/search` and `/search/` on configured Google domains. If present, `udm` must occur once and equal `50`. The scan also requires a visible history panel. [extension/googleAiModeConfig.js:26](../extension/googleAiModeConfig.js#L26) [extension/googleAiModeConfig.js:96](../extension/googleAiModeConfig.js#L96) [extension/googleAiModeProcessor.js:51](../extension/googleAiModeProcessor.js#L51)
- **Loading.** If scrolling stalls at the bottom, the processor scrolls up and back down once per page. New IDs, a loading indicator, or a load button reset the eight-second wait. Only new IDs reset the 30-second timeout. [extension/googleAiModeProcessor.js:987](../extension/googleAiModeProcessor.js#L987) [extension/googleAiModeConfig.js:87](../extension/googleAiModeConfig.js#L87) [docs/adr/0016-load-history.md:14](adr/0016-load-history.md?plain=1#L14)
- **Interruption.** Trusted input on the Google page stops further automatic deletion clicks. A command that the script already sent can finish. [extension/googleAiModeProcessor.js:661](../extension/googleAiModeProcessor.js#L661) [docs/adr/0013-page-input.md:26](adr/0013-page-input.md?plain=1#L26)
- **Removal.** The removal check must pass for 1.6 seconds, or 3.2 seconds for the final removal. The extension cannot verify the server state. [extension/googleAiModeConfig.js:85](../extension/googleAiModeConfig.js#L85) [extension/googleAiModeProcessor.js:858](../extension/googleAiModeProcessor.js#L858) [docs/adr/0014-verify-removal.md:26](adr/0014-verify-removal.md?plain=1#L26)
- **Menu and dialog ownership.** In simulations, the script accepted a menu whose `jsowner` identified another chat. It also missed a conflicting session ID on a parent element outside the panel. [docs/adr/0010-menu-ownership.md:26](adr/0010-menu-ownership.md?plain=1#L26) [docs/adr/0012-confirmation-dialog.md:26](adr/0012-confirmation-dialog.md?plain=1#L26)
- **Export.** Identical questions and answers can cause the script to skip a chat. In simulations without a session ID, the export included another chat. Hidden source links could also enter the file. [docs/adr/0015-export-identity.md:26](adr/0015-export-identity.md?plain=1#L26)
