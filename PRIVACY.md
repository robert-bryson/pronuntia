# Pronuntia privacy policy

Updated December 18, 2026. This policy covers the browser extensions, userscript, optional programs and local test tools.

**Local speech is the default.** A new installation uses local speech. Updates can retain your previous choice. Pronuntia never enables remote speech because a local voice is missing.

## How we use information

Pronuntia uses page content only to identify, play and practice scientific names. It uses settings and connection information to apply your choices. The developer receives no browsing log, voice trials, credentials or speech requests. Pronuntia does not sell data, use it for advertising, determine creditworthiness or allow people to read it for unrelated purposes.

Pronuntia’s use and transfer of user data, including information from Google APIs, follows the [Chrome Web Store User Data Policy and its Limited Use restrictions](https://developer.chrome.com/docs/webstore/program-policies/limited-use).

For questions, use [project support](https://github.com/robert-bryson/pronuntia/issues). Issues are public. Leave out personal information, private observations, keys, pairing codes and tokens.

## Page access

Pronuntia runs in the top-level page on two HTTPS sites.

- `https://www.inaturalist.org/*`
- `https://inaturalist.org/*`

This includes pages you view while signed in. The script skips frames, the forum, and partner sites. It reads scientific names, rank labels, visibility, and nearby taxon links. It checks the page URL for a taxon heading.

Pronuntia has no analytics, remote code, hosted service, or iNaturalist API requests. The extensions have a background script for settings, consent checks, and the optional connection to the Mac companion or terminal helper.

## What each engine receives

| Engine | When you play speech |
| --- | --- |
| Local | Pronuntia sends the speech text to an installed English voice. The browser must report [localService](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService) as true. Pronuntia relies on the browser and operating system for this information. |
| Remote browser voices | The browser sends the speech text to its voice provider. Only English voices with `localService` set to false qualify. The provider and its data practices depend on your browser and voice. |
| Google Cloud TTS | The companion or terminal helper sends the speech text, voice, speed and any reviewed phonetic transcription to the [Cloud Text-to-Speech API](https://docs.cloud.google.com/text-to-speech/docs/reference/rest/v1/text/synthesize) over HTTPS. It sends an OAuth access token and project ID. |
| Microsoft Azure Speech | The companion or terminal helper sends the speech text, voice, speed and any reviewed phonetic transcription as speech markup to the [Azure Speech API](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/rest-text-to-speech) over HTTPS. It uses the resource key and the regional endpoint you select. |
| OpenAI | The companion or terminal helper sends the speech text, voice, speed, and fixed pronunciation instructions to the [OpenAI Realtime API](https://developers.openai.com/api/docs/guides/realtime/) over an encrypted connection. OpenAI authenticates the request with your key and generates audio with AI. API charges and [OpenAI data controls](https://developers.openai.com/api/docs/guides/your-data/) apply. |

The speech text can be a displayed scientific name, a comparison sample, a reviewed pronunciation, a word, or the fixed preview “California poppy.” A name can reveal your interest in a species. Avoid remote speech for names you want to keep private. Pronuntia excludes the page URL, location, observation ID, photos, and iNaturalist account details from speech requests. An online provider can receive connection information such as your IP address.

All three cloud services generate speech with AI. Each speech request can incur a charge. Only the selected service receives the speech request.

Pairing, **Check companion** and **Check helper** stay on your computer. **Test** in the Mac app and **Check provider** in the extension contact the selected service. The app tests its default voice. The extension tests your selected voice. It requests the [US English voice list](https://docs.cloud.google.com/text-to-speech/docs/reference/rest/v1/voices/list) from Google, the regional voice list from Azure, or a voice session from OpenAI. This check sends no scientific name and requests no audio.

Once you opt in, a speaker click, Replay, Slower, Retry, Play sample, a reading change, word practice, or a voice preview can use that engine. A failed packaged recording can also use the selected speech engine for that request. There are no recordings in this build.

## Consent and cancellation

The Firefox extension declares no required data collection and lists `websiteContent` as [optional](https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/). Firefox calls it **Website content**. The extension checks the grant before each remote request. The Chromium extension and userscript show their own notice before enabling remote browser voices.

Select **Local** or **Reset** under **Voice and speed** to turn off remote speech. The extensions apply the change across tabs. A Reset or a denied permission request invalidates pending setup attempts. A cloud request keeps the selection ID from your click. The extension checks that ID, the provider, the connection and the permissions again before it sends text.

Switching engines or closing the panel stops current playback. Cancellation cannot recall text already sent or guarantee a refund. Cancelling active Web Speech can also clear another script's speech in the same browser queue.

Firefox can keep its optional grant when you select Local. To revoke the grant, open `about:addons`, select Pronuntia, and check its permissions. Revoking Website content switches the extension to Local. Revoking native messaging turns off the Mac connection. If saving fails, check the engine again in other tabs and after reloading.

## Mac companion for Firefox

The Mac companion is optional. **Connect to Firefox** registers the executable for your user account. The registration file contains the app path, host details and Pronuntia extension ID. New registrations also have a random identifier. The file contains no credentials. **Use Mac companion** asks Firefox for [native messaging](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Native_messaging) and Website content access. Only a successful local check and an explicit choice enable the connection. You can revoke these permissions in Firefox.

The extension saves the provider, a random selection ID and a revision on this computer. The revision identifies the approved credential and registration. It contains no provider secret. An existing 0.8.0 registration uses the credential revision alone until you disconnect or move the app.

Firefox starts a separate process for each check or playback. The process checks the registration, Firefox signature and extension ID before it reads the selected record. It exchanges messages over standard input and output. It has no login item or listening port for playback.

The app stores one record per provider in your default file-based Mac keychain. It checks the record again before it replaces or deletes it. A locked or inaccessible record stops the operation. A record can contain an OpenAI key, an Azure key and region, or a Google project, OAuth client details and refresh token. It does not request Keychain sync. It never imports terminal credentials. **Replace** or **Sign in again** changes the credential revision. Confirm the new account in Firefox before you play speech.

For Google, the app opens [desktop authorization](https://developers.google.com/identity/protocols/oauth2/native-app) in your browser. The [Cloud Platform scope](https://docs.cloud.google.com/text-to-speech/docs/reference/rest/v1/text/synthesize#authorization-scopes) can authorize broad access to cloud resources. The app uses it for Text-to-Speech. It accepts the sign-in response on a temporary port at `127.0.0.1` for up to three minutes. It checks the state and uses PKCE to exchange the code. It renews access through Google and keeps the short-lived access token in memory.

- **Reset** restores Local and clears the extension choices. It keeps your Keychain items.
- **Disconnect** removes the Firefox registration. It keeps your Keychain items. After you reconnect, select **Use Mac companion** again in Firefox.
- **Remove** deletes the selected provider record. Use this control before you uninstall the app. To revoke Google access, use your Google account settings.

## Terminal credentials and pairing

For the terminal connection, enter credentials at the helper prompts. The helper hides keys and tokens. You can also supply them through the environment. Use `GOOGLE_CLOUD_PROJECT` and `GOOGLE_ACCESS_TOKEN`, `AZURE_SPEECH_REGION` and `AZURE_SPEECH_KEY`, or `OPENAI_API_KEY`. Keep secrets out of command history, project files, browser fields, and chat. The helper holds credentials in memory. It writes no key, token, speech text, or audio files.

Keep the temporary pairing code private. The helper requires an interactive terminal to display the code. It stops if you redirect the output. Do not share a terminal recording. Press **Ctrl+C** to stop the helper.

The helper listens on `127.0.0.1:39761` on your computer. The extension connects over a local WebSocket. Pairing authenticates both ends. It does not encrypt this on-device connection. The helper connects to external services over TLS. The helper checks the origin and accepts only extension connections. Each side proves it has the pairing code for the selected provider before the extension sends speech text. The code can pair any provider enabled in that helper. The extension never receives provider credentials.

Enter the temporary code only on the extension's setup page. The extension keeps the code in [session storage](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage/session), outside the page and content script. Each code belongs to one selection ID. Switching providers replaces the pairing. Local, a browser voice or Reset invalidates the code. If storage cleanup fails, an old code can remain in session storage. It cannot authorize a new selection. A browser restart or extension reload also ends the session. Each helper restart creates a new code.

## Optional OpenAI audio reuse

**Reuse OpenAI audio** is off by default. When enabled, the extension can keep the speech text, voice, speed, connection type, selection ID, credential revision and generated audio in memory. Other regular iNaturalist tabs with the same selection can reuse an exact match. The extension checks the selection and permissions before each replay. The companion verifies the revision. The terminal helper proves it still has the pairing code. The extension checks the age of the clip after the local check. A cache hit sends no speech text to the helper or provider. Private tabs and tabs with unknown privacy status skip the cache. Google, Azure and browser voices never use it.

The limit is 12 clips and 4 MiB of encoded audio. The extension removes the least recently used clips first. Each clip expires 10 minutes after creation. A replay does not extend that time. The browser can stop the background script and clear the clips sooner.

Turn reuse off to clear the clips. Changing engines, pairing again, selecting **Reset**, or revoking the Firefox permission also clears them. The reuse preference persists across engine changes. If the browser cannot save a change, check the setting after reloading. A cache miss can start a new paid request.

## Settings and trials

The extensions use [local extension storage](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage/local) for the settings format, engine, voice choices, playback mode, speed, and reuse preference. Each engine selection or Reset saves a new random identifier. The extension also stores a marker for the last Reset or refusal. It uses this marker to reject late setup results. A terminal connection needs a matching session code and provider. A companion connection needs a matching provider, selection ID and credential revision. The identifier alone cannot authorize speech.

Pronuntia does not sync settings between devices or write names, URLs, audio, or playback history to extension storage. **Compare voices** shows up to six completed results per sample with voice, rate, start delay, cache status, and any rating you select. These results stay in the panel on this page. **Clear results**, **Reset**, or a reload clears them. **Reset** also restores the defaults.

The userscript supports only browser voices. Its settings and consent last for the current page. Back can restore a cached page and its choices. Reload to clear them.

The optional store review simulator runs only when started separately. It receives the same local helper requests, returns test tones and contacts no speech provider. It does not save the text. Stop it with **Ctrl+C**.

The separate listening tool uses local voices. It keeps trials in memory until you reload or close the page. **Export JSON** saves the system description, voice, identifier, speed, speech text, reference URL, verdict, and notes to a local file. Check that file before sharing it.

The source project includes two terminal checks. Both write a diagnostic report under `local/`. The connection check contacts one selected provider. It sends no name and requests no audio. The OpenAI speech check sends the California poppy sample and saves a WAV file on success. Delete the output folder when you finish. The extension, companion and regular helper never run these terminal commands.

To erase saved extension preferences, select **Reset**. Stop the terminal helper and remove the extension from the browser to end local use. Remove Mac provider records separately as described above. External providers control retention of the data they receive. Use the corresponding provider account to manage it.

A setup guide, privacy link or recording credit opens in a new tab only when selected. Links use `noopener noreferrer`. Sites, browsers, voice providers, and userscript managers have their own privacy practices.
