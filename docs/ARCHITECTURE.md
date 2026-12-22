# ARCH:  Google AI Mode Helper

**Status:** Draft

**Date:** 2026-12-22

**Record Type:** Agent-Session

**Evidence:** Mixed

## Overview

Google AI Mode Helper lets Firefox users review and delete selected chats from Google AI Mode history.
The popup collects the selection. A content script in the Google tab runs the confirmed queue.
[extension/main.js:234](../extension/main.js#L234) · [extension/googleAiModeProcessor.js:409](../extension/googleAiModeProcessor.js#L409)

For installation and use, see [README.md:18](../README.md?plain=1#L18) and [README.md:27](../README.md?plain=1#L27).

## System context

Firefox opens the popup from the toolbar or keyboard shortcut. [extension/manifest.json:15](../extension/manifest.json#L15)
The extension uses the `activeTab` and `scripting` permissions to run code in the active tab.
[extension/manifest.json:13](../extension/manifest.json#L13) · [extension/main.js:207](../extension/main.js#L207)

```plantuml
@startuml
left to right direction
actor User
rectangle "Firefox" {
  rectangle "Google AI Mode Helper" as Helper
  rectangle "Google AI Mode page" as Page
}
User --> Helper : Review and confirm
Helper --> Page : Read history and click controls
Page --> User : Display history
@enduml
```

Google controls the page and its history panel. The extension checks the result in the document object model (DOM).
It has no direct connection to a Google history API.
[extension/googleAiModeProcessor.js:197](../extension/googleAiModeProcessor.js#L197) · [extension/googleAiModeProcessor.js:281](../extension/googleAiModeProcessor.js#L281)

## Repository structure

| Path | Contents | Source |
| --- | --- | --- |
| `extension/` | Firefox manifest, popup, scripts, configuration, icon, and license | [build.mjs:21](../build.mjs#L21) |
| `tests/` | Simulated Google page and Firefox APIs | [tests/googleAiModeHistory.test.mjs:24](../tests/googleAiModeHistory.test.mjs#L24) |
| `package.json`, `build.mjs` | Firefox launch, validation, tests, and packaging | [package.json:17](../package.json#L17) |
| `dist/` | Firefox and source ZIP files from the build | [build.mjs:15](../build.mjs#L15) · [build.mjs:30](../build.mjs#L30) |

## System components

The popup and the content script run in separate contexts. Each loads its own copy of the page configuration.
[extension/main.html:7](../extension/main.html#L7) · [extension/main.js:211](../extension/main.js#L211)

```plantuml
@startuml
component "googleAiModeConfig.js" as Config
package "Extension popup" {
  component "main.html and main.css" as View
  component "main.js" as Popup
}
package "Active tab" {
  component "googleAiModeCommands.js" as Labels
  component "googleAiModeProcessor.js" as Driver
  component "Google page DOM" as DOM
}
View -- Popup
Popup ..> Config : URL and timing
Driver ..> Config : Selectors and limits
Labels --> Driver : Command labels
Popup --> Driver : Requests
Driver --> Popup : Rows and progress
Driver --> DOM : Read, observe, click
@enduml
```

`main.js` filters rows and builds the review list from all selected IDs, including those outside the filter.
[extension/main.js:75](../extension/main.js#L75) · [extension/main.js:288](../extension/main.js#L288)

In the tab, the command script adds labels and title patterns to `AIM_CONFIG`.
`googleAiModeProcessor.js` uses them to check the visible command and its accessible name.
[extension/googleAiModeCommands.js:6](../extension/googleAiModeCommands.js#L6) · [extension/googleAiModeProcessor.js:90](../extension/googleAiModeProcessor.js#L90)

## Startup and execution

1. Firefox opens `main.html`. The popup calls `refresh()` and checks the active tab URL. [extension/manifest.json:23](../extension/manifest.json#L23) · [extension/main.js:202](../extension/main.js#L202)
2. The popup injects the configuration, command labels, and content script in that order. A guard prevents duplicate listeners. [extension/main.js:210](../extension/main.js#L210) · [extension/googleAiModeProcessor.js:8](../extension/googleAiModeProcessor.js#L8)
3. The popup sends `scan` to the top frame. If a batch is running, the popup monitors it without starting another batch. [extension/main.js:119](../extension/main.js#L119) · [extension/googleAiModeProcessor.js:429](../extension/googleAiModeProcessor.js#L429)
4. A `load` request loads more history. A `preview` request checks one menu and stops before the delete command. [extension/googleAiModeProcessor.js:350](../extension/googleAiModeProcessor.js#L350) · [extension/googleAiModeProcessor.js:230](../extension/googleAiModeProcessor.js#L230)
5. After confirmation, the popup sends `start` with the reviewed chats. The tab validates the selection and processes one chat at a time. [extension/main.js:303](../extension/main.js#L303) · [extension/googleAiModeProcessor.js:397](../extension/googleAiModeProcessor.js#L397) · [extension/googleAiModeProcessor.js:372](../extension/googleAiModeProcessor.js#L372)
6. If Google opens a confirmation dialog, the script checks the button again before it clicks. It then checks for removal. [extension/googleAiModeProcessor.js:288](../extension/googleAiModeProcessor.js#L288)

## Data and state

- The popup keeps the rows, selected IDs, and review list in memory. Closing it clears an unconfirmed selection. [extension/main.js:9](../extension/main.js#L9) · [README.md:38](../README.md?plain=1#L38)
- Each row sent to the popup contains `id`, `title`, and `pinned`. DOM nodes stay in the tab. [extension/googleAiModeProcessor.js:71](../extension/googleAiModeProcessor.js#L71)
- The tab owns the batch ID, counters, stop flag, error, and last report. A `stop` request must match the current batch ID. The loop checks the flag between chats. [extension/googleAiModeProcessor.js:414](../extension/googleAiModeProcessor.js#L414) · [extension/googleAiModeProcessor.js:425](../extension/googleAiModeProcessor.js#L425) · [extension/googleAiModeProcessor.js:373](../extension/googleAiModeProcessor.js#L373)
- The tab sends step updates. The popup also polls with `report` and requests a new scan when the batch ends. [extension/googleAiModeProcessor.js:333](../extension/googleAiModeProcessor.js#L333) · [extension/main.js:166](../extension/main.js#L166)

## Key design decisions

- **Keep execution in the tab.** A confirmed batch continues when the popup closes. Reopening the popup restores progress. [tests/googleAiModeHistory.test.mjs:821](../tests/googleAiModeHistory.test.mjs#L821) · [tests/googleAiModeHistory.test.mjs:873](../tests/googleAiModeHistory.test.mjs#L873)
- **Check identity before each action.** The script checks the original row, ID, title, and pin status. It rejects ambiguous controls and blocked commands. [extension/googleAiModeProcessor.js:268](../extension/googleAiModeProcessor.js#L268) · [extension/googleAiModeProcessor.js:217](../extension/googleAiModeProcessor.js#L217) · [extension/googleAiModeProcessor.js:107](../extension/googleAiModeProcessor.js#L107)
- **Exclude existing menus.** The script records visible menus before it clicks the chat button. It checks the linked menu, a new menu, or new items outside a menu. [extension/googleAiModeProcessor.js:192](../extension/googleAiModeProcessor.js#L192) · [extension/googleAiModeProcessor.js:206](../extension/googleAiModeProcessor.js#L206)
- **Observe changes and keep a timer.** A `MutationObserver` wakes the check on DOM changes. The timer covers CSS transitions. [extension/googleAiModeProcessor.js:122](../extension/googleAiModeProcessor.js#L122)
- **Limit diagnostic data.** Reports use step names and match flags. They omit chat titles, IDs, and URLs. [extension/googleAiModeProcessor.js:160](../extension/googleAiModeProcessor.js#L160) · [tests/googleAiModeHistory.test.mjs:938](../tests/googleAiModeHistory.test.mjs#L938)

## External dependencies and integrations

Firefox 140 or later runs the Manifest V3 extension directly from the source files.
[extension/manifest.json:2](../extension/manifest.json#L2) · [extension/manifest.json:9](../extension/manifest.json#L9) · [README.md:20](../README.md?plain=1#L20)

Use Node.js 22.13 or later in the 22.x series, or Node.js 24 or later. Use npm 8 or later.
Run `npm ci` to install the versions in `package-lock.json`. [package.json:23](../package.json#L23) · [package-lock.json:7](../package-lock.json#L7)

`npm start` runs the extension in Firefox. `npm run lint` checks the extension with Mozilla's `web-ext`.
`npm test` uses LinkeDOM to simulate the page.
`npm run build` uses JSZip to create both archives and check their CRCs.
[package.json:18](../package.json#L18) · [tests/googleAiModeHistory.test.mjs:25](../tests/googleAiModeHistory.test.mjs#L25) · [build.mjs:32](../build.mjs#L32)

## Known constraints

- Changes to Google's page structure or command labels can stop menu detection. The selectors and command labels are in separate files. [extension/googleAiModeConfig.js:29](../extension/googleAiModeConfig.js#L29) · [extension/googleAiModeCommands.js:44](../extension/googleAiModeCommands.js#L44)
- The URL must match a configured Google origin and search path. If present, `udm` must occur once and equal `50`. The scan requires a visible history panel. [extension/googleAiModeConfig.js:26](../extension/googleAiModeConfig.js#L26) · [extension/googleAiModeConfig.js:66](../extension/googleAiModeConfig.js#L66) · [extension/googleAiModeProcessor.js:37](../extension/googleAiModeProcessor.js#L37)
- Loading stops after 80 steps or three consecutive steps without new chats. If a previous ID disappears during loading, the batch stops. [extension/googleAiModeConfig.js:57](../extension/googleAiModeConfig.js#L57) · [extension/googleAiModeProcessor.js:355](../extension/googleAiModeProcessor.js#L355)
- A hidden tab can delay progress. A `pagehide` event invalidates the batch. [extension/googleAiModeProcessor.js:138](../extension/googleAiModeProcessor.js#L138) · [extension/googleAiModeProcessor.js:346](../extension/googleAiModeProcessor.js#L346)
- The counter records removal from the panel. The script checks for a returning row for 1.6 seconds. It cannot verify deletion on the server. [extension/googleAiModeProcessor.js:309](../extension/googleAiModeProcessor.js#L309) · [extension/googleAiModeConfig.js:55](../extension/googleAiModeConfig.js#L55)
