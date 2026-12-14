# Test log

## 0.1.1 · December 14, 2026

### Live Firefox retest

Firefox 162.0 on macOS 27.2.1 loaded `dist/firefox/manifest.json` as a temporary add-on. Firefox displayed the expected Gecko ID `{67bd5ebf-5943-4784-84fe-b77d8578a0ab}`. The final run used the unmodified build from `20e0a17` with all diagnostic indicators removed.

**21 of 21 first presses passed.** Each trial started with a visible panel. After one Escape, the panel was gone, focus had returned to the initiating speaker and the URL was unchanged. Each page passed on its first activation after navigation and again after reload.

| Live page | First Escape | Additional checks |
| --- | ---: | --- |
| [California poppy](https://www.inaturalist.org/taxa/48225-Eschscholzia-californica) | 8/8 | One heading speaker. Click, Enter, Space, Replay, Shift-click, epithet practice and completed playback after switching tabs and windows. |
| Public observation reached from the taxon | 6/6 | Correct speaker among repeated labels. Keyboard, Slower, Shift-click and genus practice. The original scientific name link returned to California poppy. |
| [Explore](https://www.inaturalist.org/observations) | 7/7 | Scrolling increased the speaker count from 24 to 45. Tested *Aceria cephalonea* and the newly loaded *Dolichotis patagonum*, including slow playback and dismissal after playback finished. |

Firefox showed zero temporary extensions after removal. The fully loaded poppy page again had zero speakers. The tests used automated desktop input and the visible playback status. Physical keyboard use, pronunciation accuracy and signed installation remain unverified for this version.

### Why the first press was missed

Capturing Escape earlier and handling a lone key release fixed the simulated failures below. The first click on each newly loaded live page still reproduced the issue. With the speaker focused, Firefox reported two collapsed ranges in the document body as a selection. The first Escape reduced them to one caret. Neither keyboard event reached the panel. The next Escape worked.

Opening the panel now combines multiple empty body carets into one. It checks the range boundaries without reading selected text and leaves nonempty selections and editor carets alone. A regression test reproduces an earlier shortcut handler consuming both events to clear the selection. It failed before the change and passed afterward. The live retest confirmed the fix without changing other add-ons or browser settings.

To repeat the check, load the Firefox build, refresh each page, click a speaker and press Escape once before using any other shortcuts. Check the panel, speaker focus and URL. Repeat after reloading, while speech is playing and after it finishes.

### Build verification

With Node 24.22.3, catalog validation, type checking and all 99 automated tests passed. Mozilla's `web-ext lint` 10.10.0 reported zero errors, warnings or notices on `dist/firefox`. A clean checkout reproduced the Firefox files and unsigned XPI byte for byte. Unpacking the XPI reproduced the entire live-tested Firefox directory. Release checksums passed.

### Escape regression checks

The previous implementation listened on the document and skipped previously cancelled events. A simulated observation exposed three ways to lose Escape. For each row, the test opened the panel 25 times, sent one Escape and checked the panel and speaker expansion state. Counts show how often the panel closed.

| Events delivered | 0.1.0 | 0.1.1 Firefox build |
| --- | ---: | ---: |
| Ordinary keydown and keyup | 25/25 | 25/25 |
| Another window listener cancelled keydown | 0/25 | 25/25 |
| A document listener stopped keydown propagation | 0/25 | 25/25 |
| Only keyup arrived | 0/25 | 25/25 |

The app tests in `tests/app.test.ts` exercise focus on the speaker and inside the panel, cancellation of playback, a second panel opened before key release, real selections, text editing and input method composition.

## 0.1.0 · Previous results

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

### Live Firefox test of 0.1.0, December 14, 2026

Tested commit `a81422d` on macOS 27.2.1 with Firefox 162.0. The unpacked files matched the source rebuild and release ZIP byte for byte. The command-line test profile failed to launch. Firefox's [temporary add-on loader](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) accepted the original manifest without edits.

- **California poppy.** The [species page](https://www.inaturalist.org/taxa/48225-Eschscholzia-californica) had zero speakers before loading the extension and a single speaker beside the scientific heading after reload. Listening confirmed that only *Eschscholzia californica* was spoken. The address stayed unchanged. The panel labeled playback as a synthesized estimate. Slower, Shift-click and separate genus and epithet practice all reached Finished. The panel did not expose the voice name. Stress and pronunciation accuracy still need expert review.
- **Observation and navigation.** Playing the linked heading kept the observation URL. Replay, Enter, Space and Close worked. Clicking the original scientific name opened the correct species page. Back and Forward restored the expected speakers without a stale panel.
- **Dynamic labels.** Similar Species added speakers without duplicating the main one. [Explore](https://www.inaturalist.org/observations) showed 23 speakers and one unknown card. Scrolling increased those counts to 46 and two. Unknown labels had no speaker. *Ardea herodias* and a newly loaded *Chloropinae* both reached Finished without navigating.
- **Keyboard follow-up.** Escape usually closed the panel and returned focus to its speaker, including during playback. On an observation and on Explore the panel was still present after an initial Escape. A second press closed it on Explore and a later card worked on the first press. Retest with a physical keyboard to distinguish browser focus or automation timing from a reproducible add-on issue.
- **Cleanup.** Removed the temporary add-on. Firefox showed zero temporary extensions, and reloading the original page removed all speakers.

**Distribution check.** `web-ext lint` 10.10.0 reported one missing Gecko ID error and one missing data-collection declaration warning on the Chromium manifest. A separate lint-only copy with a test ID and `data_collection_permissions.required` set to `["none"]` passed. The live test used the unmodified package. See [Mozilla's manifest guidance](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/browser_specific_settings) before distributing a Firefox extension.

## Before tagging a public version

- Run the full README sequence in a clean checkout. Confirm checksums and compare the root manifest with the source package version.
- Install the extracted ZIP in a test Chromium profile, load the Firefox XPI temporarily and install the userscript with a real Firefox manager. Keep other versions disabled. Follow the [Playwright extension guidance](https://playwright.dev/docs/chrome-extensions) for automated tests.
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
