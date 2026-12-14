# Pronuntia

Pronuntia adds a speaker next to scientific names on iNaturalist taxon pages, observations and Explore cards. The 0.1.1 personal build works without an account, API key or server. It uses a local English speech voice. Pronunciations are estimates.

## Try it

Open [the listening demo](fixtures/demo.html) in a browser with the build present. It loads the same content script as the Chromium extension. Five names work offline and require no extension installation. After cloning the repository, build once using the commands below.

### Chrome or Edge

1. Keep `dist/chromium` in a permanent location or extract the Chromium ZIP into one.
2. Open `chrome://extensions` or `edge://extensions` and turn on Developer mode.
3. Choose **Load unpacked** and select the folder containing `manifest.json`.
4. Refresh [California poppy](https://www.inaturalist.org/taxa/48225-Eschscholzia-californica). Select the speaker next to *Eschscholzia californica*.

### Firefox extension

1. Open `about:debugging#/runtime/this-firefox` in desktop Firefox.
2. Choose **Load Temporary Add-on…** and select `dist/firefox/manifest.json` or the unsigned Firefox XPI from `dist/release/`.
3. Refresh [California poppy](https://www.inaturalist.org/taxa/48225-Eschscholzia-californica). Activate the speaker, press Escape once, then press Enter to play again.
4. Choose **Remove** on the extension's debugging card when finished. Firefox also removes [temporary add-ons](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) at restart.

### Firefox userscript alternative

In a userscript manager such as Violentmonkey, create a script, replace the entire editor contents with `dist/pronuntia.user.js`, save and reload the site. Keep the metadata header. Only enable one copy at a time. Disable the earlier prototype if present. See [tested targets](docs/TESTED.md) for installation coverage.

## Listen and practice

- Click or tap a speaker for the full name. Shift-click or choose **Slower** for slower playback.
- **Replay** repeats the whole name. Each practice button speaks one word. The hybrid sign is spoken as “cross”.
- Enter and Space activate controls. Escape stops playback, closes the panel and returns focus to the speaker. You can still follow the original taxon link.
- If voices are loading, leave the panel open. **Retry** becomes available when voices arrive. Install or enable an offline English voice if none is available. The browser's local US English voice takes priority, then another local English voice.

The script runs on the two HTTPS iNaturalist hosts with and without `www`. It skips subframes, the forum, other domains, editable areas, hidden names, incomplete names and arbitrary notes. It cannot modify native apps. [Privacy and voice behavior](PRIVACY.md) explains what the add-on reads and how cancellation works.

## Develop

Use Node 24 and npm. Run these from the repository root.

```sh
npm ci --ignore-scripts
npm run validate
npm run typecheck
npm test
npm run build
npm run lint:firefox
npx --no-install playwright install chromium firefox
npm run test:browser
npm run package
```

The build replaces the generated `dist/` folder. Store the previous release elsewhere before rebuilding. During development, load `dist/chromium` or `dist/firefox/manifest.json`, then reload the extension and refresh the site after each rebuild. Replace the userscript manually after a change. There are no automatic updates.

`npm run package` builds both extensions, checks the Firefox files with Mozilla's `web-ext lint` and verifies the contents of both archives. Find the Chromium ZIP, unsigned Firefox XPI, userscript, notices, test log and SHA-256 checksums in `dist/release/`.

### How matching works

The [page adapter](src/inat/extract.ts) reads only scoped scientific labels. It preserves the spelling, all epithets, accents and hybrid signs, but removes the displayed rank marker from speech. It takes a taxon ID from a same-origin taxon link or wrapper, or from the URL for the taxon heading. Observation IDs have no role in catalog lookup. A batched observer reconciles changed labels without replacing their original links.

The [resolver](src/core/resolve.ts) requires exact spelling and ID plus any known rank. With no ID, a unique spelling and rank must explicitly permit name-only selection. Conflicting evidence means raw speech. The [catalog compiler](scripts/catalog.ts) strips drafts, notes and review metadata from the generated indexes. The current poppy draft is an example for editors. No approved reading or recording is included in this build.

The [controller](src/audio/controller.ts) gives each request an owner, ignores stale events and handles delayed voices, timeouts and one fallback from eligible media. The [practice panel](src/ui/panel.ts) lives in a shadow root. All three builds use the same TypeScript entry point. The userscript never gets recordings.

## Maintain and release

Read [the contribution workflow](CONTRIBUTING.md), [media credits](CREDITS.md), [release notes](docs/RELEASE.md) and [test log](docs/TESTED.md). Run the [500-card benchmark](fixtures/performance.html) in a browser after building. For selector changes, compare the current [SplitTaxon component](https://github.com/inaturalist/inaturalist/blob/main/app/webpack/shared/components/split_taxon.jsx) with a new minimal synthetic fixture.

The repository includes read-only checks for pull requests. A matching version tag triggers checks and a GitHub release when the repository is hosted on GitHub. No browser store submission or signing is configured.

Project-owned code uses the [MIT license](LICENSE). Third-party reference pages and future recordings retain their own terms. This is an independent project.
