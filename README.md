# <img src="src/icons/48.png" alt="" width="36" height="36"> Pronuntia

**Hear scientific names on iNaturalist.** Select the speaker beside a name to hear it, slow it down or practice one word at a time.

Local speech uses an English voice on your device. It works offline once the page loads. You need no account, API key or helper.

## Install

### [Add to Chrome](https://chromewebstore.google.com/detail/pronuntia/opcmnbnbleikbobkcahnpocomkifnmda)

In the Chrome Web Store, select **Add to Chrome**, then **Add extension**. Chrome updates Pronuntia automatically.

[![Firefox · Download XPI](store/art/firefox.svg)](https://github.com/robert-bryson/pronuntia/releases/download/v0.8.1/pronuntia-0.8.1-firefox.xpi)

**Firefox** — Save the XPI. Open `about:debugging#/runtime/this-firefox`, select **Load Temporary Add-on…** and choose the file. This unsigned copy lasts until you restart Firefox. If Firefox tries to install it directly, right-click the button and choose **Save Link As…**.

**Edge** — See the ZIP instructions under [Using Pronuntia](#using-pronuntia).

[Manual downloads · 0.8.1](https://github.com/robert-bryson/pronuntia/releases/tag/v0.8.1) · [Privacy](PRIVACY.md) · [Get help](https://github.com/robert-bryson/pronuntia/issues)

**Try it** — Reload your iNaturalist tabs. Open [California poppy](https://www.inaturalist.org/taxa/48225-Eschscholzia-californica) and select the speaker beside *Eschscholzia californica*. Try **Slower** or select **californica**. Pronunciations are estimates.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="store/screenshots/01-listen.jpg">
  <img src="store/demo.gif" width="880" alt="Silent demo showing the speaker beside Eschscholzia californica, slower playback and practice of californica.">
</picture>

[Playback screenshot](store/screenshots/01-listen.jpg) · [Word practice](store/screenshots/02-practice.jpg) · [Voice and speed](store/screenshots/03-voice.jpg)

## Using Pronuntia

<details>
<summary><b>Install manually, update, remove or use a userscript</b></summary>

Install only one copy. If you use an unpacked copy in Chrome, remove it before you install the store version. An update can keep your previous choice of engine. Select **Local** to turn off remote speech.

### Manual installation for Chrome or Edge

[![Chrome or Edge · Download ZIP](store/art/chrome.svg)](https://github.com/robert-bryson/pronuntia/releases/download/v0.8.1/pronuntia-0.8.1-chromium.zip)

Extract the ZIP to a folder you can keep. Open `chrome://extensions` or `edge://extensions`. Turn on **Developer mode**, select **Load unpacked** and choose the folder that contains `manifest.json`.

### Updates and removal

Manual copies do not update automatically.

- **Firefox** — On the debugging page, select **Remove** before loading another XPI. For a change in the same unpacked folder, select **Reload**. Firefox [removes temporary add-ons on restart](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/).
- **Chrome Web Store** — Chrome installs updates automatically. To uninstall, open `chrome://extensions` and select **Remove** on the Pronuntia card.
- **Chrome or Edge (ZIP)** — Replace the files in the same folder. On the extensions page, select **Reload** on the Pronuntia card. Select **Remove** to uninstall.
- **Userscript** — Disable the extension. In your Firefox userscript manager, create or replace a script with the entire [userscript file](https://github.com/robert-bryson/pronuntia/releases/download/v0.8.1/pronuntia.user.js), including the header. Save and reload. This option supports browser voices only.

Reload iNaturalist after any change. For checksums and older builds, see [GitHub releases](https://github.com/robert-bryson/pronuntia/releases).

</details>

<details>
<summary><b>Playback, keyboard shortcuts and voice comparisons</b></summary>

## Listen to a name

| To do this | Use this control |
| --- | --- |
| Hear the full name | Select the speaker. Use **Enter** or **Space** for keyboard operation. |
| Repeat the full name | Select **Replay**. |
| Hear the full name slowly | Select **Slower** or hold **Shift** while you click the speaker. |
| Practice one word | Select the word in the panel. The full name uses “cross” for ×. |
| Stop playback | Select **Close**. With focus on the speaker or panel, press **Escape** to return to the speaker. |
| Follow the original link | Select the linked name. |

### Choose a voice and speed

1. Open a speaker panel and expand **Voice and speed**.
2. Choose a voice. For browser speech, **Automatic** prefers US English and then another English voice from the selected engine.
3. Set **Default speed** to **Normal** (0.90×), **Slow** (0.62×), or **Custom**. Use the slider or arrow keys to set 0.50× to 1.50× in steps of 0.01×.
4. Select **Preview voice** to hear “California poppy.” Select **Replay** to hear the scientific name again.

Changes apply to the next request. **Slower** and Shift-click cap the speech rate at 0.62×. They keep a lower rate if you selected one. A build with recordings also offers **Speech only** under **Playback**.

If your local voice disappears, the panel shows a warning. **Retry** uses Automatic if another local English voice is available. If two voices have the same name and language, use the identifier in the list to tell them apart.

The extensions save settings on this device. If you select a name before the settings load, Local finishes that request. The next request uses your saved engine.

If the extension cannot verify a saved choice, reopen setup. Check the active engine before you play a name. Select **Local** to turn off remote speech in all tabs.

The userscript supports Local and remote browser voices. It keeps settings in memory. If you go Back to a cached page, the settings return. Reload the page to clear them. Google Cloud TTS, Azure Speech and OpenAI require the extension.

### Compare voices

1. Select a speaker and open **Voice and speed → Compare voices**.
2. Choose one of ten names under **Sample name**. Select **Play sample** once. Wait for the result.
3. Rate what you hear. Choose **Clear**, **Clipped ending**, **Wrong stress**, or **Uncertain**.
4. Change the voice or speed above the comparison. Play the same sample again. To compare engines, enable each one separately.

Each result shows the engine, voice, requested rate, and start delay. The panel keeps the last six completed plays per name on this page. **Clear results** removes all comparisons. **Replay** always plays the name from iNaturalist. Each remote sample uses your selected provider and can incur a charge.

**Start** measures the delay from the playback request to the engine's start signal. For all three cloud services, the extension buffers the whole clip before it starts playback. For OpenAI, **First audio** measures the time from the provider connection attempt to the first audio chunk. Neither measurement includes the time for sound to reach your ears.

</details>

<details>
<summary><b>Optional remote browser and cloud voices</b></summary>

### Choose a speech engine

Open a speaker panel and expand **Voice and speed**. Each engine has its own voice list. The extension remembers your choice across iNaturalist tabs. Switching engines stops the current request. Select **Replay** to hear the name with the new engine.

| Speech engine | What you need | Where the text goes |
| --- | --- | --- |
| **Local · on this device** | An installed English voice | The device |
| **Remote · browser voices** | An English online voice that the browser lists | The selected voice provider |
| **Google Cloud TTS** | A Cloud project with Text-to-Speech enabled and Google authorization | Google Cloud |
| **Microsoft Azure Speech** | A Speech resource key and its region ID | Microsoft Azure |
| **OpenAI · your API key** | An OpenAI API key with billing and model access | OpenAI |

For remote speech, use Firefox 140 or later with the 0.8.1 download. The 0.8.2 build requires Firefox 142 or later. Allow **Website content** when Firefox asks. This permission covers the text you choose to play. You can decline and keep using Local.

#### Browser voices

1. Select **Remote · browser voices**. If the browser lists no remote English voices, your current engine stays active.
2. Read the notice. Select **Allow remote voices**. In the Firefox extension, select **Continue in Firefox** first. Return to iNaturalist after you grant permission.
3. Choose **Remote English voice**. Select **Preview voice** or **Replay**.

If a specific remote voice disappears, select another voice or Local. Pronuntia will not substitute a different remote provider for that voice.

#### Google Cloud TTS, Microsoft Azure Speech, and OpenAI

Use the Firefox or Chromium extension. These services generate speech with AI. **Each playback can incur an API charge**, including a preview, comparison, practice word, or retry. Local and browser voices need no helper.

##### Mac companion for Firefox

The optional Mac app lets Firefox start a process for each cloud request. After setup, you can leave the app window and Terminal closed. No pairing code or Node.js runtime is needed for playback.

1. Use stable Firefox on macOS 13 or later. Download and extract the [Mac source kit](https://github.com/robert-bryson/pronuntia/releases/download/v0.8.1/pronuntia-0.8.1-macos-source.zip). Install Node.js 24 and the Xcode Command Line Tools. In the extracted folder run `node scripts/package-mac.ts`. The local app in `dist/macos/` has an ad hoc signature and no Apple notarization.
2. Copy **Pronuntia Companion.app** to Applications. Open that copy and select **Connect to Firefox**. If you move the app, reopen it at the new location and connect again.
3. Add the provider you want in the app. For OpenAI, enter your API key. For Azure, enter the resource key and region. For Google, follow the [desktop sign-in steps](docs/RELEASE.md#mac-companion-for-firefox). You can use **Test** to check the saved account online.
4. On iNaturalist, select **Voice and speed → Speech engine**. Choose the provider and open its setup page. Select **Mac companion → Use Mac companion**. Grant native messaging and **Website content** if prompted.
5. Select **Check companion** for a local check or **Check provider** for an online voice check. Neither requests audio. Return to the name and select **Replay**.

**Reset** returns to Local. **Disconnect** removes the Firefox registration. Both keep your credentials. To delete one, select the provider in the Mac app and select **Remove**.

If you reconnect the app, move it or replace an account, select **Use Mac companion** again in Firefox. If the app cannot read a credential, unlock your default keychain and select **Retry**. See [update and removal](docs/RELEASE.md#update-or-remove-the-mac-app). The [test log](docs/TESTED.md) lists the installation checks still open for this preview.

##### Terminal helper for Firefox and Chromium

Download the [terminal helper](https://github.com/robert-bryson/pronuntia/releases/download/v0.8.1/pronuntia-speech.mjs) and use Node.js 24 or later. In Firefox on macOS, choose **Terminal helper** in the setup tab.

1. Choose the providers you want to enable. Start **one** helper in an interactive terminal. For Google and Azure together, run `node pronuntia-speech.mjs google azure` in the release folder or `npm run speech -- google azure` from source. Omit a provider you do not use. Add `openai` to enable all three.
2. Enter the credentials for each provider in the terminal. The helper hides keys and tokens. Leave the terminal open. Do not redirect its output.
3. In **Voice and speed → Speech engine**, choose the service and select its setup button. Check **Cloud provider** in the extension tab.
4. Paste only the **24-character pairing code** from the terminal. Select **Pair and use** for that provider. Allow **Website content** if Firefox asks.
5. Select **Check helper** to verify the local pairing. **Check provider** contacts the selected service to check the voice. Neither check sends a name or requests speech. A successful check cannot confirm playback or your remaining credit.
6. Return to iNaturalist. Choose a voice. Select **Replay** to hear the name or **Preview voice** for “California poppy.”

The helper accepts one of each provider name. The extension uses one provider at a time. Pair again after you switch providers, reload the extension, or restart the browser or helper. Use the same code while the same helper runs. Press **Ctrl+C** to stop it.

###### Google Cloud TTS

[Enable Cloud Text-to-Speech and billing](https://docs.cloud.google.com/text-to-speech/docs/get-started) for your project. Use the project ID and a [Google OAuth access token](https://docs.cloud.google.com/text-to-speech/docs/authentication). If you already use an authenticated Google Cloud CLI, replace `your-project-id` and run this in the source folder.

```sh
GOOGLE_CLOUD_PROJECT="your-project-id" GOOGLE_ACCESS_TOKEN="$(gcloud auth print-access-token)" npm run speech -- google
```

The helper does not renew the token. When it expires, stop the helper, run the command again and pair with the new code. The extension offers [Chirp 3 HD](https://docs.cloud.google.com/text-to-speech/docs/chirp3-hd) voices Kore, Charon, Puck and Aoede.

###### Microsoft Azure Speech

Run `npm run speech -- azure`. Enter the [region ID](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/regions) of your public Azure Speech resource, such as `westus2`, then its [resource key](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/rest-text-to-speech). The helper also accepts `AZURE_SPEECH_REGION` and `AZURE_SPEECH_KEY`. Choose Jenny, Guy, Aria or Davis. **Check provider** checks the voice list in that region.

###### OpenAI

Run `npm run speech -- openai` or `npm run openai`. Enter your [OpenAI API key](https://platform.openai.com/api-keys) at the hidden prompt or use an existing `OPENAI_API_KEY`. The helper uses [GPT-Realtime-2.1 mini](https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini). See the [test log](docs/TESTED.md) for the limits of the provider tests.

**Reuse OpenAI audio** is off by default. Enable it to replay the same text with the same voice and speed from memory. **Cached** means the extension used a saved clip. It checked the Mac app or terminal helper locally. It sent no new request to OpenAI. A different speed, a new pairing, or an expired clip can cause a new charge. See [limits and clearing](PRIVACY.md#optional-openai-audio-reuse).

**Local · on this device** turns off remote speech. **Reset** also clears saved voice choices and restores Normal speed. Firefox can retain the optional permission. You can revoke it separately in `about:addons`.

</details>

<details>
<summary><b>Troubleshoot speech and connections</b></summary>

### If you hear a click at the end

Pronuntia uses 80% volume for speech and leaves your device volume unchanged. The browser controls how local and remote browser speech ends. For cloud audio, Pronuntia fades in for up to 5 ms and out for up to 25 ms. It allows 40 ms of silence before it closes the audio output.

If a click remains in Firefox on macOS, compare **Preview voice** with **Replay**. A click after both can match [a macOS speech issue that Mozilla tracks](https://bugzilla.mozilla.org/show_bug.cgi?id=2057741). The click can persist at a lower speech volume.

### If you hear no sound

- If the panel shows **Waiting for voices**, leave it open. **Retry** becomes available when the browser reports voices or after seven seconds.
- If the browser has no local English voice, install or enable one on your device.
- If a cloud engine is disconnected, open its setup tab. Check the service and connection method. Run **Check companion** or **Check helper**, then **Check provider**. See [developer diagnostics](CONTRIBUTING.md#check-a-provider-connection) for terminal checks.
- For a provider error, follow the message before trying again. **Retry** repeats the failed text and speed with the selected voice. If playback starts and stalls for 90 seconds, the panel offers Retry. Pronuntia never retries a cloud request automatically.

The [privacy notice](PRIVACY.md) explains voice selection, page access, and cancellation.

</details>

<details>
<summary><b>Build from source, test or contribute</b></summary>

## Build from source

The current source targets Firefox 142 or later and desktop Chromium browsers. Install Node.js 24 and npm. Run these commands in the project folder. Each build replaces `dist/`.

```sh
npm ci --ignore-scripts
npm run build
```

In Firefox, follow the [temporary installation steps](#install) and select `dist/firefox/manifest.json`. In Chrome or Edge, follow the [manual installation steps](#using-pronuntia) and load the `dist/chromium/` folder. To try five names without an installation, open the [local userscript demo](fixtures/demo.html) after building.

## Compare pronunciations offline

Run `npm run listen`. Open `local/listening.html` to compare scientific spellings with experimental speech text for ten names. Start with California poppy. See the [trial instructions](CONTRIBUTING.md#compare-two-pronunciations) before recording results. The page and its proposals stay outside the distributed builds.

## How Pronuntia selects a reading

The [page adapter](src/inat/extract.ts) reads visible scientific labels in supported taxon elements. It skips hidden content, editable fields, placeholders, and incomplete names. It keeps accents, epithets, hyphens, and hybrid signs. It removes rank markers from speech.

A same-origin taxon link or a taxon wrapper can supply the taxon ID. Only the taxon heading can use the page URL. An observation ID cannot select a reading. The [observer](src/inat/observe.ts) checks updated labels once per frame and preserves the original links.

The [resolver](src/core/resolve.ts) checks the spelling, ID, and any known rank. Without an ID, a unique name and rank must explicitly permit a match. If the evidence conflicts, Pronuntia reads the displayed name without a guide.

The [compiler](scripts/catalog.ts) excludes drafts and editorial notes. The current build contains no reviewed readings or recordings. The userscript always uses speech. The [controller](src/audio/controller.ts) ignores old playback events and controls retries.

## Test and package

Run the following commands after you install the dependencies.

```sh
npm run validate
npm run typecheck
npm run test:coverage
npx --no-install playwright install chromium firefox
npm run test:browser
npm run package
```

- `npm test` runs the same Node tests without the coverage report. The [test log](docs/TESTED.md) explains the coverage limits.
- `npm run test:browser` builds the project and tests local pages. You can also open the [500-card test](fixtures/performance.html) after a build.
- `npm run package` checks types, builds the files, runs `web-ext lint`, and verifies both archives. The release files and SHA-256 checksums are in `dist/release/`.
- `npm run prepare:firefox` includes the package step. It also makes a [Firefox source archive](docs/FIREFOX-BUILD.md) and verifies that it reproduces the unsigned extension. The separate files in `dist/signing/` stay local.
- `npm run prepare:stores` adds verified Firefox and Chrome [submission files](store/README.md). It uploads nothing.

On macOS, run `npm run test:mac` for the Swift tests. Run `npm run package:mac` last. Each browser build replaces `dist/`. See the [macOS test and signing instructions](CONTRIBUTING.md#test-the-mac-companion).

After a rebuild, reload the extension or replace the userscript. Then reload the iNaturalist page.

## Project documents

- [Store submissions and screenshots](store/README.md)
- [Implementation roadmap and future features](docs/ROADMAP.md)
- [0.8.0 plan for Firefox and macOS Keychain](docs/PLAN-0.8.0.md)
- [Contribution and rollback instructions](CONTRIBUTING.md)
- [Source and media credits](CREDITS.md)
- [Source build notes](docs/RELEASE.md)
- [Review findings](docs/REVIEW.md)

</details>

Pronuntia is independent of iNaturalist. The [MIT license](LICENSE) covers project code. Third-party sources and recordings have separate terms.
