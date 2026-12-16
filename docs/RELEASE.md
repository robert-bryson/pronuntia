# Pronuntia 0.5.1

Pronuntia adds a speaker to scientific names on iNaturalist. **Local speech remains the default.** Pronunciations are estimates. There are no approved guides or recordings in this release.

## Changes in 0.5.1

- A change to **Local**, **Reset**, or the Firefox permission stops a pending OpenAI request. Setup checks for changes in other tabs before it saves a choice.
- A failed OpenAI setup cannot activate the new code. The helper displays pairing codes only in a terminal.
- The extensions check the saved remote browser voice before playback. If the voice disappears, choose a different voice or Local.
- If you play a name before settings load, Local finishes the request. **Retry** keeps the failed text and speed.

Read `PRIVACY.md` before you enable remote speech. The [test log](TESTED.md) lists local checks for this build and the earlier Firefox test on the live site. Tests used simulated provider responses.

## Check the files

Keep the previous release in a separate folder. On macOS, run `shasum -a 256 -c SHA256SUMS` in the folder that contains the release files. If a check fails, stop the installation.

## Install or update one copy

### Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. If you rebuilt the installed folder, select **Reload** on the Pronuntia card. Go to step 5.
3. If a previous temporary XPI is active, select **Remove** on its card.
4. Select **Load Temporary Add-on…**. Choose `pronuntia-0.5.1-firefox.xpi` or `dist/firefox/manifest.json`.
5. Reload your iNaturalist tabs. Check the engine under **Voice and speed**.

The XPI is unsigned. Firefox removes [temporary extensions](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) on restart. Select **Remove** on the debugging page to remove it sooner.

### Chrome or Edge

1. Extract `pronuntia-0.5.1-chromium.zip` to a permanent folder.
2. Open `chrome://extensions` or `edge://extensions`.
3. Enable **Developer mode**. For an update in the same folder, select **Reload** on the extension card. For a new installation, select **Load unpacked** and choose the folder containing `manifest.json`.
4. Reload your iNaturalist tabs.

### Userscript

Create or replace the script in your userscript manager with the complete `pronuntia.user.js` file. Save it and reload the page. The userscript supports local and remote browser voices. Reload resets your choices. OpenAI requires an extension.

## Check local operation

1. Open [California poppy](https://www.inaturalist.org/taxa/48225-Eschscholzia-californica). Select the speaker beside *Eschscholzia californica*.
2. Expand **Voice and speed**. Check the selected engine and local voice. Try **Preview voice**, **Replay**, **Slower**, and **californica**.
3. With focus inside the panel, press **Escape**. Check that focus returns to the speaker.
4. Open [Explore](https://www.inaturalist.org/observations) and select **List**. Check a long name. The speaker should follow the last word. Select the name to follow its link.

## Enable an optional engine

Open **Voice and speed → Speech engine**. The extensions remember your engine and a voice for each engine. Remote providers receive the text you play. For remote speech in Firefox, use desktop Firefox 140 or later. Allow **Website content** if prompted. You can decline and continue with Local.

**Browser voices.** Select **Remote · browser voices**. If the browser lists a remote English voice, select **Allow remote voices**. In the Firefox extension, first select **Continue in Firefox**. Return to iNaturalist, choose a voice, and select **Replay**.

**OpenAI.** Each playback can incur an API charge. The voice is AI-generated.

1. Use Node.js 24 or later. In the release folder, run `node pronuntia-openai.mjs`. From the source project, use `npm run openai`.
2. Enter your API key at the hidden terminal prompt. Leave the terminal open. Do not redirect the output to a file or a pipe.
3. Select **OpenAI · your API key → OpenAI setup**. Enter only the 24-character pairing code from the terminal in the extension tab.
4. Select **Pair and use OpenAI**. After confirmation, return to iNaturalist, choose a voice, and select **Replay**.
5. Select **Local** to stop using remote speech. **Reset** also restores the default voices and speed. Press **Ctrl+C** in the terminal to stop the helper.

Pair again after a browser or helper restart, an extension reload, or a switch away from OpenAI. If another tab changed the engine during setup, check the current choice before you try again.

## Restore a previous version

The preview has no automatic updater. Remove the current copy. Load the previous files and reload iNaturalist. Check the engine, voice, and speed before playback.
