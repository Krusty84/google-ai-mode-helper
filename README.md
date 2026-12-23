# google-ai-mode-helper

Save Google AI Mode chats as Markdown files or delete selected chats in Firefox.

## What Is This?

Google AI Mode Helper is an extension for Firefox on desktop computers. It works with the history panel in Google AI Mode.

## Features

- Load more chats and filter them by title.
- Select individual chats, a range, or all unpinned chats that match the filter.
- Save one chat as a Markdown file or several chats in a ZIP file.
- Delete selected chats after confirmation.

## Who is it for?

For Firefox users who want to remove several Google AI chats and keep the rest of their history or export to MD files.

## How to install

Use Firefox 140 or later on a desktop computer. You can load the source files without a build.

1. Open `about:debugging#/runtime/this-firefox` in Firefox.
2. Select **Load Temporary Add-on**.
3. Select `extension/manifest.json` or the Firefox ZIP file from `dist/`.
4. Reload any open Google AI Mode tabs.

## How to use

1. Open [Google AI Mode](https://www.google.com/search?udm=50) and expand the history panel.
2. Open **Google AI Mode Helper** from the Firefox toolbar or the Extensions menu.
3. Wait for the page check. Compare the list with the history panel. To load more chats, click **Load all**.
4. Use **Search by title** to filter the list. For duplicate titles, check the chat contents in Google and compare the row order.
5. Select a chat. To select a range, hold **Shift** and click the last chat in the range.
6. Check the number of selected chats. The selection includes chats hidden by the filter.

### Save selected chats

1. Click **Export MD**. The extension opens each selected chat in the current Google AI Mode tab.
2. Keep the tab open. Do not change chats or reload the page during the export. You can close the extension window and open it again to check progress.
3. Check the download and the result in the extension window. **Stop** ends the export after the current chat.

For one selected chat, Firefox downloads a `.md` file. For multiple selections, it downloads a ZIP file with one Markdown file per successful chat.

### Delete selected chats

1. Click **Delete**. Check the full list, including chats hidden by the filter.
2. Click **Delete permanently** only if you want to delete every listed chat. **You cannot undo deletion.**

Each time you open the popup, the extension checks the page and the history panel.
It opens the first chat menu and looks for one active command to delete that chat. It closes the menu without selecting a command.
If the check fails, the extension shows a warning and disables deletion. You can still export chats if the history panel and messages are available.
If a chat menu stays open, close it with **Esc** on the Google tab. Open the history panel and reopen the popup.
After you confirm deletion, the extension checks the command again for each selected chat.

**All unpinned chats** selects only chats that match the filter and have no pin. Select pinned chats individually.
A filter change keeps your selection. **Refresh list** updates the list without opening a chat menu.
Refreshing the list or closing the popup clears an unconfirmed selection.

Loading stops after three attempts without new chats or 80 steps. Slow loading can limit the list.
If Google replaces rows while you load more chats, check the list again.

### Google interface languages

- Arabic, Bengali, Chinese (Simplified and Traditional), Czech, Danish, Dutch, English, Filipino, Finnish, French, German.
- Greek, Gujarati, Hebrew, Hindi, Hungarian, Indonesian, Italian, Japanese, Kannada, Korean, Malay.
- Malayalam, Marathi, Norwegian, Persian, Polish, Portuguese, Punjabi, Romanian, Russian, Spanish.
- Swahili, Swedish, Tamil, Telugu, Thai, Turkish, Ukrainian, Urdu, Vietnamese.

### Open the popup

To add the toolbar button, open the Firefox Extensions menu. Select **Pin to Toolbar** from the **Google AI Mode Helper** menu.
If available, **Ctrl+Shift+7** (**Command+Shift+7** on macOS) opens the popup without starting a task.

### Update Google page selectors

If Google changes the page, inspect it in Firefox and update [the test page](tests/googleAiModeHistory.test.mjs).
Edit selectors in [the page configuration](extension/googleAiModeConfig.js). Prefer stable attributes to generated CSS classes.
Edit command labels, blocked commands, and title patterns in [the command list](extension/googleAiModeCommands.js).

| Configuration fields | What to check |
| --- | --- |
| `origins`, `paths`, `mode` | Check the URL and the mode parameter. If Google omits `udm`, check for the AI Mode panel. |
| `panel`, `row`, `expand` | Find the innermost history panel and its rows. The expand button must refer to the panel through `aria-controls`. |
| `thread`, `title`, `attributes.id` | Check for a unique ID and the full title without a subtitle. The first line is the fallback title. |
| `activeThread`, `conversation`, `pending` | Check the active chat, its message area, and the loading indicators. |
| `turn`, `prompt`, `answer`, `sources` | Check the question, answer, and source links for each turn. |
| `pin`, `pinExclude` | Check the pin indicator and exclude icons inside buttons. |
| `trigger`, `triggerFallback` | Check the menu button in the selected row. Look for `aria-haspopup` first. |
| `menu`, `menuItem`, `attributes.controls`, `directItem` | Check the linked or newly opened menu. Look for new items outside the menu container. |
| `decorative`, `icon`, `iconWords` | Exclude icon text from the command label. |
| `dialog`, `confirm` | Find the Google confirmation dialog and its button. |
| `attributes.label`, `deleteLabels`, `more`, `moreLabels` | Check exact labels for deleting one chat and loading more chats. |
| `titleLabels`, `blockedLabels` | Match the full title in the accessible name. Block commands that clear all chats. |
| `deleteMarker` | Use this marker for diagnostics only. It cannot authorize a click. |
| `hidden`, `disabled` | Check which controls are hidden or unavailable. |
| `ms`, `loading` | Check delays in milliseconds and limits on loading attempts. |

