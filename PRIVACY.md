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

If the history panel is missing, the extension can open AI Mode in the same Google tab.
Before it opens the sidebar, the extension can check search fields and text editors for unsent text.
During this check, it keeps only a yes or no answer in memory. It checks again before it opens AI Mode.
These checks run in your browser. The extension does not save or submit the draft.
The new address keeps the Google account selector, if present. It omits the search query.
