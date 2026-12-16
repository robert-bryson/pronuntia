# Pronuntia 0.7.0

Pronuntia adds a speaker to scientific names on iNaturalist. **Local speech remains the default.** Pronunciations are estimates. There are no approved guides or recordings in this release.

## Changes in 0.7.0

- Choose **Google Cloud TTS** or **Microsoft Azure Speech** in either extension. Each service has four English voices. Pronuntia remembers a separate voice for each engine.
- Run one local helper for Google, Azure and OpenAI. Select the services to enable when you start it. The extension uses only the service you pair.
- Use **Check helper** to test pairing. Use **Check provider** to test the connection to the service without generating speech.
- Compare the same ten names at different speeds. The extension fades the start and end of each cloud clip. Use **Retry** after you check any error.

Read `PRIVACY.md` before you enable remote speech. Tests used simulated providers. See the [test log](TESTED.md) for the limits of this preview.

**If you use 0.6.0**, stop the old helper with **Ctrl+C** and pair the 0.7 helper. An update can retain an earlier engine choice. Select **Local** to use only installed voices.

## Check the files

Keep the previous release in a separate folder. On macOS, run `shasum -a 256 -c SHA256SUMS` in the folder that contains the release files. If a check fails, stop the installation.

## Install or update one copy

### Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. If you rebuilt the installed folder, select **Reload** on the Pronuntia card. Go to step 5.
3. If a previous temporary XPI is active, select **Remove** on its card.
4. Select **Load Temporary Add-on…**. Choose `pronuntia-0.7.0-firefox.xpi` or `dist/firefox/manifest.json`.
5. Reload your iNaturalist tabs. Check the engine under **Voice and speed**.

The XPI is unsigned. Firefox removes [temporary extensions](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) on restart. Select **Remove** on the debugging page to remove it sooner.

### Chrome or Edge

1. Extract `pronuntia-0.7.0-chromium.zip` to a permanent folder.
2. Open `chrome://extensions` or `edge://extensions`.
3. Enable **Developer mode**. For an update in the same folder, select **Reload** on the extension card. For a new installation, select **Load unpacked** and choose the folder containing `manifest.json`.
4. Reload your iNaturalist tabs.

### Userscript

Create or replace the script in your userscript manager with the complete `pronuntia.user.js` file. Save it and reload the page. The userscript supports local and remote browser voices. Reload resets your choices. The helper requires an extension.

## Check local operation

1. Open [California poppy](https://www.inaturalist.org/taxa/48225-Eschscholzia-californica). Select the speaker beside *Eschscholzia californica*.
2. Expand **Voice and speed**. Check the selected engine and local voice. Try **Preview voice**, **Replay**, **Slower**, and **californica**.
3. With focus inside the panel, press **Escape**. Check that focus returns to the speaker.
4. Open [Explore](https://www.inaturalist.org/observations) and select **List**. Check a long name. The speaker should follow the last word. Select the name to follow its link.

## Enable an optional engine

Open **Voice and speed → Speech engine**. The extensions remember your engine and a voice for each engine. Remote providers receive the text you play. For remote speech in Firefox, use desktop Firefox 140 or later. Allow **Website content** if prompted. You can decline and continue with Local.

**Browser voices.** Select **Remote · browser voices**. If the browser lists a remote English voice, select **Allow remote voices**. In the Firefox extension, first select **Continue in Firefox**. Return to iNaturalist, choose a voice, and select **Replay**.

### Cloud voices

These voices use AI. **Each speech request can incur a charge.** Keep keys and access tokens in the terminal. Do not put them in browser fields, project files, or chat.

1. In an interactive terminal, open the release folder. Use Node.js 24 or later. Start one helper with the providers you need. The table gives commands for one provider. To enable both Google and Azure, run `node pronuntia-speech.mjs google azure`.
2. Enter the requested values in the terminal. The helper hides secret input. Keep the terminal open.
3. Under **Speech engine**, choose your service and select its setup button. Verify **Cloud provider** in the extension tab.
4. Enter only the **24-character pairing code** from the terminal. Select **Pair and use** for your provider. Check the message below the button.
5. Select **Check helper**. It tests only the local connection. Select **Check provider** to contact the service. Google and Azure return a voice list. OpenAI opens a session. Neither test sends a name or requests audio. Success does not guarantee speech or a credit balance.
6. Return to iNaturalist. Choose a voice and select **Replay**.
7. Select **Local** to stop using remote speech. **Reset** also restores default voices and speed. Press **Ctrl+C** in the terminal to stop the helper.

| Command in the release folder | What to enter in the terminal | Voices |
| --- | --- | --- |
| `node pronuntia-speech.mjs google` | [Cloud project ID](https://docs.cloud.google.com/text-to-speech/docs/get-started) and [OAuth access token](https://docs.cloud.google.com/text-to-speech/docs/authentication). Enable Cloud Text-to-Speech and billing. | Kore, Charon, Puck, Aoede |
| `node pronuntia-speech.mjs azure` | The [region ID](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/regions) of your public Azure Speech resource, such as `westus2`, and its resource key. | Jenny, Guy, Aria, Davis |
| `node pronuntia-speech.mjs openai` | [OpenAI API key](https://platform.openai.com/api-keys) with billing and model access. | Marin, Cedar and eight others |

If you use the Google Cloud CLI, you can run `GOOGLE_ACCESS_TOKEN="$(gcloud auth print-access-token)" node pronuntia-speech.mjs google` and enter your project ID. When the token expires, restart the helper with a fresh token and pair again.

Pair each time you switch providers, reload the extension, or restart the browser or helper. While the same helper runs, use the same code. A helper restart changes the code. If pairing fails, check that your terminal lists the selected service.

**Reuse OpenAI audio** is optional and off by default. It keeps up to 12 clips or 4 MiB of encoded audio in memory for up to 10 minutes. A **Cached** result avoids a new provider request. Turn reuse off to clear the clips. **Reset** also clears the pairing and comparison results on this page.

## Restore a previous version

The preview has no automatic updater. Remove the current copy. Load the previous files and reload iNaturalist. Check the engine, voice, and speed before playback.
