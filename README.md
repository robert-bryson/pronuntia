# Pronuntia

Pronuntia adds a speaker beside scientific names on iNaturalist. Use it on a taxon page, an observation, or an Explore card. A local English voice reads the name. **The pronunciation is an estimate.**

You need a desktop browser and a local English voice. You can use Pronuntia without an account or an API key. Enable only one copy at a time.

**0.4.2 is a local preview.** In Explore List, the speaker follows the last word of the scientific name. A long name can wrap to a second line. The speaker stays beside it. See the [test log](docs/TESTED.md) for the browser checks.

## Get the files

If you have the release files, go to the instructions for your browser.

To build from source, install Node.js 24 and npm. Keep a copy of the previous release outside `dist/`. Each build replaces that folder.

Run these commands in the project folder.

```sh
npm ci --ignore-scripts
npm run build
```

To try the build without installing it, open the [listening demo](fixtures/demo.html). The demo uses the Chromium content script and five sample names.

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

### Choose a voice and speed

1. Open a speaker panel and expand **Voice and speed**.
2. Choose a local English voice. **Automatic** prefers US English and then another local English voice.
3. Choose **Normal** or **Slow** for the default speed.
4. Select **Preview voice** to hear “California poppy.” Select **Replay** to hear the scientific name again.

Changes apply to the next request. **Reset** restores Automatic and Normal. A build with recordings also offers **Speech only** under **Playback**.

If a voice disappears, the panel shows a warning. **Retry** uses Automatic if another local English voice is available. If two voices have the same name and language, use the identifier in the list to tell them apart.

The extensions save each setting on the device. You can play a name while settings load. The first request uses the available settings. A change to the speed keeps your saved voice. If a save fails, your change still works on the current page.

The userscript keeps settings in memory. If you go Back to a cached page, the settings return. Reload the page to clear them.

### If you hear a click at the end

Pronuntia requests 80% volume for each spoken name, practice word, and voice preview. This setting leaves your device volume unchanged. The browser controls how the sound ends.

If a click remains in Firefox on macOS, compare **Preview voice** with **Replay**. A click after both can match [a macOS speech issue that Mozilla tracks](https://bugzilla.mozilla.org/show_bug.cgi?id=2057741). The click can persist at a lower speech volume.

### If you hear no sound

- If the panel shows **Waiting for voices**, leave it open. **Retry** becomes available when the browser reports voices or after seven seconds.
- If the browser has no local English voice, install or enable one on your device.
- Select **Retry**. This repeats the last request, including the selected word and speed.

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

After a rebuild, reload the extension or replace the userscript. Then reload the iNaturalist page. The preview has no automatic updates.

## Project documents

- [Implementation roadmap and future features](docs/ROADMAP.md)
- [Contribution and rollback instructions](CONTRIBUTING.md)
- [Source and media credits](CREDITS.md)
- [Release notes](docs/RELEASE.md)
- [Review findings](docs/REVIEW.md)

Pronuntia is independent of iNaturalist. The [MIT license](LICENSE) covers project code. Third-party sources and recordings have separate terms.
