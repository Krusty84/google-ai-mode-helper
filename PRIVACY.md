# Privacy policy for Google AI Mode Helper

Google AI Mode Helper is an independent extension for Firefox, Chrome, and Safari. It is not affiliated with Google.

## What the extension reads

In Google AI Mode, it reads chat titles, chat IDs, and pin status from the history panel.
It uses this information to show the list, filter chats, and check your selection.
When you select **Export MD**, the extension also reads the messages, formatting, and source links in the selected chats.

## How the extension handles your data

The extension processes this information in browser memory. It sends no data to the developer or to analytics services.
The export creates a local Markdown or ZIP file. File names can include chat titles.
These files stay on your device until you remove them. Deleting a chat in Google does not remove a downloaded copy.
If you close the popup before you confirm deletion, the extension clears your selection.

When you click **☆**, the extension saves the full filter text in your browser profile on this device.
It does not sync these filters between devices. To remove a saved filter, click its tag and then click **★**.

The extension uses the controls on the Google page to load history, open chats for export, and delete selected chats.
Google processes these requests. Deletion starts only after you confirm it and continues if you close the popup.

## Optional debug log

**Debug log** is off by default. It records relative times, counts, positions, changes to controls and the result of menu checks.
The report includes the extension version and browser family and major version. It omits chat titles, messages, identifiers,
URLs, raw labels and page HTML. The extension keeps up to 256 events in memory in the Google tab.
Closing the popup does not clear the log. Reload or close the Google tab, or use **Clear**, to discard it.
**View log** shows a snapshot. It can include the source of the title and whether the two titles match.
**Copy JSON** writes the report to your clipboard. **Save JSON** downloads a local copy.
The extension does not send the report anywhere. Clearing the log leaves clipboard contents and downloaded copies intact.
