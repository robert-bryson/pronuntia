# Pronuntia 0.5.0

Pronuntia adds a speaker to scientific names on iNaturalist. **Local speech remains the default.** Pronunciations are estimates. There are no approved guides or recordings in this release.

## Changes

- Choose **Local**, **Remote · browser voices**, or **OpenAI** under **Voice and speed → Speech engine**. Remote speech needs your consent.
- The extensions remember your engine and keep a separate voice choice for each engine. Upgrades from 0.4 keep local voice and speed settings.
- Firefox keeps its extension ID and both iNaturalist sites. It asks for optional **Website content** permission when you enable remote speech.
- A separate helper keeps your OpenAI API key outside the browser. The extension fades the last 25 milliseconds of audible OpenAI speech. Browser voices can still have [a click on macOS](https://bugzilla.mozilla.org/show_bug.cgi?id=2057741).

Read `PRIVACY.md` before you enable remote speech. Firefox testing on the live site used simulated OpenAI audio. No paid request was made. See [TESTED.md](TESTED.md) for the scope and open checks.

## Check the files

Keep the previous release in a separate folder. On macOS, run `shasum -a 256 -c SHA256SUMS` in the folder that contains the release files. If a check fails, stop the installation.

## Install or update one copy

### Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. For an installed copy that uses this project's unpacked files, select **Reload** on the Pronuntia card. For an older XPI, remove it before proceeding.
3. For a new installation, select **Load Temporary Add-on…**. Choose `pronuntia-0.5.0-firefox.xpi` or `dist/firefox/manifest.json`.
4. Reload your iNaturalist tabs.

The XPI is unsigned. Firefox removes [temporary extensions](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) on restart. Select **Remove** on the debugging page to remove it sooner.

### Chrome or Edge

1. Extract `pronuntia-0.5.0-chromium.zip` to a permanent folder.
2. Open `chrome://extensions` or `edge://extensions`.
3. Enable **Developer mode**. Select **Load unpacked** and choose the folder containing `manifest.json`.
4. For an update in the same folder, select **Reload** on the extension card. Reload your iNaturalist tabs.

### Userscript

Create or replace the script in your userscript manager with the complete `pronuntia.user.js` file. Save it and reload the page. The userscript supports local and remote browser voices. Reload resets your choices. OpenAI requires an extension.

## Check local operation

1. Open [California poppy](https://www.inaturalist.org/taxa/48225-Eschscholzia-californica). Select the speaker beside *Eschscholzia californica*.
2. Expand **Voice and speed**. Check the selected engine and local voice. Try **Preview voice**, **Replay**, **Slower**, and **californica**.
3. With focus inside the panel, press **Escape**. Check that focus returns to the speaker.
4. Open [Explore](https://www.inaturalist.org/observations) and select **List**. Check a long name. The speaker should follow the last word. Select the name to follow its link.

## Enable an optional engine

Remote providers receive the text you play. Firefox extensions need desktop Firefox 140 or later for remote speech. Allow **Website content** if prompted. You can decline and continue with Local.

**Browser voices.** Select **Remote · browser voices**. If the browser lists a remote English voice, select **Allow remote voices**. In the Firefox extension, first select **Continue in Firefox**. Return to iNaturalist, choose a voice, and select **Replay**.

**OpenAI.** Each playback can incur an API charge. The voice is AI-generated.

1. Use Node.js 24 or later. In the release folder, run `node pronuntia-openai.mjs`. From the source project, use `npm run openai`.
2. Enter your API key at the hidden terminal prompt. Leave the terminal open.
3. Select **OpenAI · your API key → OpenAI setup**. Enter only the 24-character pairing code from the terminal in the extension tab.
4. Select **Pair and use OpenAI**. After confirmation, return to iNaturalist, choose a voice, and select **Replay**.
5. Select **Local** to stop using remote speech. **Reset** also restores the default voices and speed. Press **Ctrl+C** in the terminal to stop the helper.

Pair again after a browser or helper restart, an extension reload, or a switch away from OpenAI. The preview has no automatic updater. To restore a previous version, remove the current copy, load the previous files, and reload iNaturalist.
