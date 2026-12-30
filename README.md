# Google AI Mode Helper

Save Google AI Mode chats as Markdown files or delete selected chats in Firefox, Chrome, or Safari.

## What Is This?

Google AI Mode Helper is a browser extension. It reads the chat history in the active Google tab.
The extension saves files on your device. If you delete a chat in Google, you keep the downloaded copy.

See the [privacy policy](PRIVACY.md). For [build and test instructions](docs/ARCHITECTURE.md#external-dependencies-and-integrations) and technical details, see [ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Features

- Load more chats, search by title, and save favorite filters.
- Select individual chats, a range, or all unpinned chats that match the filter.
- Save one chat as a Markdown file or several chats in a ZIP file.
- Review the full selection before you delete chats.

## Who is it for?

Use this extension if you want to keep local copies of Google AI Mode chats or remove several chats from your history.

## How to install

### Firefox 140 or later on a computer

1. Download the Firefox ZIP file from [GitHub Releases](https://github.com/Krusty84/google-ai-mode-helper/releases).
2. Open `about:debugging#/runtime/this-firefox`. Select **Load Temporary Add-on**.
3. Select the ZIP file. Repeat steps 2 and 3 after each browser restart.

### Chrome 148 or later on a computer

1. Download the Chrome ZIP file from [GitHub Releases](https://github.com/Krusty84/google-ai-mode-helper/releases) and extract it.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Select **Load unpacked**. Select the folder that contains `manifest.json`.
4. Keep this folder. To update the extension, replace its files and select **Reload** in Chrome.

### Safari on Mac and iPad

1. Use the current stable version of Safari. Accept the TestFlight invitation on each device and install the app.
2. On Mac, open **Safari > Settings > Extensions**. On iPad, open **Settings > Apps > Safari > Extensions**.
3. Enable **Google AI Mode Helper**. Allow access to the Google AI Mode tab when Safari asks.

## How to use

1. Start on the [Google home page](https://www.google.com/), a standard Google results page, or [Google AI Mode](https://www.google.com/search?udm=50).
2. Open **Google AI Mode Helper** from the toolbar or the Extensions menu. The extension can open the sidebar. If it cannot find the history panel, it can open AI Mode in the same tab without submitting your search.
3. Wait for the first chats to appear. You can select them while Google loads more chats.
4. Select **Load all** to load more chats. Select **Stop** to interrupt loading. If **Load all** times out, select it again.

In Firefox, select **Pin to Toolbar** in the extension menu to add the toolbar button.
If available, **Ctrl+Shift+7** (**Command+Shift+7** on macOS) opens the popup.

### Select chats

1. Use **Search by title** to filter the list. If two chats have the same title, check their contents and order in Google.
2. Select individual chats. For a range, select the first chat, then hold **Shift** and click the last chat. On iPad, tap each chat.
3. To add all matching unpinned chats, use **Select all**. Select pinned chats individually.
4. Check the count on **Export MD** or **Delete**. **The selection includes chats that the filter hides.**

Clear the **Select all** checkbox to clear the entire selection and keep the filter.
**Refresh list** clears the filter and the selection. Closing the popup also clears an unconfirmed selection.

### Save a title filter

1. Enter a word or phrase in **Search by title**. Select **☆** to save it on this device.
2. Select a saved tag to apply the filter. For a phrase, the tag shows the first word and an ellipsis. Move the pointer over the tag to see the full phrase.
3. To remove a favorite, select its tag and then **★**. The filter stays in the field.

### Save selected chats

1. Select **Export MD**. Keep the Google tab open. Do not change chats or reload the page.
2. Reopen the popup to check progress if necessary. **Stop** ends the export after the current chat.
3. Check the result in the popup. Open the download and verify the contents before you share files or delete chats.

For one chat, you get a Markdown file. For multiple chats, you get a ZIP file with one file per successful export.
The extension can skip a chat if it cannot identify the messages or if two chats have identical questions and answers.

### Delete selected chats

1. Select **Delete**. Check the full list, including pinned and hidden chats. The extension deletes the open chat last if it can identify it.
2. Select **Back** to change the selection. Select **Delete permanently** to delete every listed chat. **You cannot undo deletion.**
3. Leave the Google tab open. Closing the popup does not stop deletion. To stop after the current chat, select **Stop**.
4. Select **Refresh list** to check the history after deletion.

A click, tap, mouse wheel movement, or key press on the Google page stops further automatic clicks.
The page still receives your input. A deletion already in progress can finish.
If a dialog stays open, cancel it and check the history before you try again.

### If the history list or Delete is unavailable

- If you see **History is still loading**, reopen the popup. This message does not mean that your history is empty.
- If the popup closes or loses access when AI Mode opens, reopen the extension in that tab.
- If the extension detects a draft, it stays on the page even if the sidebar hides the editor. Save or clear the draft, or restore the original search. Then reopen the popup.
- If a chat is open, the extension stays on that page.
- If the list is missing, open the history panel in Google and reopen the popup.
- If a chat menu stays open, tap outside it or press **Esc** in the Google tab. Then reopen the popup.
- A page warning identifies the unavailable function. Check for extension updates. Use **Refresh list** to read the history again. To check the deletion menu again, close and reopen the popup. Filtering or selecting chats does not dismiss the warning. You can still try **Export MD** if **Delete** is unavailable.

### Google interface languages

- Arabic, Bengali, Chinese (Simplified and Traditional), Czech, Danish, Dutch, English, Filipino, Finnish, French, German.
- Greek, Gujarati, Hebrew, Hindi, Hungarian, Indonesian, Italian, Japanese, Kannada, Korean, Malay.
- Malayalam, Marathi, Norwegian, Persian, Polish, Portuguese, Punjabi, Romanian, Russian, Spanish.
- Swahili, Swedish, Tamil, Telugu, Thai, Turkish, Ukrainian, Urdu, Vietnamese.
