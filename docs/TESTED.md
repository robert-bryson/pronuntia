# Test log for 0.1.0

December 14, 2026 · macOS 27.2.1 on Apple silicon · Node 24.22.3

| Target | What ran | Result |
| --- | --- | --- |
| Public iNaturalist, signed out | Inspected visible markup on the [poppy page](https://www.inaturalist.org/taxa/48225-Eschscholzia-californica), a linked observation and [Explore](https://www.inaturalist.org/observations) | Heading used a span, observation used a taxon link, Explore used observation links and nested hidden rank labels. Added synthetic regression cases. |
| In-app desktop browser, local fixtures | Loaded the built Chromium content script and userscript as page scripts. Checked the 320 px layout, normal and slow playback events, keyboard activation, Escape, focus, renamed labels and removal. The demo played the monarch name through Space and retained five speakers after back navigation. | Passed. The first local English voice listed was Samantha. |
| Firefox 162.0 desktop, local fixture | Loaded the generated userscript directly in a temporary tab. Activated California poppy and genus practice. | Playback reported start and finish. Escape restored focus. Samantha led the local English voice list. |
| Firefox 162.0 desktop, live site | Loaded the unchanged unpacked 0.1.0 extension from `dist/chromium` in Firefox. Tested California poppy, a public observation, Similar Species and Explore. | Full-name audio confirmed. Controls, links and dynamic results worked. Escape was intermittent. See the live test below. |
| [Performance fixture](../fixtures/performance.html) | In-app desktop browser, 500 labels, 100 replacements of one card | 500 speakers remained, no orphan buttons on detached cards, zero further document selector scans. The 95th percentile was 0.30 ms on the first pass and 0.20 ms after card cleanup fixes, against a 16 ms target. |
| Playwright 1.65.2 | Bundled Chromium 159.0.8154.6 with unpacked MV3 and Firefox 159.0 with direct userscript injection | The macOS execution sandbox aborted both browser processes before the test pages loaded. The suite remains enabled in CI. |
| Installed Chromium, Edge or Firefox userscript manager | Persistent installation, offline listening, navigation and rollback | Pending. No permanent installation was made. |
| Identify, alternate Explore layouts, localized pages and Firefox for Android | Device and account coverage | Pending. No store builds or native apps. |

The benchmark measures the add-on's frame callback, excluding the wait for a frame and subsequent painting. The test checks removed DOM controls. It does not measure heap retention. Actual layout, page styles and device speed can affect timings. The fixtures are synthetic. No saved observation data is used.

## Live Firefox test, December 14, 2026

Tested commit `a81422d` on macOS 27.2.1 with Firefox 162.0. The unpacked files matched the source rebuild and release ZIP byte for byte. The command-line test profile failed to launch. Firefox's [temporary add-on loader](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) accepted the original manifest without edits.

- **California poppy.** The [species page](https://www.inaturalist.org/taxa/48225-Eschscholzia-californica) had zero speakers before loading the extension and a single speaker beside the scientific heading after reload. Listening confirmed that only *Eschscholzia californica* was spoken. The address stayed unchanged. The panel labeled playback as a synthesized estimate. Slower, Shift-click and separate genus and epithet practice all reached Finished. The panel did not expose the voice name. Stress and pronunciation accuracy still need expert review.
- **Observation and navigation.** Playing the linked heading kept the observation URL. Replay, Enter, Space and Close worked. Clicking the original scientific name opened the correct species page. Back and Forward restored the expected speakers without a stale panel.
- **Dynamic labels.** Similar Species added speakers without duplicating the main one. [Explore](https://www.inaturalist.org/observations) showed 23 speakers and one unknown card. Scrolling increased those counts to 46 and two. Unknown labels had no speaker. *Ardea herodias* and a newly loaded *Chloropinae* both reached Finished without navigating.
- **Keyboard follow-up.** Escape usually closed the panel and returned focus to its speaker, including during playback. On an observation and on Explore the panel was still present after an initial Escape. A second press closed it on Explore and a later card worked on the first press. Retest with a physical keyboard to distinguish browser focus or automation timing from a reproducible add-on issue.
- **Cleanup.** Removed the temporary add-on. Firefox showed zero temporary extensions, and reloading the original page removed all speakers.

**Distribution check.** `web-ext lint` 10.10.0 reported one missing Gecko ID error and one missing data-collection declaration warning on the Chromium manifest. A separate lint-only copy with a test ID and `data_collection_permissions.required` set to `["none"]` passed. The live test used the unmodified package. See [Mozilla's manifest guidance](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/browser_specific_settings) before distributing a Firefox extension.

## Before tagging a public version

- Run the full README sequence in a clean checkout. Confirm checksums and compare the root manifest with the source package version.
- Install the extracted ZIP in a test Chromium profile and install the userscript with a real Firefox manager. Keep other versions disabled. Follow the [Playwright extension guidance](https://playwright.dev/docs/chrome-extensions) for automated tests.
- Test a species, a public observation, grid replacements, hidden names becoming visible, duplicated names, alternate name ordering, Enter, Space, Shift-click, Escape, touch, 200% zoom, reload, back and forward. Click the original anchor. Verify the add-on makes no unexpected requests.
- Repeat after disconnecting from the network. Verify a missing voice, delayed voices, and Retry. Test the previous release to confirm rollback.
- Compare each name below on two systems with identified local voices and documented sources. Log the browser, OS, voice, convention, supporting link and verdict. An audio start event does not establish pronunciation quality.

| Scientific name | Listening focus | Two-voice review |
| --- | --- | --- |
| Eschscholzia californica | California poppy, genus stress | Pending |
| Salvia apiana | White sage | Pending |
| Quercus agrifolia | Coast live oak | Pending |
| Arctostaphylos pungens | Manzanita | Pending |
| Adenostoma fasciculatum | Chamise | Pending |
| Ardea herodias | Bird | Pending |
| Amanita muscaria | Fungus | Pending |
| Danaus plexippus | Insect | Pending |
| Quercus agrifolia var. oxyadenia | Variety and three-word practice | Pending |
| Quercus × alvordiana | Hybrid sign | Pending |
