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
When switching chats, Google can change the session ID before it replaces the messages.
The extension waits for the previous answer to change. It can skip a chat if the same question and answer appear in both chats.

### Delete selected chats

1. Click **Delete**. Check the full list, including chats hidden by the filter.
   If you select the open chat, the extension puts it last in the list and deletes it last.
2. Click **Delete permanently** only if you want to delete every listed chat. **You cannot undo deletion.**

Leave the Google page alone while deletion runs. Clicking, tapping, using the mouse wheel or pressing a key
on that page stops further automatic clicks. The page still receives your input. A deletion already sent
can finish. If a dialog remains open, cancel it and check the history before starting again.

Each time you open the popup, the extension checks the page and the history panel.
It opens the first chat menu and checks it without selecting a command.
For each deletion the extension finds a unique `data-thread-id` and the matching `actions-button-<thread ID>`.
It checks the pin state, menu owner and unique `data-id="deleteButton"` again before clicking.
The visible command and confirmation must each refer to deletion of one chat.
A missing, changed or duplicated title does not affect deletion. The list, search and Markdown export still use titles.

Google can move a menu outside the history panel. The extension follows an explicit ID reference or the same menu
node moved from the selected row. For an unlinked popup it can also verify that only the selected chat's
menu button or its container entered the expanded state and only one new menu appeared.
Expansion alone cannot identify a menu that was already present but hidden.
If ownership is uncertain, it stops before sending the command.
If the check fails, the extension shows a warning and disables deletion. You can still export chats if the history panel and messages are available.
If the extension cannot identify a page element, it asks you to check for updates. For details, open the developer console for the Google tab.
Look for warnings that start with `[Google AI Mode Helper]`. These warnings omit chat titles, IDs, messages, and URLs.
If a chat menu stays open, tap outside the menu or press **Esc** on the Google tab. Open the history panel and reopen the popup.
After you confirm deletion, the extension checks the command again for each selected chat.
When scrolling moves a chat out of view, it can position the row again before opening its menu.
It waits for the menu to settle. It never repeats a delete or confirmation click.
If the command fails this check, the queue stops. The extension closes the menu only if it can still verify the menu and its owner.

Google can reuse one confirmation dialog across chats. When a menu moves out of the selected row and
the extension detects this panel flow, it watches for the same menu to return to the original action
container and the dialog to move out of the history panel. It waits for focus inside the dialog and
for the panel to become hidden or inert. It rechecks these conditions before clicking.
These checks cannot establish which chat Google has assigned to a dialog without a chat ID.
If a dialog came from another chat's row or action container, the extension stops before confirmation.
A move through a shared container does not clear this conflict.

The last deletion gets an extra settling interval. If a removed row returns, the extension stops the queue
and corrects the count. Use **Refresh list** to check for a later return while the same deletion is still the
last operation in this tab. The check uses the history on the page. It cannot verify Google's server state.

**Select all** selects only unpinned chats that match the filter. Select pinned chats individually.
Clear the **Select all** checkbox to remove all selections, including pinned and hidden chats. The filter stays in the field.
A filter change keeps your selection. **Refresh list** updates the list without opening a chat menu.
Refreshing the list or closing the popup clears an unconfirmed selection.

Loading stops after three attempts without new chats or 80 steps. Slow loading can limit the list.
If Google replaces rows while you load more chats, check the list again.

### Record a deletion problem

1. Turn on **Debug log** and select one chat. Click **Test menu for one chat (no deletion)**.
   This opens the chat menu, checks the command and tries to close the menu. It sends no delete command.
   Normal deletion is still permanent when logging is on.
2. Keep the Google tab open. Click **View log**. You can reopen the extension. Reloading the Google tab clears the log.
3. Review the report. Click **Copy JSON**. If the browser denies clipboard access, copy the selected text manually.
   **Save JSON** provides a separate download. If you cannot share the file, the short error code above the text can help.
4. Click **Clear** to erase the log in this tab and turn off recording.

The log records how the extension verified the menu owner. `owner-unverified` means it could not connect
the menu to the selected chat. `owner-changed` means the connection changed during the check.
For a shared dialog, `menu-return-missing`, `dialog-origin-missing`, `dialog-focus-missing` and
`panel-still-active` record what the extension is waiting for. `panel-dialog-ready` means the checks passed.
The `page-input` code indicates an interruption on the Google page.
Title and `aria-label` comparisons are diagnostic only. For example, `row-prefix` means the row has only
the beginning of the menu title. This does not stop the queue.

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
| `thread`, `title`, `fullTitleAttributes`, `attributes.id`, `row` | Find each chat by its unique `data-thread-id` in the panel. A list item is optional. Titles are optional for deletion. |
| `activeThread`, `session`, `conversation`, `pending` | Check the active chat, its message area, and the loading indicators. |
| `turn`, `prompt`, `answer`, `sources` | Check the question, answer, and source links for each turn. |
| `pin`, `pinExclude` | Check the pin indicator and exclude icons inside buttons. |
| `trigger`, `actionPrefix`, `control` | Find one menu button for the selected chat. Require one exact action control ID for that chat. |
| `menu`, `menuItem`, `attributes.controls` | An explicit `aria-controls` or `aria-owns` reference must identify a unique menu. A broken or changed link stops deletion. |
| `popupMenu`, `popupItem` | Without a link, require one new visible `role="menu"` and one marked `role="menuitem"` and verify the menu owner independently. |
| `decorative`, `icon`, `iconWords` | Exclude icon text from the command label. |
| `dialog`, `confirm` | Find the Google confirmation dialog and its button. |
| `attributes.label`, `deleteLabels`, `more`, `moreLabels` | Use visible text for single-chat commands. History loading also accepts accessible labels. |
| `titleLabels`, `blockedLabels` | Compare titles only in debug logs. Reject visible bulk commands. |
| `deleteMarker` | Require `data-id="deleteButton"` on the command or its wrapper. Check the menu, marker, and command text again before the click. |
| `hidden`, `disabled` | Check which controls are hidden or unavailable. |
| `ms`, `loading` | Check delays in milliseconds and limits on loading attempts. |

