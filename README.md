# Pronuntia

Pronuntia adds a speaker beside scientific names on iNaturalist. Use it on a taxon page, an observation, or an Explore card. **The pronunciation is an estimate.**

**Pronuntia 0.6.0 uses Local by default.** It uses an installed English voice. You need no account, key, or helper. This preview has no automatic updates. Enable only one copy at a time.

To hear two voices read the same name, open **Voice and speed → Compare voices**. Start with California poppy. You can [adjust the speed and compare results](#compare-voices).

To try an online voice, open **Voice and speed → Speech engine**. Each remote engine needs your consent. See [setup](#choose-a-speech-engine), [privacy](PRIVACY.md), and the [test log](docs/TESTED.md).

## Get the files

If you have the release files, follow the [installation or update instructions](docs/RELEASE.md#install-or-update-one-copy). An update keeps compatible settings, including an engine you enabled in 0.5. If you use OpenAI, restart the helper with the new version and pair it again.

To build from source, install Node.js 24 and npm. Keep a copy of the previous release outside `dist/`. Each build replaces that folder.

Run these commands in the project folder.

```sh
npm ci --ignore-scripts
npm run build
```

To try the build without installing it, open the [listening demo](fixtures/demo.html). The demo uses the userscript and five sample names.

## Load the temporary Firefox extension

1. Open `about:debugging#/runtime/this-firefox` in Firefox.
2. Select **Load Temporary Add-on…**.
3. Select `dist/firefox/manifest.json` or the unsigned Firefox XPI from the release.
4. Open or reload [California poppy](https://www.inaturalist.org/taxa/48225-Eschscholzia-californica).
5. Select the speaker beside *Eschscholzia californica*.

To remove the extension, select **Remove** on the debugging page. Firefox also removes [temporary extensions](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) when you restart it. This preview has no signed installer.

If you already loaded the unpacked extension from this project, rebuild it and select **Reload** on its debugging card. Then reload your iNaturalist tabs. If you loaded an XPI, remove the old temporary copy and load the new file.

## Load the Chrome or Edge extension

1. Use `dist/chromium` or extract the Chromium ZIP into a permanent folder.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge.
3. Enable **Developer mode**.
4. Select **Load unpacked**.
5. Select the folder that contains `manifest.json`.
6. Reload the iNaturalist page.

## Use a Firefox userscript manager

1. Disable any earlier copy of Pronuntia.
2. Create a script in your userscript manager.
3. Replace the editor contents with the complete `pronuntia.user.js` file, including its header.
4. Save the script.
5. Reload the iNaturalist page.

The build writes this file to `dist/`. A release includes a separate copy. See the [test log](docs/TESTED.md) for the installation checks that remain open.

## Listen to a name

| To do this | Use this control |
| --- | --- |
| Hear the full name | Select the speaker. Use **Enter** or **Space** for keyboard operation. |
| Repeat the full name | Select **Replay**. |
| Hear the full name slowly | Select **Slower** or hold **Shift** while you click the speaker. |
| Practice one word | Select the word in the panel. The full name uses “cross” for ×. |
| Stop playback | Select **Close**. With focus on the speaker or panel, press **Escape** to return to the speaker. |
| Follow the original link | Select the linked name. |

### Choose a speech engine

Open a speaker panel and expand **Voice and speed**. Each engine has its own voice list. The extension remembers your choice across iNaturalist tabs. Switching engines stops the current request. Select **Replay** to hear the name with the new engine.

| Speech engine | What you need | Where the text goes |
| --- | --- | --- |
| **Local · on this device** | An installed English voice | The device |
| **Remote · browser voices** | An English online voice that the browser lists | The selected voice provider |
| **OpenAI · your API key** | Firefox or Chromium extension, Node.js 24 or later, and an OpenAI API account with billing and model access | A helper on your computer sends the speech text to OpenAI |

The Firefox extension needs Firefox 140 or later on desktop for remote speech. Allow **Website content** when Firefox asks. This permission covers the text you choose to play. You can decline and keep using Local.

#### Browser voices

1. Select **Remote · browser voices**. If the browser lists no remote English voices, your current engine stays active.
2. Read the notice. Select **Allow remote voices**. In the Firefox extension, select **Continue in Firefox** first. Return to iNaturalist after you grant permission.
3. Choose **Remote English voice**. Select **Preview voice** or **Replay**.

If a specific remote voice disappears, select another voice or Local. Pronuntia will not substitute a different remote provider for that voice.

#### OpenAI

The voice is AI-generated. **Each request can incur an API charge**, including a preview, repeat, practice word, or retry. Pairing alone makes no OpenAI request.

1. In a terminal, run `node pronuntia-openai.mjs` in the release folder. For a source build, run `npm run openai` in the project folder. The helper stops if you redirect its output.
2. Enter your [OpenAI API key](https://platform.openai.com/api-keys) at the hidden prompt. If you set `OPENAI_API_KEY`, the helper uses that value. Keep the terminal open. Keep the key out of browser fields, chat, and project files.
3. On iNaturalist, select **OpenAI · your API key** and then **OpenAI setup**.
4. In the extension tab, enter only the 24-character **pairing code** from the terminal. Select **Pair and use OpenAI**. Wait for confirmation.
5. Return to iNaturalist. Select an **OpenAI voice** such as Marin or Cedar. Select **Replay**.

The helper uses [GPT-Realtime-2.1 mini](https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini). Press **Ctrl+C** in the terminal to stop it. The [live checks for this preview](docs/TESTED.md) returned no audio. Real provider playback remains unverified.

**Reuse OpenAI audio** is off by default. Enable it to replay the same text with the same voice and speed from memory. **Cached** means the extension used a saved clip and made no new API request. A different speed, a new pairing, or an expired clip can cause a new charge. See [limits and clearing](PRIVACY.md#optional-openai-audio-reuse).

Pair again after a browser or helper restart, an extension reload, or a switch away from OpenAI. If setup fails, check the engine in your other tabs. To try again, use the code in the open terminal.

**Local · on this device** turns off remote speech. **Reset** also clears saved voice choices and restores Normal speed. Firefox can retain the optional permission. You can revoke it separately in `about:addons`.

### Choose a voice and speed

1. Open a speaker panel and expand **Voice and speed**.
2. Choose a voice. For browser speech, **Automatic** prefers US English and then another English voice from the selected engine.
3. Set **Default speed** to **Normal** (0.90×), **Slow** (0.62×), or **Custom**. Use the slider or arrow keys to set 0.50× to 1.50× in steps of 0.01×.
4. Select **Preview voice** to hear “California poppy.” Select **Replay** to hear the scientific name again.

Changes apply to the next request. **Slower** and Shift-click cap the speech rate at 0.62×. They keep a lower rate if you selected one. A build with recordings also offers **Speech only** under **Playback**.

If your local voice disappears, the panel shows a warning. **Retry** uses Automatic if another local English voice is available. If two voices have the same name and language, use the identifier in the list to tell them apart.

The extensions save each setting on this device. If you click before settings load, Local finishes that request. The next request uses your saved engine. If a save fails, check your settings after a reload. A failed remote opt-in cannot start remote playback.

The userscript supports Local and remote browser voices. It keeps settings in memory. If you go Back to a cached page, the settings return. Reload the page to clear them. OpenAI requires the private extension page and background script.

### Compare voices

1. Select a speaker and open **Voice and speed → Compare voices**.
2. Choose one of ten names under **Sample name**. Select **Play sample** once. Wait for the result.
3. Rate what you hear. Choose **Clear**, **Clipped ending**, **Wrong stress**, or **Uncertain**.
4. Change the voice or speed above the comparison. Play the same sample again. To compare engines, enable each one separately.

Each result shows the engine, voice, requested rate, and start delay. The panel keeps the last six completed plays per name on this page. **Clear results** removes all comparisons. **Replay** always plays the name from iNaturalist. Each remote sample uses your selected provider and can incur a charge.

**Start** measures the delay from the playback request to the engine's start signal. For OpenAI, the extension buffers the whole clip before it starts playback. **First audio** measures the time from the helper's connection attempt to the first audio chunk. Neither measurement includes the time for sound to reach your ears.

### If you hear a click at the end

Pronuntia uses 80% volume for speech and leaves your device volume unchanged. The browser controls how local and remote browser speech ends. For OpenAI audio, Pronuntia fades in for up to 5 ms and out for up to 25 ms. It allows 40 ms of silence before it closes the audio output.

If a click remains in Firefox on macOS, compare **Preview voice** with **Replay**. A click after both can match [a macOS speech issue that Mozilla tracks](https://bugzilla.mozilla.org/show_bug.cgi?id=2057741). The click can persist at a lower speech volume.

### If you hear no sound

- If the panel shows **Waiting for voices**, leave it open. **Retry** becomes available when the browser reports voices or after seven seconds.
- If the browser has no local English voice, install or enable one on your device.
- If OpenAI is disconnected, open **OpenAI setup → Check helper**. This checks only the local pairing. It sends no text to OpenAI. See [developer diagnostics](CONTRIBUTING.md#check-an-openai-session) to test the connection to OpenAI.
- For a provider error, follow the message before trying again. **Retry** repeats the failed text and speed with the selected voice. If playback starts and stalls for 90 seconds, the panel offers Retry. Pronuntia never retries an OpenAI request automatically.

The [privacy notice](PRIVACY.md) explains voice selection, page access, and cancellation.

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

After a rebuild, reload the extension or replace the userscript. Then reload the iNaturalist page.

## Project documents

- [Implementation roadmap and future features](docs/ROADMAP.md)
- [Contribution and rollback instructions](CONTRIBUTING.md)
- [Source and media credits](CREDITS.md)
- [Release notes](docs/RELEASE.md)
- [Review findings](docs/REVIEW.md)

Pronuntia is independent of iNaturalist. The [MIT license](LICENSE) covers project code. Third-party sources and recordings have separate terms.
