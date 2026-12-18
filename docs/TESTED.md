# Pronuntia test log

## 0.8.2 store candidate

December 18, 2026. Local checks used Node.js 24.22.3 and npm 11.21.3 on Apple silicon.

| Check | Result |
| --- | --- |
| Packaging | Firefox lint reported zero errors, warnings and notices. A fresh dependency install in the extracted reviewer source reproduced every file in the unsigned XPI and Chromium ZIP. The release, signing and store checksums passed. |
| Images | The in-app browser ran the built content script on illustrated sample pages with simulated voices and storage. The speaker, slower replay, practice controls, settings and close action worked. We checked three 1280 × 800 screenshots and both Chrome tiles. |
| Review simulator | The local helper accepted simulated Firefox and Chrome extension origins. It rejected a wrong code. It returned distinct tones for the three providers. No provider received a request. |
| Browser launch | In the local sandbox, Playwright Chromium and Firefox exited with `SIGABRT` before navigation. See the [Checks workflow](https://github.com/robert-bryson/pronuntia/actions/workflows/checks.yml) for independent browser runs. |

These checks cannot verify signed installation, provider billing, live remote pronunciation or the sound of each user's local voice. No store submission was made during preparation.

## 0.8.1 local preview

December 16, 2026. Tests ran on Apple silicon with Node.js 24.22.3. The working tree was clean at `4c4306b`. All 279 original Node tests passed. New tests exposed faults in consent, account selection, audio reuse and cancellation.

| Check | Result |
| --- | --- |
| California poppy | The in-app browser ran the generated Firefox scripts on a local page. The fixture simulated browser APIs, permissions, the Mac host and speech. Local and Normal were selected first. After opt-in, **Check provider** reported Marin without requesting audio. With reuse enabled, the second replay checked the companion and showed **Cached**. It sent no name. Reset restored Local. Replay made no further host request. Escape returned focus to the speaker. |
| Cross-tab actions | A late write could no longer reverse Reset. Tests changed the account during audio startup, replaced a pairing during cleanup and failed a read after a successful save. A revoked permission or stale selection blocked delivery. A pending terminal provider check stopped on Reset. |
| Reuse | Tests advanced the clock 601 seconds during the companion check. The expired clip did not play. A helper restart invalidated the old code. A failed private request preserved regular clips. A delayed preference notification could not enable reuse. |
| Mac app | Synthetic tests checked Keychain queries, locked records, duplicate Add, stale Replace and Remove, token rotation, sign-in cancellation and a slow client at the callback deadline. A loopback test rejected a wrong state and then accepted the valid sign-in response. A stale account check made no provider request. Reconnecting required a new approval. An in-place update preserved an older registration. The pipe test returned all 960,000 bytes of the longest clip. |
| Providers | Both OpenAI implementations classified null and unfamiliar error codes. Swift tests checked Google and Azure pronunciation fields, malformed voice lists and account changes. No test used a real credential or paid service. |
| Build | Catalog validation, TypeScript, the listening build, 294 Node tests and the Swift suite passed. Both npm audits reported zero vulnerabilities. |
| Packages | A second build from the staged source matched the release files, Firefox signing files and arm64 executable. Firefox lint reported zero errors, warnings and notices. All checksums and the extracted app signature passed. The signature was ad hoc. The separate helper paired and returned simulated Google and Azure clips from a clean folder. |
| Installed browsers | Blocked locally. The isolated native test could not connect to the Firefox debugger. The runner removed the test registration. Both Playwright browsers exited with `SIGABRT` during launch. None of the five cases reached a page. The installed browser checks remain in CI. |

The local fixture cannot verify Firefox launching the app, the SwiftUI window, access to a real keychain, live OAuth, provider audio or signed upgrades. No extension was installed in the user's browser profile. Complete the [release checks](#checks-before-a-public-release) before distribution.

## 0.8.0 local preview

December 16, 2026. The test Mac used Apple silicon and Node.js 24.22.3. Provider tests used synthetic credentials and responses. No test used a real speech account or the user's Keychain.

| Check | Result |
| --- | --- |
| Generated Firefox scripts | The in-app browser ran the content, setup and background scripts on a local California poppy page. Simulated Firefox APIs selected Local first. Opt-in requested native messaging and Website content. The local check sent no voice. The separate provider check requested Marin without a name. A test tone completed at 0.90× and 0.62×. Preview and Compare finished. Reset restored Local. Replay made no companion request. Escape returned focus to the speaker. |
| Swift host | A test executable communicated over standard input and output. It rejected the wrong extension ID and returned all 960,000 bytes of a 20-second synthetic clip. Closing the port ended a pending request. Separate tests rejected invalid frames, bad audio and responses from another request. |
| Credentials and providers | A memory vault simulated missing, changed and removed accounts. Tests covered Google sign-in state, PKCE, token rotation, revoked grants and concurrent renewal. Both provider implementations used shared fixtures for Azure, Google and OpenAI. |
| Installation | A temporary registration handled spaces, updates, moves, repair and removal. It rejected unrelated files, symlinks and a direct launch. The extracted arm64 app passed strict signature verification. It used an ad hoc signature. |
| Privacy and migration | Tests covered 0.7 session pairings, explicit native selection, storage errors, permission changes and Reset during setup. A credential change blocked a cached replay. Both the saved 0.7.0 helper and the new helper paired, checked voices and returned simulated Google and Azure clips. |
| Build | Validation, TypeScript, 279 Node tests, the Swift suite and the listening build passed. Firefox lint reported zero errors, warnings and notices. The source rebuild matched the unsigned XPI. Release, signing and Mac checksums passed. Both npm audits reported zero vulnerabilities. |
| Installed browsers | Blocked locally. A fresh headless Firefox exited before navigation. The isolated web-ext test could not connect. Playwright Firefox and Chromium exited with `SIGABRT` before any of the five cases reached a page. The browser and native host checks remain enabled in CI. |

The tests did not verify a signed Firefox parent starting the host, real Keychain access, the SwiftUI window, live Google authorization, provider audio or signed upgrades. No extension was installed in the user's profile. Repeat the [release checks](#checks-before-a-public-release) before distribution.

## 0.7.0 local preview

December 16, 2026. Tests used macOS on Apple silicon, Node.js 24.22.3, and npm 11.21.3. All provider tests used synthetic credentials and simulated responses. No test contacted a speech service.

| Check | Result |
| --- | --- |
| In-app browser | A local California poppy fixture ran the generated Firefox content and setup scripts with simulated browser APIs. Local was selected first. The Google setup selected Kore. **Slower** used Puck at 0.62×. The Azure check required a new pairing. Jenny played the name at 0.90× and Aria played the preview. Reset restored Local and Normal. Replay made no cloud request. The cloud clips were test tones. |
| Packaged helper | The standalone helper ran in an empty folder with a temporary loopback port and simulated HTTPS responses. It hid both test credentials. Both pairings, voice checks and speech requests passed. It rejected an unconfigured provider. Both terminal checks saved a successful report without a credential. |
| Provider requests | Tests checked Google project and token headers, Azure region and key isolation, voice selection, speed, plain text, speech markup and reviewed IPA. They covered malformed WAV files, unexpected audio formats, oversized streams, service errors and cancellation. |
| Privacy | Tests checked that pairing alone sends no speech. A mismatched voice, provider, pairing or Firefox grant blocked delivery. Replacing a pairing stopped pending work. Only OpenAI had optional audio reuse. |
| Build | Catalog validation, TypeScript, the listening build and all 261 Node tests passed. Firefox lint reported zero errors, notices or warnings. Both npm audits reported zero vulnerabilities. |
| Playwright 1.65.2 | Blocked. Chromium and Firefox exited with `SIGABRT` at launch in the macOS sandbox. None of the five cases reached its assertions. |

No 0.7.0 extension was installed in a browser profile. The [installed browser checks](#checks-before-a-public-release), real account access, pronunciation quality, charges and service latency remain open.

## 0.6.0 local preview

December 16, 2026. Tests used macOS on Apple silicon, Node.js 24.22.3, and npm 11.21.3. The in-app browser ran local fixtures with the generated userscript and Firefox content script.

| Check | Result |
| --- | --- |
| Local listening | On *Eschscholzia californica* at 0.90×, Samantha and Daniel finished with different readings of the genus. Neither sample had an obvious harsh final click in the captured output. The panel reported start signals after 3 ms and 4 ms. These are single observations. No pronunciation was approved. |
| Comparison | A custom rate of 0.91× left the earlier 0.90× result unchanged. A simulated browser voice required opt-in. Reset restored Local, Normal, and zero results. Node tests exercised the ten spellings, interrupted trials, ratings, and the six-result limit per name. |
| Simulated OpenAI | A test tone played through Web Audio. Reuse was off initially. With reuse enabled, a fresh result showed **Start 82 ms · First audio 39 ms**. Repeating it showed **Start 3 ms · Cached**. Turning reuse off caused a fresh request. These times describe the fixture. Escape restored focus to the poppy speaker. |
| Live OpenAI attempts | Two separate terminal checks requested the California poppy test with Marin at 0.90×. Both reported `provider` without audio, after 1,360 ms and 1,077 ms. These are times to failure. Neither report identifies the cause, confirms a charge, or measures first audio. No additional paid retry ran. |
| Reliability | Simulated tests covered missing callbacks, late replies, permission loss, helper pairing changes, invalid audio, provider errors, and cache eviction. The session-only test sent no speech text or generation request. |
| Standalone helper | The release helper started in an empty directory, hid a test credential, and paired over loopback. This check made no provider request. |
| Build | All 238 Node tests, catalog validation, TypeScript, and the listening build passed. Firefox lint reported zero errors, notices, or warnings. The rebuilt extension matched the unsigned XPI. Both checksum lists passed. Both npm audits reported zero vulnerabilities. |
| 500-card fixture | After 100 replacements the browser reported 500 speakers, zero detached controls, zero full scans, and a 95th percentile of 0.20 ms per update. |
| Playwright 1.65.2 | Blocked. Both Chromium and Firefox exited with `SIGABRT` at launch in the macOS sandbox. None of the five cases reached its assertions. They remain enabled in CI. |

No 0.6.0 extension was installed on live iNaturalist. The [installed browser checks](#checks-before-a-public-release), audible Firefox endings, real remote playback, provider latency, and billing remain open. For diagnostics, check the local pairing first. A separate session check can test the OpenAI connection without requesting speech.

## 0.5.1 local preview

December 15, 2026. Tests used macOS on Apple silicon, Node.js 24.22.3, and npm 11.21.3.

| Check | Result |
| --- | --- |
| Consent and storage | Tests ran the generated Firefox and Chromium setup scripts with simulated extension APIs. Pairing alone sent no speech. Tests interrupted setup with Reset, permission loss, and a failed save. No interrupted setup activated a new code. |
| Pending speech | A simulated helper delayed its final proof. After Firefox permission loss or Reset, the helper received no speech text. A second test omitted the permission notification. The final check still blocked delivery. |
| Generated userscript | The in-app browser ran a local California poppy page with simulated voices. Local ran first at 0.90. Cancel and opt-in added no speech requests. The remote preview ran at 0.90. |
| Retry and keyboard | The fixture failed the slow request and simulated page clicks on white sage and a practice word. The heading stayed on California poppy. Retry repeated the full scientific name at 0.62. Word practice used 0.90. Reset and Replay used Local. Escape returned focus to the poppy speaker. |
| 500-card fixture | After 100 replacements, the in-app browser reported 500 speakers, zero detached controls, and zero full scans. The 95th percentile was 0.30 ms per update. |
| Standalone helper | In an empty folder, the helper hid a test credential and paired over loopback. The test stopped before speech. With redirected output, the helper stopped before displaying a code. |
| Build | Catalog validation, TypeScript, and the listening build passed. Firefox lint reported zero errors, warnings, or notices. The source rebuild matched the unsigned XPI. Both checksum lists passed. The full and production npm audits reported zero vulnerabilities. |
| Playwright 1.65.2 | Blocked. Chromium and Firefox both exited with `SIGABRT` during launch in the macOS sandbox. None of the five cases reached its page assertions. They remain enabled in CI. |

This run used local fixtures. It did not install 0.5.1 in a browser profile, visit live iNaturalist, or use a real provider key. The [installation checks](#checks-before-a-public-release) and real provider audio tests remain open.

## 0.5.0 local preview

December 15, 2026. Tests used macOS on Apple silicon, Firefox 162.0, Node.js 24.22.3, and npm 11.21.3. The Firefox test used a temporary unpacked copy with a separate name and Gecko ID. The existing Pronuntia copy stayed installed. The test copy was removed after the run.

| Check | Result |
| --- | --- |
| [California poppy](https://www.inaturalist.org/taxa/48225-Eschscholzia-californica) in Firefox | Passed. The speaker opened the new selector with Local, Automatic, Samantha, and Normal. Playback reached **Finished**. Firefox reported no remote English voices. The panel disabled the remote confirmation button. |
| Firefox permission and helper | The native Website content prompt named the test copy. The first connection failed because the default extension policy upgraded the loopback WebSocket to TLS. With the [explicit connection policy](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Content_Security_Policy), pairing succeeded. The open poppy tab showed the selected engine without reloading. |
| Simulated OpenAI audio | The real helper protocol returned a short test tone. Preview and Replay used Marin at 0.90. Slower used Cedar at 0.62. Word practice used Cedar at 0.90 for *californica*. All four finished. Reset restored Local and Automatic. |
| Simulated browser voices | The in-app browser ran the generated userscript with a remote US voice listed before a local British voice. The first request stayed local. Cancel and opt-in generated no speech. Preview, Slower, and word practice used the remote voice after consent. Reset and Replay used the local voice. |
| Automated tests | All 201 Node tests passed. Checks include denied and revoked permission, an unavailable remote voice on the Firefox setup page, forged page events, stale settings, pairing failure, cancellation, provider errors, response size, and a fade before trailing silence. |
| Build and packaging | Validation and TypeScript passed. Firefox lint had zero errors, warnings, or notices. The Firefox source rebuild matched the unsigned XPI. Release and signing checksums passed. The standalone helper paired from an empty directory with a test credential. |
| Playwright 1.65.2 | Blocked. Both Chromium and Firefox exited with `SIGABRT` at launch in the macOS sandbox. None of the five browser tests reached its assertions. They remain enabled in CI. |

The Firefox run tested a development build. A subsequent change also disabled unavailable remote browser voices on the separate setup page. A Node test covers that change. No real API key, paid request, or remote voice service was used. These checks establish the playback path. Real provider audio quality, account access, and latency remain unverified. Repeat the [installation checks](#checks-before-a-public-release) on the final packages, including Chromium and a clean Firefox profile.

## 0.4.2 local preview

December 15, 2026. Tests used macOS on Apple silicon, Node.js 24.22.3, and npm 11.21.3. We inspected the live Explore List layout. Firefox 162.0 and the in-app browser ran the generated userscript on local copies of that layout. We did not install this build in a browser profile.

| Check | Result |
| --- | --- |
| Explore List | Both browsers passed nine checks with a short name, a wrapped name, and a genus at three widths. Hit tests confirmed that the name and the speaker have separate click targets. |
| Additional widths | Both browsers passed 1,089 cases at widths from 120 to 240 pixels, plus 27 example rows. A trailing margin let the button wrap alone in 222 Firefox cases. Reserving space with padding fixed those cases. |
| Spacing | In the in-app browser, the gap after *Semele decisa* decreased from 68 to 9 pixels, including the closing parenthesis. The diameter decreased from 30 to 19.6 pixels. The center of the speaker beside *Arctostaphylos glandulosa mollis* moved from 10 pixels above the last line to within 1 pixel of its center. |
| Local speech | In the in-app browser, Samantha at normal speed and Daniel at slow speed read *Semele decisa*. Both requests used volume 0.8. Both reached **Finished** without cancellation. An end event cannot confirm that a click is gone. [Mozilla tracks a similar sound on macOS](https://bugzilla.mozilla.org/show_bug.cgi?id=2057741). |
| 500-card fixture | After 100 replacements the in-app browser reported 500 speakers, zero detached controls, and zero full scans. The 95th percentile was 0.20 ms per update. |
| Automated checks | All 175 Node tests passed. Catalog validation and TypeScript passed. Firefox lint reported no errors, warnings, or notices. A rebuild from the source archive matched the unsigned Firefox extension. All release and signing checksums passed. |
| Playwright 1.65.2 | Chromium and Firefox exited with `SIGABRT` before the four browser tests could load a page in the macOS sandbox. The local browser checks above ran separately. |

To repeat the focused Node checks, run `node --test --test-name-pattern='natural end|full-width link' tests/app.test.ts`. Before the fix, speech used volume 1 and the full-width inline link had no alignment flag. Run `npm run test:browser` for the nine List checks in each browser. Repeat the [installed browser checks](#checks-before-a-public-release) before distribution.

## 0.4.1 local preview

December 14, 2026. The review used macOS on Apple silicon, Node.js 24.22.3, and npm 11.21.3. No browser extension was installed for this review. The [live site checks](#live-inaturalist-checks) below apply to 0.4.0.

| Check | Result |
| --- | --- |
| Validation and Node tests | All 172 tests passed. The real catalog has zero reviewed readings and zero recordings. Tests cover early edits, simultaneous tab changes, failed storage, Reset, cached pages, and Retry. |
| Package and source rebuild | TypeScript passed. Firefox lint reported zero errors, warnings, or notices. The rebuilt Firefox files matched the unsigned XPI. The eight release checksums and two signing checksums passed. |
| Catalog changes in an isolated copy | Removing the optional speech text previously broke TypeScript and three tests. TypeScript and all listening tests now pass. The complete suite also passed with two synthetic reviewed records. |
| In-app desktop browser, synthetic California poppy | The hint-only choice used the scientific spelling. Switching readings changed the request, practice word, hint, and source. Escape returned focus to the speaker. The fixture used simulated voices. |
| In-app desktop browser, extension content script | The fixture supplied a 0.4.0 record and simulated local storage. Changing speed wrote only the speed key. Replay kept the selected voice and used 0.62. Reset restored Automatic and Normal. |
| Listening tool | Both California poppy samples reached **Finished** with Samantha at 0.90. No verdict was entered. Completion does not establish accuracy. |
| 500-card fixture | Two runs without selector polling each reported 500 speakers, zero detached controls, zero full scans, and 0.20 ms at the 95th percentile. Polling with selectors added 16 scans. The test now waits by element ID. |
| Playwright 1.65.2 | Blocked. Chromium and Firefox exited with `SIGABRT` in the macOS sandbox. None of the four tests reached a page. The in-app browser checks used local fixtures. |

Repeat Playwright and the installed browser checks before distribution. Check voice selection after an upgrade from 0.4.0. Use the [release checklist](#checks-before-a-public-release).

## 0.4.0 local preview

December 14, 2026. The test computer ran macOS 27.2.1 on Apple silicon. Tests used Node.js 24.22.3 and npm 11.21.3. The preview has no approved guide, recorded voice, or signed installer.

### Live iNaturalist checks

Each run started on [California poppy](https://www.inaturalist.org/taxa/48225-Eschscholzia-californica). Each also covered a public observation and [Explore](https://www.inaturalist.org/observations). Only one copy was active at a time.

| Browser and installation | Voice and speed | Explore speakers before and after scrolling | First Escape |
| --- | --- | ---: | ---: |
| Firefox 162.0, temporary 0.4.0 XPI with test ID | Samantha, then Daniel at Slow. Reload kept the change. Reset restored Automatic and Normal. | 23 → 45 | 5/5 |
| Chrome 159.0.8154.59, unpacked 0.4.0 ZIP | Samantha, then Daniel at Slow. Reload kept the change. Reset restored Automatic and Normal. | 24 → 48 | 5/5 |
| Firefox 162.0, Tampermonkey 5.5.0, 0.4.0 userscript | Samantha at Normal and Slow. The panel showed **For this page only**. Reload restored Normal. | 23 → 47 | 5/5 |

- Each build showed one speaker for the species heading. Higher ranks had separate controls. The live grid contained different names across runs. Counts describe the controls observed.
- Pressing Enter opened the panel and focused **Replay**. One Escape closed it and restored focus to the speaker in all 15 trials. Shift-click started slow playback. The original links, Back, and Forward worked.
- The extension previews reached **Finished**. Chrome also exposed the voice controls and restored focus at 200% zoom. We restored the original zoom.
- The Firefox profile had an enabled temporary copy with the release ID. We paused that copy. The 0.4.0 and 0.1.2 test XPIs used a separate common Gecko ID. Every other manifest field and every other extracted file matched its package. The release ID still needs a clean-profile test.
- After removing 0.4.0, we loaded 0.1.2 temporarily. The poppy page showed one species speaker, playback finished, and the first Escape restored focus. This checked manual rollback.
- We removed the test XPIs, userscript, and unpacked Chrome extension. After removal and reload, the poppy page had zero speakers. We then restored the original Firefox copy and checked its speaker.

The tests used desktop automation, visible playback status, and accessibility controls. They do not establish pronunciation accuracy. Samantha used US English and Daniel used British English. The speech rates were 0.90 and 0.62.

### Local checks

| Check | Result |
| --- | --- |
| Validation and Node tests | Passed. All 149 tests passed. The compiler found zero reviewed records. Synthetic records exercised hints, variants, sources, recording failure, and rollback. |
| Package and source rebuild | Passed. TypeScript passed. Firefox lint reported zero errors, warnings, or notices. The unsigned source rebuild matched the XPI. Release and signing checksums passed. |
| Listening tool | Both poppy samples completed with Samantha at Normal and Daniel at Slow on one Mac. No human verdict was recorded. Tests cover all ten names, interrupted trials, and local export. |
| In-app desktop browser, userscript fixture | At 320 × 568 pixels the panel kept its header and Close control visible during preview. Escape returned focus to the speaker. The next opening showed the full heading and focused Replay. |
| 500-card fixture | Passed. After 100 replacements, 500 speakers remained. The test found zero detached controls and zero later full scans. The 95th percentile was 0.20 ms per update. |
| Playwright 1.65.2 | Blocked. Chromium and Firefox exited with `SIGABRT` before opening a page in the macOS sandbox. None of the three tests ran its assertions. They remain enabled in CI. |

### Open checks

Repeat Playwright on a host that can launch both browsers. Test the unchanged Firefox release ID in a clean profile. Verify live playback with the device disconnected, inspect requests, and check touch input and a physical keyboard. Test installed recordings only after approval. The [listening review](#listening-review) still needs human results from two systems. Edge, mobile, signed installation, and automatic updates have no test result.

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

## Coverage

Run `npm run test:coverage` to repeat the Node tests with coverage. The 0.4.x runs used the same Node version and source filters.

| Revision | Tests passed | Lines | Branches | Functions |
| --- | ---: | ---: | ---: | ---: |
| `ad8fb9a` | 99 | 96.83% | 94.23% | 92.59% |
| 0.1.2 | 128 | 100.00% | 97.24% | 100.00% |
| 0.4.0 | 149 | 100.00% | 97.56% | 100.00% |
| 0.4.1 | 172 | 100.00% | 100.00% | 100.00% |
| 0.4.2 | 175 | 100.00% | 100.00% | 100.00% |
| 0.5.0 | 201 | 100.00% | 99.38% | 97.16% |
| 0.5.1 | 223 | 100.00% | 100.00% | 100.00% |
| 0.6.0 | 238 | 100.00% | 100.00% | 100.00% |
| 0.7.0 | 261 | 100.00% | 100.00% | 100.00% |
| 0.8.0 | 279 | 100.00% | 100.00% | 100.00% |
| 0.8.1 | 294 | 100.00% | 100.00% | 100.00% |

Node measures TypeScript modules that the tests import directly from `src/` and `scripts/`. Since 0.5.0, the report also includes imported helper modules. These moved from `tools/openai/` to `tools/speech/` in 0.7.0. The set of measured files differs by version.

Node does not attribute the bundled UI, observer, and startup code to their original files. The report also excludes Swift, the listening tool UI and separate build commands. These percentages apply only to the measured modules.

### Swift unit coverage

Run `npm run test:mac -- --coverage` on macOS. The Swift compiler instruments the unit test binary. The command uses `llvm-profdata` and `llvm-cov` to report coverage. For the baseline, the same compiler flags and filters were applied to `4c4306b`.

| Revision | Lines executed | Line coverage | Functions executed | Function coverage |
| --- | ---: | ---: | ---: | ---: |
| 0.8.0 | 457 of 778 | 58.74% | 55 of 96 | 57.29% |
| 0.8.1 | 664 of 803 | 82.69% | 97 of 127 | 76.38% |

The seven measured files cover validation, credentials, OAuth, Realtime, registration, speech and transport. The report excludes the app window, generated files, tests, the C header and the separate host process. The tests simulate Keychain and provider calls. Real network and signing behavior still need independent checks.

## Performance method

Run `npm run build`. Open `fixtures/performance.html` from the project folder. The test checks the document, root element, and body for new `querySelectorAll` scans. It changes a body class before it times 100 card replacements.

The test fails at a 95th percentile of 16 ms or more. The timer covers the add-on frame callback. It excludes the wait for the frame, observer work before the frame, and subsequent painting. The test checks detached controls in the page structure. It does not measure heap retention.

Let the test finish before you query the page. Repeated selector queries can change the scan count. The Node tests simulate frame times of 15 ms and 16 ms to check the limit. Only the browser runs measure performance.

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
6. Test a taxon page, a public observation, and both Grid and List in Explore. Check that the speaker stays beside the last word when a name wraps.
7. Check repeated names, hidden names, removed cards, both name orders, and repeated script injection.
8. Use Enter, Space, Shift-click, and Escape with a physical keyboard. Check the first Escape during and after playback.
9. Check touch controls, narrow screens, and 200% zoom.
10. Follow the original link. Check reload, Back, and Forward.
11. Choose Local. Check for unexpected network requests. Disconnect after the page loads. Repeat playback offline.
12. Check delayed voices, missing voices, and Retry. Compare two local voices with Normal, Slow, and Custom. Listen for clicks and missing syllables.
13. Check each optional engine with test data. Test consent, cancellation, permission revocation, and Reset. Verify a missing helper cannot trigger a different provider. Check each saved voice after switching engines.
14. Check that reuse starts off. Enable it with simulated OpenAI audio. Repeat an identical sample, then change the rate. Only the identical request should show **Cached**. Check private tabs and a change in another tab.
15. On a clean Mac, run the synthetic Firefox test. Start with the companion window and Terminal closed. Check that Local launches no host. Check the two Firefox grants separately. Test a missing app, a locked keychain and a replaced credential. Disconnect and reconnect the app. Verify that Firefox needs a new confirmation before playback.
16. With approval, check real provider access in an isolated account. Test the signed extension and notarized app across restarts and an update. Check simultaneous requests, Escape, registration repair, deletion and uninstall.
17. Restore the previous release. Pair its terminal helper again. Verify that the Mac app cannot select a cloud engine by itself.
18. Record each browser, operating system, and result.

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
