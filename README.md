# google-ai-mode-helper

Save Google AI Mode chats as Markdown files or delete selected chats in Firefox, Chrome, or Safari.

## What Is This?

Google AI Mode Helper works with the history panel in Google AI Mode.
It reads the active tab when you open the extension.

## Features

- Load more chats and filter them by title.
- Select individual chats, a range, or all unpinned chats that match the filter.
- Save one chat as a Markdown file or several chats in a ZIP file.
- Delete selected chats after confirmation.

## How to install

### Firefox 140 or later on a computer

1. Download the Firefox ZIP file from [GitHub Releases](https://github.com/Krusty84/google-ai-mode-helper/releases) or build the extension.
2. Open `about:debugging#/runtime/this-firefox`. Select **Load Temporary Add-on**.
3. Select the ZIP file or `dist/firefox/manifest.json`. Repeat this step after a browser restart.

### Chrome 148 or later on a computer

1. Download the Chrome ZIP file from [GitHub Releases](https://github.com/Krusty84/google-ai-mode-helper/releases) and extract it. For a local build, use `dist/chrome/`.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Select **Load unpacked**. Select the folder that contains `manifest.json`.
4. Keep this folder. To update the extension, replace its files and select **Reload** in Chrome.

### Current stable Safari on Mac and iPad

1. Accept the TestFlight invitation on each device. Install the app for that device.
2. On Mac, open **Safari > Settings > Extensions**. On iPad, open **Settings > Apps > Safari > Extensions**.
3. Enable **Google AI Mode Helper**. Allow access to the Google AI Mode tab when Safari asks.

The Safari ZIP file is for App Store Connect. Install the app from TestFlight on the iPad.
Each TestFlight build is available for up to 90 days.

## How to build and test

Use Node.js 22.13 or later in the 22.x series, or Node.js 24 or later. Use npm 8 or later.

```sh
npm ci
npm run build
npm run lint
npm test
```

The build creates `dist/firefox/`, `dist/chrome/`, and `dist/safari/`. It also creates a ZIP file for each browser and a source ZIP file.
Use `npm start` to build and start Firefox. After a change to the source files, run `npm run build` again.

To prepare the Safari builds, use the [Safari Web Extension Packager](https://developer.apple.com/documentation/safariservices/packaging-and-distributing-safari-web-extensions-with-app-store-connect).
You need an Apple Developer Program membership and access to the app in App Store Connect.
Select macOS and iOS for the app. The iOS build includes iPadOS.
Upload `dist/google-ai-mode-helper-safari-<version>.zip`. Check the build reports and device requirements. Add both builds to TestFlight.

On each browser, check the history list, search, selection, and cancellation. Use disposable chats for deletion tests.
Save one chat, then save two chats with the same title. Close and reopen the popup during export.
Open the Markdown file and check both files in the ZIP archive. On iPad, test touch input in both orientations and check the downloads in Files.

## How to use

1. Open [Google AI Mode](https://www.google.com/search?udm=50). You can start without a question or an open chat.
2. Open **Google AI Mode Helper** from the browser toolbar or the Extensions menu. The extension can open the sidebar automatically, even on the Google home page.
3. Wait for the history list. If the extension cannot find the button, open the panel and reopen the extension. To load more chats, click **Load all**.
4. Use **Search by title** to filter the list. For duplicate titles, check the chat contents in Google and compare the row order.
5. Select a chat. To select a range with a keyboard, hold **Shift** and click the last chat in the range. On iPad, tap each chat that you want.
6. Check the number of selected chats. The selection includes chats hidden by the filter.

### Save a title filter

1. Type a word or phrase in **Search by title**. Click **☆** to save it as a tag below the field.
2. Click a tag to replace the current filter. For a phrase, the tag shows the first word and an ellipsis. Move the pointer over the tag to see the full phrase.
3. To remove a favorite, click its tag and then click **★**. The filter stays in the field.

### Save selected chats

1. Click **Export MD**. The extension opens each selected chat in the current Google AI Mode tab.
2. Keep the tab open. Do not change chats or reload the page during the export. You can close the extension window and open it again to check progress.
3. Check the download and the result in the extension window. **Stop** ends the export after the current chat.

For one selected chat, the browser downloads a `.md` file. For multiple selections, it downloads a ZIP file with one Markdown file per successful chat.
If the extension cannot identify the questions and answers, it skips that chat, shows an error, and continues the export.

### Delete selected chats

1. Click **Delete**. Check the full list, including chats hidden by the filter.
   If you select the open chat, the extension puts it last in the list and deletes it last.
2. Click **Delete permanently** only if you want to delete every listed chat. **You cannot undo deletion.**

Each time you open the popup, the extension checks the page and the history panel.
It opens the first chat menu. If the button has no `aria-controls`, its ID or its container ID must match `actions-button-<thread ID>`.
In this case, only one new menu can appear. The command's `aria-label` must include the full title of the selected chat.
It checks the command marker and the text for deletion of one chat. It closes the menu without selecting a command.
If the check fails, the extension shows a warning and disables deletion. You can still export chats if the history panel and messages are available.
If the extension cannot identify a page element, it asks you to check for updates. For details, open the developer console for the Google tab.
Look for warnings that start with `[Google AI Mode Helper]`. These warnings omit chat titles, IDs, messages, and URLs.
If a chat menu stays open, tap outside the menu or press **Esc** on the Google tab. Open the history panel and reopen the popup.
After you confirm deletion, the extension checks the command again for each selected chat.
If the command fails this check, the queue stops. The extension closes the menu only if it can still verify the menu and its owner.
For a rejected label, `title present` means the label contains the title but fails the full command check.
`title absent` means the label does not contain the full title after Unicode and whitespace normalization.

**Select all** selects only unpinned chats that match the filter. Select pinned chats individually.
Clear the **Select all** checkbox to remove all selections, including pinned and hidden chats. The filter stays in the field.
A filter change keeps your selection. **Refresh list** updates the list without opening a chat menu.
Refreshing the list or closing the popup clears an unconfirmed selection.

Loading stops after three attempts without new chats or 80 steps. Slow loading can limit the list.
If Google replaces rows while you load more chats, check the list again.

### Record a deletion problem

1. Open the extension and turn on **Debug log** before selecting chats. Use disposable chats for tests.
2. Follow the normal steps. A deletion is permanent even when logging is on.
3. If the operation fails or stalls, keep the same Google tab open. Click **Save JSON** in the extension.
   You can reopen the popup. Do not refresh the Google page before saving.
4. Review the file before sharing it. **Clear** erases the in-memory log and turns off recording.

The log keeps the last 256 events. It freezes on the first failure (**Captured**).
To record another attempt, clear the log and enable recording again. Uncheck **Debug log** to pause without clearing.
A captured log contains relative timings, queue position, control checks and changes to the page structure.
A click returning does not prove that Google accepted a command. The log records the confirmation and removal checks separately.

### Google interface languages

- Arabic, Bengali, Chinese (Simplified and Traditional), Czech, Danish, Dutch, English, Filipino, Finnish, French, German.
- Greek, Gujarati, Hebrew, Hindi, Hungarian, Indonesian, Italian, Japanese, Kannada, Korean, Malay.
- Malayalam, Marathi, Norwegian, Persian, Polish, Portuguese, Punjabi, Romanian, Russian, Spanish.
- Swahili, Swedish, Tamil, Telugu, Thai, Turkish, Ukrainian, Urdu, Vietnamese.

### Open the popup

To add the toolbar button, open the Firefox Extensions menu. Select **Pin to Toolbar** from the **Google AI Mode Helper** menu.
In Firefox, **Ctrl+Shift+7** (**Command+Shift+7** on macOS) opens the popup if the shortcut is available.

### Update Google page selectors

If Google changes the page, inspect it in the affected browser and update [the test page](tests/googleAiModeHistory.test.mjs).
Edit selectors in [the page configuration](extension/googleAiModeConfig.js). Use stable attributes and roles. Do not use generated CSS classes or fixed nesting levels.
Edit command labels, blocked commands, and title patterns in [the command list](extension/googleAiModeCommands.js).

| Configuration fields | What to check |
| --- | --- |
| `origins`, `paths`, `startPaths`, `mode` | Check the URL and the mode parameter. The extension can read history on a start page. Chat links must use a search path. |
| `panel`, `panelId`, `expand`, `sidebar`, `openSidebar`, `openRail` | Find the history panel. At startup, the extension can click a known sidebar button before Google creates the panel. |
| `thread`, `title`, `fullTitleAttributes`, `attributes.id`, `row` | Find each chat by its unique `data-thread-id` in the panel. A list item is optional. If a title ends with an ellipsis, use a unique matching full title from the heading or thread attributes. |
| `activeThread`, `session`, `conversation`, `pending` | Check the active chat, its message area, and the loading indicators. |
| `turn`, `prompt`, `answer`, `sources` | Check the question, answer, and source links for each turn. |
| `pin`, `pinExclude` | Check the pin indicator and exclude icons inside buttons. |
| `trigger`, `actionPrefix`, `control` | Find one menu button for the selected chat. Check the chat ID in the action control ID if present. |
| `menu`, `menuItem`, `attributes.controls` | If the button has `aria-controls`, it must point to a unique menu ID. A broken or changed link stops deletion. |
| `popupMenu`, `popupItem` | Without a link, require one new visible `role="menu"` and one marked `role="menuitem"` with the full chat title in its accessible name. |
| `decorative`, `icon`, `iconWords` | Exclude icon text from the command label. |
| `dialog`, `confirm` | Find the Google confirmation dialog and its button. |
| `attributes.label`, `deleteLabels`, `more`, `moreLabels` | Check exact labels for deleting one chat and loading more chats. |
| `titleLabels`, `blockedLabels` | Match the full title in the accessible name. Block commands that clear all chats. |
| `deleteMarker` | Require `data-id="deleteButton"` on the command or its wrapper. Check the menu, marker, and command text again before the click. |
| `hidden`, `disabled` | Check which controls are hidden or unavailable. |
| `ms`, `loading` | Check delays in milliseconds and limits on loading attempts. |

