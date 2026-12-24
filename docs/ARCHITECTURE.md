# ARCH:  Google AI Mode Helper

**Status:** Draft

**Date:** 2026-12-22

**Record Type:** Agent-Session

**Evidence:** Mixed

## Overview

Google AI Mode Helper lets users select, export, and delete chats in Firefox, Chrome, and Safari.
The popup collects the selection. A content script in the Google tab runs the queue.
[extension/main.js:241](../extension/main.js#L241) · [extension/googleAiModeProcessor.js:511](../extension/googleAiModeProcessor.js#L511)

See [installation](../README.md#how-to-install) and [use](../README.md#how-to-use).

## System context

The browser opens the popup from the toolbar or the Extensions menu. Firefox also has a [keyboard shortcut](../firefox/manifest.json).
The extension uses the `activeTab` and `scripting` permissions to run code in the active tab.
[extension/manifest.json:6](../extension/manifest.json#L6) · [extension/main.js:219](../extension/main.js#L219)

```plantuml
@startuml
left to right direction
actor User
rectangle "Browser" {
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
| `extension/` | Common manifest, popup, scripts, configuration, SVG icon, and licenses | [Common fields](../extension/manifest.json) |
| `firefox/` | Gecko settings, toolbar button, and keyboard shortcut | [Firefox fields](../firefox/manifest.json) |
| `chrome/` | Minimum Chrome version and PNG icons | [Chrome fields](../chrome/manifest.json) |
| `safari/` | PNG icons for the extension and the toolbar on Mac and iPad | [Safari fields](../safari/manifest.json) |
| `tests/` | Simulated Google page, messages, and package checks | [Page tests](../tests/googleAiModeHistory.test.mjs) · [Build tests](../tests/build.test.mjs) |
| `dist/` | One folder and one ZIP file per browser, plus the source ZIP file | [Build script](../build.mjs) |

The build merges the common manifest with the fields for one browser at a time.
It merges the `action` fields separately to keep the popup path and title.
The common manifest sets the release version. A browser loads the assembled folder or package.

## System components

The popup and the content script run in separate contexts. Each loads its own copy of the page configuration.
[extension/main.html:8](../extension/main.html#L8) · [extension/main.js:211](../extension/main.js#L211)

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

1. The browser opens `main.html`. The popup calls `refresh()` and checks the active tab URL. [Common manifest](../extension/manifest.json) · [extension/main.js:212](../extension/main.js#L212)
2. The popup injects the configuration, command labels, and content script in that order. A guard prevents duplicate listeners. [extension/main.js:222](../extension/main.js#L222) · [extension/googleAiModeProcessor.js:8](../extension/googleAiModeProcessor.js#L8)
3. The popup sends `scan` to the top frame. If a batch is running, the popup monitors it. Otherwise, the script looks for the history panel. If the panel does not exist yet, only the initial scan can use a known sidebar button that has no `aria-controls` attribute. After one click, the script waits up to six seconds for the panel. Then it waits for the rows without opening a chat. [Startup](../extension/main.js#L215) · [History panel](../extension/googleAiModeProcessor.js#L291)
4. A `load` request loads more history. A `preview` request checks one menu and stops before the delete command. [extension/googleAiModeProcessor.js:350](../extension/googleAiModeProcessor.js#L350) · [extension/googleAiModeProcessor.js:230](../extension/googleAiModeProcessor.js#L230)
5. For export, the popup loads the export script. For multiple chats, it also loads JSZip. The tab can reopen the history panel between chats. It checks the active chat ID before it saves the text. [Export queue](../extension/googleAiModeProcessor.js#L397) · [Download](../extension/googleAiModeExport.js#L160)
6. If the selection includes the open chat, the popup puts it last for review. After confirmation, the tab checks the selection and the open chat ID. It deletes the open chat last so that a page reload cannot interrupt the other deletions. [Review](../extension/main.js#L298) · [Start](../extension/googleAiModeProcessor.js#L590)
7. If Google opens a confirmation dialog, the script checks the button again before it clicks. After it deletes the open chat, the script can accept a change to `mtid` or a new history panel in the same document. It checks the IDs, titles, and pin states of the remaining chats. [Removal](../extension/googleAiModeProcessor.js#L345) · [Queue](../extension/googleAiModeProcessor.js#L539)

## Data and state

- The popup keeps the rows, selected IDs, and review list in memory. Closing it clears an unconfirmed selection. [extension/main.js:9](../extension/main.js#L9) · [Selection](../README.md#delete-selected-chats)
- Each row sent to the popup contains `id`, `title`, and `pinned`. DOM nodes stay in the tab. [extension/googleAiModeProcessor.js:71](../extension/googleAiModeProcessor.js#L71)
- The tab owns the batch ID, counters, stop flag, error, and last report. A `stop` request must match the current batch ID. The loop checks the flag between chats. [extension/googleAiModeProcessor.js:558](../extension/googleAiModeProcessor.js#L558) · [extension/googleAiModeProcessor.js:575](../extension/googleAiModeProcessor.js#L575) · [extension/googleAiModeProcessor.js:518](../extension/googleAiModeProcessor.js#L518)
- The popup checks progress with `report` and requests a new scan when the batch ends. [extension/googleAiModeProcessor.js:574](../extension/googleAiModeProcessor.js#L574) · [extension/main.js:152](../extension/main.js#L152)

## Key design decisions

- **Keep execution in the tab.** A confirmed batch continues when the popup closes. Reopening the popup restores progress. [tests/googleAiModeHistory.test.mjs:383](../tests/googleAiModeHistory.test.mjs#L383) · [tests/googleAiModeHistory.test.mjs:1400](../tests/googleAiModeHistory.test.mjs#L1400)
- **Check identity before each action.** The script checks the original row, ID, title, and pin status. It rejects ambiguous controls and blocked commands. [extension/googleAiModeProcessor.js:268](../extension/googleAiModeProcessor.js#L268) · [extension/googleAiModeProcessor.js:217](../extension/googleAiModeProcessor.js#L217) · [extension/googleAiModeProcessor.js:107](../extension/googleAiModeProcessor.js#L107)
- **Exclude existing menus.** The script records visible menus before it clicks the chat button. It checks the linked menu, a new menu, or new items outside a menu. [extension/googleAiModeProcessor.js:192](../extension/googleAiModeProcessor.js#L192) · [extension/googleAiModeProcessor.js:206](../extension/googleAiModeProcessor.js#L206)
- **Observe changes and keep a timer.** A `MutationObserver` wakes the check on DOM changes. The timer covers CSS transitions. [extension/googleAiModeProcessor.js:122](../extension/googleAiModeProcessor.js#L122)
- **Limit diagnostic data.** Reports use step names and match flags. They omit chat titles, IDs, and URLs. [extension/googleAiModeProcessor.js:160](../extension/googleAiModeProcessor.js#L160) · [tests/googleAiModeHistory.test.mjs:1318](../tests/googleAiModeHistory.test.mjs#L1318)

## External dependencies and integrations

The targets are Firefox 140 or later, Chrome 148 or later, and current stable Safari on macOS and iPadOS.
All targets use Manifest V3 and the `browser` API. [Chrome 148](https://developer.chrome.com/docs/extensions/develop/concepts/browser-namespace) supports Promise responses from `runtime.onMessage`.

Use Node.js 22.13 or later in the 22.x series, or Node.js 24 or later. Use npm 8 or later.
Run `npm ci` to install the versions in `package-lock.json`. [package.json:23](../package.json#L23) · [package-lock.json:7](../package-lock.json#L7)

`npm run build` uses JSZip to create the archives and check their CRCs.
`npm start` builds the packages and runs Firefox. `npm run lint` checks `dist/firefox/` with Mozilla's `web-ext`.
`npm test` checks the packages and uses LinkeDOM to simulate the page. It tests messages with structured cloning and JSON.

The [release workflow](../.github/workflows/release.yml) uploads the Firefox, Chrome, and Safari ZIP files to GitHub Releases.
Upload the Safari ZIP file to [App Store Connect](https://developer.apple.com/documentation/safariservices/packaging-and-distributing-safari-web-extensions-with-app-store-connect) manually.
TestFlight supplies the apps for Mac and iPad.

## Known constraints

- Changes to Google's page structure or command labels can stop menu detection. The selectors and command labels are in separate files. [extension/googleAiModeConfig.js:29](../extension/googleAiModeConfig.js#L29) · [extension/googleAiModeCommands.js:44](../extension/googleAiModeCommands.js#L44)
- The extension can check `/`, `/webhp`, `/search`, and `/search/` on the configured Google domains. If present, `udm` must occur once and equal `50`. A generic sidebar button alone cannot identify AI Mode. The scan requires a visible history panel. [Page configuration](../extension/googleAiModeConfig.js#L26) · [Panel check](../extension/googleAiModeProcessor.js#L32)
- Loading stops after 80 steps or three consecutive steps without new chats. If a previous ID disappears during loading, the batch stops. [extension/googleAiModeConfig.js:57](../extension/googleAiModeConfig.js#L57) · [extension/googleAiModeProcessor.js:379](../extension/googleAiModeProcessor.js#L379)
- A hidden tab can delay progress. A `pagehide` event invalidates the batch. [extension/googleAiModeProcessor.js:138](../extension/googleAiModeProcessor.js#L138) · [extension/googleAiModeProcessor.js:375](../extension/googleAiModeProcessor.js#L375)
- The counter records removal from the panel. The script checks for a returning row for 1.6 seconds. It cannot verify deletion on the server. [extension/googleAiModeProcessor.js:309](../extension/googleAiModeProcessor.js#L309) · [extension/googleAiModeConfig.js:55](../extension/googleAiModeConfig.js#L55)
