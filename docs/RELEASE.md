# Pronuntia 0.8.2

Pronuntia adds a speaker to scientific names on iNaturalist. **Local speech remains the default.** Pronunciations are estimates. There are no approved guides or recordings in this release.

## Changes in 0.8.2

- Look for the orange poppy and sound waves in the extension manager.
- Open **Setup and helper downloads** from the extension settings for the optional cloud instructions.
- The Firefox package uses Firefox 142 or later for the built-in data consent controls.
- Local speech still needs no account or companion. The files below are for manual installation. Keep only one copy active.

## Changes in 0.8.1

- **Reset** stops a pending setup in another tab. A request made before an account change cannot use the new account.
- **Check provider** shows the voice that the service checked. A replay checks the local connection before it uses a saved clip.
- **Add** cannot overwrite a saved credential. **Replace** and **Remove** check the selected record again. If access fails, unlock your default keychain and select **Retry**.
- **Cancel** closes the temporary Google sign-in port. A slow connection cannot extend the three-minute limit.

**Upgrading from 0.8.0** keeps the existing registration if the app stays at the same path. After a move, a new registration or an account change, select **Use Mac companion** again. If setup cannot verify a saved choice, reopen setup. Check the engine before playback.

## Mac companion introduced in 0.8.0

- On macOS, Firefox can start **Pronuntia Companion** when you select a cloud voice. Save a provider in Keychain and close the window. You can leave Terminal closed.
- **Check companion** verifies the local connection. **Check provider** checks the selected voice online. Neither sends a name or requests audio.
- Chromium uses the terminal helper. Firefox still supports this option. A failure never switches providers or starts a different connection.

Read `PRIVACY.md` before you enable remote speech. This preview used simulated providers. See the [test log](TESTED.md) for the limits of the tests.

**Upgrading from 0.7.0** preserves compatible voice and speed settings. Existing cloud selections use the terminal helper. Pair again after reloading the extension or choose the Mac app explicitly. Pronuntia does not import existing keys.

## Check the files

Keep the previous release in a separate folder. On macOS, run `shasum -a 256 -c SHA256SUMS` in the folder that contains the release files. If a check fails, stop the installation.

## Install or update one copy

### Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. If you rebuilt the installed folder, select **Reload** on the Pronuntia card. Go to step 5.
3. If a previous temporary XPI is active, select **Remove** on its card.
4. Select **Load Temporary Add-on…**. Choose `pronuntia-0.8.2-firefox.xpi` or `dist/firefox/manifest.json`.
5. Reload your iNaturalist tabs. Check the engine under **Voice and speed**.

The XPI is unsigned. Firefox removes [temporary extensions](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) on restart. Select **Remove** on the debugging page to remove it sooner.

### Chrome or Edge

1. Extract `pronuntia-0.8.2-chromium.zip` to a permanent folder.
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

Open **Voice and speed → Speech engine**. The extensions remember your engine and a voice for each engine. Remote providers receive the text you play. For remote speech in Firefox, use desktop Firefox 142 or later. Allow **Website content** if prompted. You can decline and continue with Local.

**Browser voices.** Select **Remote · browser voices**. If the browser lists a remote English voice, select **Allow remote voices**. In the Firefox extension, first select **Continue in Firefox**. Return to iNaturalist, choose a voice, and select **Replay**.

### Cloud voices

These voices use AI. **Each speech request can incur a charge.** Keep keys and tokens in the Mac app or terminal. Keep them out of the extension, project files and chat.

#### Mac companion for Firefox

Use stable desktop Firefox and macOS 13 or later. The app is separate from the XPI. The local build has an ad hoc signature and no Apple notarization. Check its separate `SHA256SUMS`. Use the matching architecture. The `arm64` build is for Apple silicon.

