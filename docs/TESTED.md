# Pronuntia test log

## 0.1.2 desktop preview

December 14, 2026. The test computer ran macOS 27.2.1 on Apple silicon. The command-line tests used Node.js 24.22.3.

| Check | Result |
| --- | --- |
| Catalog | Passed. The build includes no reviewed records or recordings. Audio tests used a synthetic WAV file. |
| TypeScript and Node tests | Type checking passed. All 128 tests passed, including 30 page examples and 16 lookup cases. |
| Firefox package | `web-ext lint` 10.10.0 reported zero errors, warnings, and notices. The build verified the extracted ZIP and XPI against their input files. |
| Repeat build | Passed. A fresh export of the Git tree with a clean dependency installation produced byte-identical build files. All eight release checksums passed. |
| In-app desktop browser, synthetic pages | Passed. The generated Firefox content script ran as a page script. Enter opened California poppy and focused Replay. Playback reported Finished. A separate site control received both Escape events and kept focus. Escape on Replay closed the panel and returned focus to the speaker. |
| In-app desktop browser, grid | Passed. Opening a disclosure added the *Ardea herodias* speaker. Shift-click started slow playback. Closing the disclosure removed the control and panel. |
| In-app desktop browser, generated userscript | Passed. After 100 card replacements, 500 speakers remained. Removed cards had zero speakers. The counter found zero full scans. The 95th percentile was 0.20 ms per update. |
| Playwright 1.65.2 | Blocked. Chromium and Firefox exited with `SIGABRT` at launch in the macOS sandbox. A repeat run with the matching Firefox 159 binary produced the same result. None of the three tests reached a page. They remain enabled in CI. |
| Installed extensions and userscript manager | Pending for this build. No live iNaturalist installation or pronunciation quality test was part of this run. |

### Coverage

Run `npm run test:coverage` to repeat the Node tests with coverage. Both runs used the same Node version and source filters.

| Revision | Tests passed | Lines | Branches | Functions |
| --- | ---: | ---: | ---: | ---: |
| `ad8fb9a` | 99 | 96.83% | 94.23% | 92.59% |
| 0.1.2 | 128 | 100.00% | 97.24% | 100.00% |

Node measures TypeScript modules that the tests import directly from `src/` and `scripts/`. The new tests also import the browser audio adapter. For the original eight modules alone, branch coverage rose from 94.23% to 97.14%.

Node does not attribute the bundled UI, observer, and startup code to their original files. The report also excludes separate build commands. These percentages apply only to the measured modules.

### Performance method

Run `npm run build`. Open `fixtures/performance.html` from the project folder. The test checks the document, root element, and body for new `querySelectorAll` scans. It changes a body class before it times 100 card replacements.

The target is a 95th percentile below 16 ms. The timer covers the add-on frame callback. It excludes the wait for the frame, observer work before the frame, and subsequent painting. The test checks detached controls in the page structure. It does not measure heap retention.

## Earlier results

### 0.1.1 live Firefox test

On December 14, 2026, Firefox 162.0 on macOS 27.2.1 loaded the temporary Firefox extension from `20e0a17`. This test preceded the project rename. Firefox displayed Gecko ID `{67bd5ebf-5943-4784-84fe-b77d8578a0ab}`.

Each trial began with a visible panel. One Escape closed it, restored speaker focus, and kept the URL unchanged. All 21 trials passed. Each page passed after navigation and again after reload.

| Live page | First Escape | Other checks |
| --- | ---: | --- |
| [California poppy](https://www.inaturalist.org/taxa/48225-Eschscholzia-californica) | 8/8 | One heading speaker. Click, Enter, Space, Replay, Shift-click, epithet practice, and switching tabs and windows. |
| Public observation | 6/6 | Repeated labels, keyboard input, Slower, Shift-click, genus practice, and the original link back to the taxon. |
| [Explore](https://www.inaturalist.org/observations) | 7/7 | Scrolling increased the count from 24 to 45 speakers. Tests included *Aceria cephalonea* and *Dolichotis patagonum*. |

Firefox sometimes exposed two empty document carets. A shortcut could remove one caret and consume both Escape events. Version 0.1.1 combined only empty body carets when opening the panel. It preserved selected text and editor carets.

| Simulated Escape delivery | 0.1.0 | 0.1.1 |
| --- | ---: | ---: |
| Ordinary key press and release | 25/25 | 25/25 |
| Window listener cancelled the press | 0/25 | 25/25 |
| Document listener stopped propagation | 0/25 | 25/25 |
| Only a release arrived | 0/25 | 25/25 |

After removal, Firefox showed zero temporary extensions. The reloaded poppy page had zero speakers. A clean checkout reproduced the tested Firefox files and unsigned XPI. The trials used automated desktop input and visible status messages.

### 0.1.0 live and local tests

On December 14, 2026, Firefox 162.0 temporarily loaded the Chromium files from `a81422d`. The test covered California poppy, a public observation, Similar Species, and Explore. Full-name audio, slow playback, practice, navigation, and new cards worked. Escape was intermittent. The Chromium manifest lacked the Firefox ID and data declaration.

The in-app desktop browser tested the 320 px layout, changed labels, back navigation, and the five-name demo. The 500-card test reported 0.30 ms and 0.20 ms at the 95th percentile. Firefox also ran the userscript directly. Both browsers listed Samantha first among local English voices. The temporary extension was removed.

## Checks before a public release

1. Run all project checks in a clean checkout. Compare the package and manifest versions.
2. Verify the release checksums.
3. Load the extracted ZIP in a Chromium test profile.
4. Load the unsigned XPI temporarily in desktop Firefox.
5. Install the userscript through a Firefox userscript manager. Enable only one build at a time.
6. Test a taxon page, a public observation, and a changing Explore grid for each build.
7. Check repeated names, hidden names, removed cards, both name orders, and repeated script injection.
8. Use Enter, Space, Shift-click, and Escape with a physical keyboard. Check the first Escape during and after playback.
9. Check touch controls, narrow screens, and 200% zoom.
10. Follow the original link. Check reload, Back, and Forward.
11. Check for unexpected network requests. Disconnect after the page loads. Repeat playback offline.
12. Check delayed voices, missing voices, and Retry.
13. Restore the previous release. Verify that it works.
14. Record each browser, operating system, and result.

Edge, Identify, alternate Explore layouts, localized pages, and Firefox for Android still need separate checks. This preview has no signed store build.

## Listening review

Compare each name with a documented source on two systems. Record the browser, operating system, voice, convention, source link, and verdict for each trial. A playback event cannot establish correct stress.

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
