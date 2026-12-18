# Pronuntia implementation roadmap

**[0.8.1](https://github.com/robert-bryson/pronuntia/releases/tag/v0.8.1) is the manual download.** The [0.8.2 candidate](../store/README.md) includes files for Firefox Add-ons and the Chrome Web Store. The [release notes](RELEASE.md) describe the optional Firefox companion for macOS. The [engineering review](REVIEW.md) covers the consent, credential and playback fixes in 0.8.1. The 0.2 and 0.3 content milestones still need human approval. No reviewed guide or recording ships today.

### Progress on December 18, 2026

| Work | Status | Next check |
| --- | --- | --- |
| A. Desktop verification | The [test log](TESTED.md) covers the 0.4.0 installations, 0.4.2 List layout, 0.5.0 Firefox test on California poppy, and local tests through 0.8.1. | Run Playwright on a host that can start both browsers. Test 0.8.1 with the release ID in a clean profile. Check List, offline playback, and network traffic. |
| B. Reviewed readings | The [listening tool](../CONTRIBUTING.md#compare-two-pronunciations) covers all ten names. Tests exercise reviewed variants in all three builds. | Compare California poppy with a reference on two systems. Keep each proposal out of releases until a reviewer approves it. |
| C. Recordings | A synthetic WAV exercises validation, packaging, playback fallback, and rollback. | Obtain permission and review the first real clip. Check the installed extensions on the live site. |
| D. Voice and speed | Implemented and tested. Extensions save local choices. The userscript keeps them for one page. | Retest on a second operating system. |
| Optional remote speech | The simulated provider and local pairing tests passed. Two live OpenAI checks returned no audio. | Run [connection checks](../CONTRIBUTING.md#check-a-provider-connection). Verify audio, latency, and costs with permission before distribution. |
| Firefox on macOS | The [0.8.0 companion](PLAN-0.8.0.md) builds locally. The Swift test host returned a full clip through pipes. | Verify a real Firefox launch, Keychain access and a signed restart with Terminal and the app window closed. |
| Speech quality | Two installed voices completed California poppy. The comparison panel covers ten names. | Repeat in installed browsers on two systems. Compare audible endings, stress, and start delay. |
| Firefox signing | [Local preparation](../CONTRIBUTING.md#prepare-firefox-signing-files-locally) produces verified source and unsigned archives. | Get approval before external submission. |
| E. Distribution | The release workflow checks the new build against the verified checksum list. Test results and open checks are documented. | Check the store packages, publisher disclosures and reviewer access before submission. Replace the manual buttons when the listings are live. |

## Release order

These are the original targets and estimates for one developer. The estimates exclude source research, recording sessions, reviewer time, signing delays, and device-specific fixes.

| Target | User outcome | Dependency | Effort |
| --- | --- | --- | ---: |
| 0.1.x | Verify the current build on installed browsers and offline | Existing 0.1.2 files | 3–5 h |
| 0.2 | Read a stress guide, hear a reviewed pronunciation, and inspect its sources | A human review of the first reading | 4–8 h |
| 0.3 | Hear a licensed human recording for an exact match | A reviewed guide, recording, and permission to distribute it | 3–6 h |
| 0.4 | Choose a local voice and playback preferences | Voice comparison results | 6–10 h |
| 1.0 | Install a tested release and recover from a bad update | Verified builds and a decision to publish | 5–9 h |

Use the next available version for each approved feature. Keep each reading in a separate change. A new guide does not require a recording.

## 0.1.x — Verify the current build

- [ ] **A1. Run the automated tests.** Run the [project checks](../README.md#test-and-package) on a machine that can launch Playwright. Save the results of all five browser tests. The sandbox runs stopped before either browser loaded a page.
- [ ] **A2. Test each delivery method.** Start with the temporary Firefox XPI on [California poppy](https://www.inaturalist.org/taxa/48225-Eschscholzia-californica). Repeat with the unpacked Chromium ZIP and a real Firefox userscript manager. Enable only one copy at a time.
- [ ] **A3. Record the evidence.** Follow the [manual checklist](TESTED.md#checks-before-a-public-release) on a taxon, a public observation, and a changing Explore grid. Record the build, browser, operating system, voice, and result. Check offline playback, keyboard focus, navigation, removal, and rollback.

**Acceptance.** Each tested installation gets one speaker per eligible label. The original link still works. Escape returns focus to the speaker and leaves unrelated controls alone. Replacing a card stops the old reading. No unexpected requests occur. Keep failures open in the test log. Create a patch only if a fix is necessary.

## 0.2 — Ship the first reviewed readings

### B1. Make pronunciation comparisons repeatable

Run `npm run listen` and open `local/listening.html`. Start with the [poppy draft](../catalog/entries/48225-eschscholzia-californica.json) and the [ten-name test set](TESTED.md#listening-review). The page uses the [speech adapter](../src/audio/speech.ts). The tool and draft data stay outside all release files.

1. Play the scientific spelling and proposed `speakAs` text separately.
2. Check the displayed voice and rate for each trial. Use the same voice and rate for each pair.
3. Compare stress, syllables, and word boundaries against a cited source. Repeat on a second system with a different local voice.
4. Record one row per trial. Use the verdicts **accept**, **revise**, or **uncertain**.

| Name and convention | Source | Browser, OS, voice, rate | Raw spelling | Proposed speech | Verdict and reason |
| --- | --- | --- | --- | --- | --- |
| *Eschscholzia californica*, botanical English | [NC State](https://plants.ces.ncsu.edu/plants/eschscholzia-californica/) and [SDSU](https://plants.sdsu.edu/sdpls/plants/Eschscholzia_californica/) | In-app desktop browser, macOS, Samantha at 0.90 and Daniel at 0.62 | Both completed | Both completed | Human review pending |

**Acceptance.** A reviewer can repeat the comparison without editing the shipping catalog. A playback event alone cannot approve a reading. If a respelling improves one voice and harms the other, revise it or ship only a verified written hint.

### B2. Approve one guide

Use the [editorial process](../CONTRIBUTING.md#review-a-reading) and [entry schema](../contracts/entry.schema.json). Confirm the exact spelling, taxon ID, rank, convention, and sources. Keep `allowNameOnly` false for the first entry. After human approval, record the reviewer and date. Choose one primary per reviewed locale.

Test the compiled result in [catalog tests](../tests/catalog.test.ts) and [browser tests](../tests/browser.ts). Use synthetic records for alternative readings. Check the actual release catalog separately.

| Input | Expected result |
| --- | --- |
| Poppy ID 48225, matching species name, approved `speakAs` | Show the stress hint and source. Speak the reviewed text and label it as an estimate. |
| Approved hint without `speakAs` | Show the hint. Speak the scientific spelling. |
| Missing ID with name-only use disabled, conflicting IDs, renamed taxon, or wrong rank | Speak the visible name without a catalog guide or clip. |
| Two approved variants for the selected locale | Select the primary first. A change updates speech, practice hints, and source links together. |
| Unreviewed draft or editorial note | Exclude it from both extensions and the userscript. |

Update the README, credits, and release notes when the first guide ships. If the poppy draft becomes a reviewed record, retain a separate draft example in the contribution guide.

**Acceptance.** At least one reviewed guide works in all three builds. Reverting its data restores ordinary speech. If the poppy draft fails review, keep it in draft and try another name.

### B3. Expand in small batches

Start with white sage, coast live oak, chamise, and pointleaf manzanita. Then cover the bird, fungus, insect, variety, and hybrid in the listening set. Report how many names improved, stayed the same, or got worse on each system. Keep disputed readings separate. Treat the [54 SDSU links](../research/sdsu.json) as research leads. Expansion can continue after 0.2.

## 0.3 — Pilot one licensed recording

- [ ] **C1. Obtain permission and review the sound.** Follow the [media policy](../CREDITS.md) and [audio instructions](../CONTRIBUTING.md#add-an-optional-recording). Prefer an original recording with documented terms. If permission is unclear, keep the guide and defer the clip.
- [ ] **C2. Package one file.** Attach a verified WAV to a reviewed variant with name-only use disabled. Check the digest, duration, attribution, license, and edits. Inspect both archives and the generated credits. The userscript must contain no media path or clip.
- [ ] **C3. Test playback in installed extensions.** Check the site's content policy, offline playback, and rapid switching. Test a missing file, decode failure, blocked playback, and a 4.5-second start timeout using controlled fixtures.

**Acceptance.** An exact match plays the recording with its credit. Word practice still uses speech. A decode failure or timeout switches to speech once and updates the source label. A blocked request waits for **Retry**. A late callback cannot interrupt the next name.

**Rollback.** Remove the clip reference and file in one patch. Keep the reviewed guide. Confirm that the generated manifests and credits no longer list the clip.

## 0.4 — Let the user choose a voice

A **reading** determines the words and stress guide. A **voice** determines how the browser speaks them. A **recording** has its own speaker. Keep these controls separate so changing voices cannot change the taxon or its sources.

| Control | Default | Effect |
| --- | --- | --- |
| Playback | Prefer recording | Allow **Speech only** when recordings are available. Keep the reviewed text and hint. |
| Voice | Automatic | Prefer a local US English voice, then another local English voice. Allow an explicit local choice. |
| Speed | Normal | Use the existing normal or slow rates. Keep **Slower** available for a single repeat. |

- [x] **D1. Add a voice selector and Preview.** Filter voices by English language and the browser's [local service flag](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService). Refresh the list when voices change and before playback. Preview a fixed sample only on request.
- [x] **D2. Apply preferences at playback.** Wire the selected voice into [speech](../src/audio/speech.ts) and the source preference into [request selection](../src/main.ts). Keep the [resolver](../src/core/resolve.ts) independent of the browser. If a saved voice disappears, show the change and use Automatic. If no local voice exists, keep the hint and **Retry**.
- [x] **D3. Save preferences locally.** Start with in-memory settings. For persistent extension settings, add the [storage permission](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage) and use [extension-local storage](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage/local). Store a schema version, voice identifier, playback mode, and speed. Provide **Reset**. Keep userscript settings in memory for the current page and preserve `@grant none`.

Keep browser storage access in `src/platform/`. Load settings when the page starts. If a click comes first, play with defaults immediately. Apply late settings to the next request. Never write browsing history, taxon names, or observation details to persistent extension storage.

For any permission change, review the Firefox data declaration. Update the [privacy notice](../PRIVACY.md) and [manifest tests](../tests/build.test.ts).

**Acceptance.** Test a missing voice, a remote-only list, corrupt settings, storage failure, reset, and a page reload. A preview stops when another request starts. Changing the voice leaves guide selection intact. The default action still takes one click.

## 0.5 — Offer remote speech by choice

- [x] Keep Local as the default for new installations and upgrades. Require an explicit opt-in for remote browser voices.
- [x] Add an OpenAI option to both extensions. Keep the key in the [local helper](../tools/speech/main.ts). Limit access to paired requests. Show the AI disclosure and billing notice.
- [x] Keep the listening tool local. Restrict the userscript to browser voices. Update [privacy](../PRIVACY.md), permission checks, and Reset.
- [x] Test permission changes during setup and playback. Bind the session code to the saved choice. Check the selected browser voice across tabs before speech starts.
- [ ] Check real provider output with permission to send names and use a billed API account. Measure the first audio delay and compare the same names at both speeds. Repeat on a second system.

## 0.6 — Compare voices and recover from playback failures

- [x] Keep Local as the default. Keep Normal and Slow. Add a custom rate with keyboard control. Use the original speed on Retry.
- [x] Add [ten scientific spellings](../src/core/samples.ts) to the panel. Record the engine, voice, requested speed, timing, and optional rating for each completed comparison. Keep experimental readings in the separate listening tool.
- [x] Measure the playback start signal and the first OpenAI audio chunk separately. Detect missing start and end events. Offer manual Retry.
- [x] Fade the audible edges of OpenAI audio and let playback finish before closing audio output. Check local endings with two installed voices.
- [x] Add a local helper check and separate diagnostics for OpenAI session setup and one speech request. Omit raw provider errors and secrets.
- [x] Make reuse optional. Limit the in-memory cache by pairing, exact request, time, count, and encoded size. Check consent before reuse. Exclude private tabs.
- [ ] Verify real remote audio and compare the ten names on two systems. Check for unwanted text, wrong stress, pauses, and clipped endings. Record the requested rate, first audio, start delay, and any charge.

## 0.7 — Add Google Cloud TTS and Microsoft Azure Speech

- [x] Keep Local as the default. Save separate voice choices. Require a pairing for each selected cloud service.
- [x] Use one terminal helper. Keep credentials outside the extension. Separate local pairing checks from provider checks.
- [x] Use reviewed phonetic transcriptions where available. Exclude drafts from the builds.
- [x] Test both services with simulated responses, including errors, cancellation and incorrect provider selections.
- [ ] Verify the providers with real accounts after approval. Check voice availability, audio, speed, stress and latency.

## 0.8 — Start cloud speech on demand in Firefox on macOS

Follow the [implementation plan](PLAN-0.8.0.md). Local stays the default. Keep the terminal helper available for existing installations and other platforms.

- [ ] Prove that Firefox starts and stops the companion. Test a maximum-length clip with simulated audio.
- [ ] Store provider credentials in macOS Keychain. Test Google token renewal and credential removal.
- [ ] Add explicit provider consent for the companion. Preserve existing settings without enabling a new connection.
- [ ] Test a signed installation across restarts. Verify updates, removal and rollback to 0.7.0.

## Firefox installation that survives a restart

This work can start after A2. It is independent of catalog size. For personal use, try [Mozilla's unlisted signing option](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/) before considering a public listing. Signing requires an external submission. Keep the project local until the owner approves it.

1. Keep the current Gecko ID. Prepare the source, locked dependencies, build instructions, and unsigned XPI from the same commit.
2. After approval, obtain a signed XPI. Keep the signed and unsigned files distinct.
3. Install the signed file in a test profile. Restart Firefox. Test an upgrade, removal, and recovery with a corrected higher version.
4. Verify the final signed file and regenerate its checksum. Start with manual updates. Evaluate [automatic updates](https://extensionworkshop.com/documentation/manage/updating-your-extension/) separately.

**Acceptance.** The signed build remains active after restart and passes A2. Until then, describe the unsigned XPI as temporary.

## 1.0 — Publish a tested desktop release

- [x] **E1. Set the support matrix.** List browser, version, OS, installation method, and test date. Separate temporary Firefox loading from signed installation. Report untested combinations explicitly.
- [ ] **E2. Test a release candidate.** Repeat A1–A3 with the final files. Repeat the ten-name listening review. Check touch, 320 px width, 200% zoom, and keyboard operation. Run the [500-card test](../fixtures/performance.html). Expect one speaker per eligible label, zero detached controls, zero later full scans, and a 95th percentile below the 16 ms target.
- [ ] **E3. Verify distribution.** Compare two clean unsigned builds. Inspect archive contents, credits, privacy text, and SHA-256 checksums. Test the [rollback procedure](../CONTRIBUTING.md#restore-a-previous-build). If signed files are included, update [packaging](../scripts/package.ts) and the [release workflow](../.github/workflows/release.yml) to publish the exact files tested.
- [ ] **E4. Publish only after approval.** Keep issue drafts and releases local until the owner chooses a GitHub remote. Review tag permissions first. The existing workflow publishes on a matching version tag. Enable the [pronunciation issue form](../.github/ISSUE_TEMPLATE/pronunciation.yml) when the repository is ready for contributions.

**Acceptance.** Every advertised delivery method has installation, offline, update, and recovery evidence. The release notes identify any limitations. Keep the previous known-good release outside `dist/`.

## Later features and decision criteria

| Candidate | First experiment | When to proceed |
| --- | --- | --- |
| Second offline speech engine | Compare [Piper](https://github.com/OHF-Voice/piper1-gpl) or [eSpeak NG](https://github.com/espeak-ng/espeak-ng) with the best browser voice using the same names and guides. Record stress errors, startup delay, memory, and package size. | Proceed if accuracy improves enough to justify delivery and maintenance costs. Check engine and voice licenses separately. Add a `SpeechPort` adapter and engine selector only after the trial. |
| Pronunciation conventions and locales | Compare two sourced conventions for one taxon. Keep the guide locale independent of the voice accent. | Offer a default convention when enough alternatives exist. Keep per-name choice and deterministic fallback. |
| IPA, etymology, and Latin or Greek roots | Add sourced display fields for a few reviewed taxa. Test a schema update and narrow panel layout. | Expand after editorial review. Keep these fields separate from `speakAs`. |
| Identify, other Explore layouts, localized pages, Edge, and Firefox for Android | Capture a minimal synthetic case for each layout. Test each browser and device directly. | Claim support for each target after checking links, gestures, keyboard focus, and dynamic updates. |
| Community catalog | Collect corrections through the issue form and small data changes. Track review effort and package growth. | Consider independently signed catalog updates only if corrections or media size make bundled releases impractical. Keep a working offline copy. |

Keep the two current iNaturalist hosts, top-frame access, and offline default. Keep provider credentials out of the extension. The optional Mac companion is the only planned native app. Telemetry and a hosted backend remain outside this plan.