1. Extract the Mac ZIP. Copy **Pronuntia Companion.app** into Applications before you open it. Keep this copy outside the build folder.
2. Open the app. Select **Connect to Firefox**. Choose a provider and follow the table below. You need only the accounts you use.
3. Select **Test** if you want to check the saved account online. Close the app.
4. Open a speaker on iNaturalist. Select **Voice and speed → Speech engine**. Choose the provider and open its setup tab.
5. Check **Cloud provider**. Choose **Connection → Mac companion**. Select **Use Mac companion** and allow the requested permissions for native messaging and Website content.
6. Select **Check companion**. If that succeeds, **Check provider** can check your voice online. A successful check cannot guarantee playback or available credit.
7. Return to iNaturalist, choose a voice and select **Replay**. Firefox starts the companion on demand. You can leave Terminal closed.

| Provider | In Pronuntia Companion |
| --- | --- |
| OpenAI | Enter an [API key](https://platform.openai.com/api-keys) with billing and model access. Select **Add**. |
| Microsoft Azure Speech | Enter the [resource region ID](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/regions), such as `westus2`, and the Speech key. Select **Add**. |
| Google Cloud TTS | [Enable billing and Cloud Text-to-Speech](https://docs.cloud.google.com/text-to-speech/docs/get-started). Configure a [Desktop app OAuth client](https://developers.google.com/identity/protocols/oauth2/native-app). Enter the project ID, client ID and client secret if supplied. Select **Sign in with Google**. Finish in your browser. |

Google requests the [Cloud Platform scope](https://docs.cloud.google.com/text-to-speech/docs/reference/rest/v1/text/synthesize#authorization-scopes). It can grant broad access to your cloud resources. Pronuntia uses it for Text-to-Speech. The app renews access with a refresh token. Some [test grants expire after seven days](https://developers.google.com/identity/protocols/oauth2#expiration). Use **Sign in again** if renewal fails.

If the local check fails, open the app. Check that it shows **Registered for Firefox**. Unlock your default keychain. Select **Retry** if the app shows an access error.

To change accounts, select **Replace** or **Sign in again**. Confirm the account in Firefox with **Use Mac companion**. To use the terminal instead, select **Terminal helper**. Then follow the steps below.

#### Terminal helper for Firefox and Chromium

1. In an interactive terminal, open the release folder. Use Node.js 24 or later. Start one helper with the providers you need. The table gives commands for one provider. To enable both Google and Azure, run `node pronuntia-speech.mjs google azure`.
2. Enter the requested values in the terminal. The helper hides secret input. Keep the terminal open.
3. Under **Speech engine**, choose your service and select its setup button. Verify **Cloud provider** in the extension tab. If **Connection** appears, choose **Terminal helper**.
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

**Reuse OpenAI audio** is optional and off by default. It keeps up to 12 clips or 4 MiB of encoded audio in memory for up to 10 minutes. A **Cached** result requires a local check. Keep the terminal helper running if you use it. The check sends no text to OpenAI. Turn reuse off to clear the clips. **Reset** also clears the pairing and comparison results on this page.

## Update or remove the Mac app

- To update, close the app and replace it in Applications. Reopen the new copy. If the path changed, select **Connect to Firefox**. Recheck the saved account. A local build with a different signature can require new Keychain approval.
- To stop cloud playback, select **Local** in Firefox. **Reset** also restores default preferences and clears cached clips. Both leave your Keychain records intact.
- To uninstall, select **Remove** for each provider you want to delete. Select **Disconnect** to remove the Firefox registration. Quit the app and move it to the Trash. Removing the app alone leaves saved credentials in Keychain. To withdraw Google authorization, revoke access in your Google account.

## Restore a previous version

The preview has no automatic updater. Select **Local**. If you use the Mac app, select **Disconnect** in the current app before you replace it with an older version. Remove the current extension. Load the previous files and reload iNaturalist. Check the engine, voice and speed before playback. For cloud speech in 0.7.0, start the matching terminal helper and pair again.
