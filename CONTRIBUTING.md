# Contribute to Pronuntia

## Suggest a pronunciation

Use the [issue form](.github/ISSUE_TEMPLATE/pronunciation.yml). Include the public taxon URL, full scientific name, rank, locale, pronunciation convention, stress guide, and sources. Omit observation links, personal locations, and recordings of other people.

Different regions can use different readings. See the [listening list](docs/TESTED.md) and the [media policy](CREDITS.md). Use the [SDSU list](research/sdsu.json) for manual research only.

## Prepare a draft

1. Copy the [California poppy example](catalog/entries/48225-eschscholzia-californica.json) into `catalog/entries/` under a new name.
2. Use one JSON file for each taxon ID and spelling.
3. Enter the full name in Unicode NFC. Keep the case, epithets, accents, hyphens, and hybrid sign.
4. Put the rank in `rank`. Omit the rank marker from `name`.
5. Keep `allowNameOnly` set to `false` unless the spelling and rank identify exactly one taxon.
6. Set `state` to `draft` and `primary` to `false`.
7. Run `npm run validate`.

Use the [entry schema](contracts/entry.schema.json) for required fields.

| Field | Content |
| --- | --- |
| `id` | A unique ID for this reading across the catalog |
| `locale` and `convention` | A locale such as `en-US` and the pronunciation convention |
| `references` | Public HTTPS links to supporting sources |
| `hint` | A written stress guide for the reader |
| `speakAs` | Optional plain text for the synthesizer. If absent, it reads the scientific name. |
| `words` | Optional entries with `word`, `hint`, and `speakAs`. Use the exact spelling of each practice word once. Omit ×. |

Keep each `speakAs` value within 300 UTF-16 code units after normalization. This limit applies to the full name and each practice word. The [compiler](scripts/catalog.ts) replaces × with “cross” and normalizes spaces before it checks the length.

The compiler checks URL syntax offline. Use a domain name with at least two parts. Do not use an IP address, local host, embedded credentials, control characters, or backslashes. The check cannot confirm the destination or detect a redirect to a private address.

## Compare two pronunciations

1. Run `npm run listen` in the project folder.
2. Open `local/listening.html` in a desktop browser. The page works offline after the build.
3. Select a name, local English voice, and speed. Start with California poppy.
4. If **Proposed speech** is empty, enter a proposal. Play the spelling and the proposal. The tool reads × as “cross”.
5. Check stress, syllables, and word boundaries against a source. Enter its public HTTPS address. The suggested links are research leads.
6. Enter the browser and OS. Choose the outcome and verdict. Explain the decision.
7. Select **Add trial**. The summary uses the latest result per name for each system and voice identifier.
8. Select **Export JSON** before you close the page. The file contains every saved row and the exact text sent to the voice.
9. Repeat on a second system with a different local voice. Compare the two exports. If a respelling causes a new error, revise it or retain only a verified hint.

If you change the proposal, speed, or voice, play both samples again. Enter a new outcome, verdict, and reason. This also applies if **Automatic** changes voices.

The [listening tool](tools/listening/main.ts) keeps results in memory after export. Reload or close the page to clear them. The tool cannot approve a reading or change the catalog. Keep exports outside Git.

The [NC State guide](https://plants.ces.ncsu.edu/plants/eschscholzia-californica/) and the draft differ in their endings. Compare both before proposing an edit.

Seven names have suggested links. For the heron, fungus, and hybrid, supply a pronunciation source. Verify that **Reference used** matches the source you checked. To replace a proposal, edit the text in the listening tool. Do not put unreviewed speech text in a release.

## Review a reading

1. Check each source, destination, spelling, and rank.
2. Listen to the proposed speech text with two local voices.
3. Record both results in the review.
4. Record disagreements in `notes` or add separate variants.
5. After approval, set `state` to `reviewed`.
6. Add `reviewedBy` and `reviewedOn`. Use the date format `YYYY-MM-DD`.
7. Choose exactly one primary reading per reviewed locale for this taxon and spelling, across all conventions.
8. Test lookup with the ID and without it before you enable `allowNameOnly`.

The player selects `en-US` guides. The available local English voice can have a different locale. The compiler excludes drafts, editorial notes, and review details from the build.

### Add phonetic guidance

A reviewed variant or word can include an optional `ipa` string. Use plain International Phonetic Alphabet symbols without slash delimiters, SSML, or other markup. Supply the whole pronunciation for that variant or word. Check the source, stress and supported sounds before approval. The [validator](src/core/resolve.ts) checks characters and length. It cannot verify a reading by ear.

Google uses [custom pronunciations](https://docs.cloud.google.com/text-to-speech/docs/chirp3-hd). Azure uses the [phoneme element](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/speech-synthesis-markup-pronunciation). With IPA, these engines receive the original speech text and its transcription. Without IPA they use the same reading as other engines. Keep `speakAs` for engines that rely on text. Leave unreviewed readings in the listening tool.

## Add an optional recording

The pilot accepts original or licensed recordings under CC0 1.0 or CC BY 4.0. Document the permission first.

1. Listen to the exact file.
2. Check the name, pronunciation convention, creator, and edits.
3. Use one recording for each applicable reviewed variant. Set `allowNameOnly` to `false` for the record.
4. Put the regular file in `catalog/audio/`. Use a lowercase name such as `oak-1.wav`.
5. Set `clip.file` to the relative path, for example `audio/oak-1.wav`.
6. Run `shasum -a 256 catalog/audio/oak-1.wav` with the actual file name.
7. Complete all fields in `$defs.clip`. Include the digest, byte count, rounded duration, source, credits, license, edits, and separate audio review.
8. After approval, stage only the approved file explicitly. Git ignores audio files by default.

Use a 44-byte WAV header and mono 16-bit PCM. The sample rate must be 8–48 kHz. The duration must be 100–10,000 ms. The maximum file size is 1 MiB. Do not use symbolic links for entries or audio.

The extension makes only verified files [accessible to the two matched sites](https://developer.chrome.com/docs/extensions/reference/manifest/web-accessible-resources). Test playback under the site's content policy. Check a missing file, a decode failure, and blocked playback. Check the source label and credits after the switch to speech. The userscript keeps the guide and omits the recording.

## Fix a defect

Include the browser, operating system, voice, network status, and minimum steps to reproduce the defect. Keep account data and signed-in page content out of reports and fixtures.

- For a markup change, compare the [SplitTaxon source](https://github.com/inaturalist/inaturalist/blob/main/app/webpack/shared/components/split_taxon.jsx) with a small synthetic example.
- Add a failing case to `fixtures/dom-cases.json` before you change the adapter. Keep results in page order, including duplicates. Each tuple contains the name, rank, taxon ID, and conflict flag.
- For a lookup change, add a case to `fixtures/resolution-cases.json`.
- Use synthetic guides in `fixtures/catalog.ts` to test approval, variants, and draft exclusion. Keep the tests independent of the current draft text.
- Run the [test and package commands](README.md#test-and-package). Inspect the changes and generated credits.

### Test a settings change

Start with saved 0.4.0 settings. Change one setting before loading finishes. Confirm that the other values survive a reload. Open two tabs. Change the speed in one tab and the voice in the other. Reload to check both values. Select **Reset** and reload again.

Versions from 0.4.1 read the 0.4.0 object for settings that have no separate key. The old object never grants remote consent. If you return to 0.4.0, check your settings. That version cannot read the separate keys.

Write only the fields that changed. Each explicit engine choice and Reset also gets a fresh identifier. Keep stored choices and session codes in [the platform layer](src/platform/consent.ts). Reset restores Local, the default voices for each engine, playback mode, speed and audio reuse. It clears the pairing, cached clips, and comparisons on the current page.

Test 0.50×, 0.62×, 0.90×, and 1.50× with **Compare voices**. Change the rate during playback. The completed row must keep its original voice and rate. Interrupt a sample. Check that it adds no row. Fail a word, change the rate, and select **Retry**. The request must keep the failed word and rate.

### Test remote speech without a paid request

Run `node --test tests/audio.test.ts tests/preferences.test.ts tests/extension.test.ts tests/openai.test.ts tests/cloud.test.ts tests/native.test.ts tests/contract.test.ts tests/build.test.ts`. The tests use synthetic voices, a loopback server, and simulated responses from Google, Azure and OpenAI. They need no provider accounts. Run `npm run test:browser` for the browser consent and Reset check.

- Test a clean install and an upgrade. Local must work without the helper. A missing local voice must never enable a remote engine.
- Check a browser with no remote voices. Check consent, cancellation, and voice loss with simulated remote voices. Verify that page-generated events cannot grant consent or start a remote request.
- In Firefox, check the optional Website content grant. Deny it, then revoke a previously granted permission. Confirm that playback stops and the selected engine returns to Local after revocation.
- Pause the helper before it returns its proof. Select **Reset** in another tab. Resume the helper. Check that setup cannot restore a cloud engine and that a pending request sends no text.
- Pause the last settings write. Select **Reset** in another tab. Let the write finish. Check that both tabs still use Local. Then change the account while audio starts. Verify that the old request cannot use the new account.
- Fail a save after the session write. Check that the code cannot start speech. Fail only the read after a successful write. Check that setup asks you to verify the saved choice. Change only the remote browser voice in another tab. Check that an unavailable voice does not use a different provider.
- Keep test keys and pairing codes synthetic. Avoid real provider calls in CI. Check the helper's origin, challenge, cancellation, and response limits. Do not record keys, codes, or speech text in logs.
- Keep the standalone helper outside both extensions, the userscript, and Firefox signing files. Run `node pronuntia-speech.mjs google azure` in a terminal in a clean folder. Check that it starts without project dependencies. Redirected output must stop the helper before it shows a code.
- Test audio reuse with simulated clips. Vary text, voice, rate, pairing, permission, and private browsing status. Disable reuse during a pending check. The old request must never refill the cache. Restart the helper. Verify that a saved clip requires a new pairing. Test the 12-clip, 4 MiB, and 10-minute limits.

### Test the Mac companion

Use a Mac with the Xcode Command Line Tools and Node.js 24. The build targets macOS 13 and the architecture of the Node process. Run the browser build first. It replaces `dist/`.

1. Run `npm run test:mac`. Swift tests use temporary folders, a memory vault, simulated Keychain operations and simulated responses. A separate host runs over real pipes. It has no Keychain or speech client. Keep the [shared provider fixtures](fixtures/provider-contract.json) in step with both implementations.
2. Run `npm run test:mac:firefox` on an isolated Mac with stable Firefox in Applications. The test starts a fresh headless profile with a test extension. It creates only `org.pronuntia.fixture.json` under the user's Mozilla native host folder. It refuses to overwrite an existing file and removes its own unchanged file on exit. The host checks its signed Firefox parent. A local server receives a pass or failure code. No account or provider is involved.
3. Run `npm run package:mac`. Check `dist/macos/SHA256SUMS` from its folder. Extract the ZIP and run `codesign --verify --strict "Pronuntia Companion.app"`. The package command checks that a direct host launch with an unregistered manifest fails.
4. Follow the [release checks](docs/TESTED.md#checks-before-a-public-release) on an isolated Mac. Use test accounts only with approval. Check locked Keychain access, credential changes, simultaneous Google requests, registration repair and removal. Close Terminal and the app before checking playback.

Run `npm run test:mac -- --coverage` for the Swift unit report. It uses the Xcode command line tools. The report excludes the app window, generated constants, test code, the C header and the host that runs in a separate process. The command removes temporary profiles after the report.

Keep the two file-based Keychain calls in [KeychainAccess.h](companion/macos/KeychainAccess.h). The compiler treats warnings as errors outside these two compatibility functions. Test each credential edit against its original revision. If the app cannot read the record, it must block the edit. Disconnect and reconnect without changing the record. The old Firefox selection must fail before any provider request.

The default signature is ad hoc and the build stays local. Distribution requires a stable Developer ID Application identity. With approval, set `PRONUNTIA_SIGNING_IDENTITY` to that identity for the package command. Verify the timestamp and hardened runtime. Obtain approval before [submitting to Apple for notarization](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution). Staple and validate the ticket on the app, then recreate the ZIP and its checksum. Verify the extracted app on another Mac before publication. Do not distribute the test host.

### Check a provider connection

First use **Check companion** or **Check helper** in the extension. Both run locally. **Check provider** then tests your saved voice with the service.

For an independent check from the source folder, run `npm run check:connection -- google`, `npm run check:connection -- azure`, or `npm run check:connection -- openai`. Use an interactive terminal. Enter the [credentials for that service](README.md#choose-a-speech-engine). This check uses the default voice for that provider. It writes a report under `local/connection-check-*/report.json`. A `ready` result verifies a voice listing or a session. Speech generation and billing remain untested. Run these checks only when you want to contact the service.

### Check an OpenAI session

The commands below are optional. Run them from the source folder in an interactive terminal. Keep them out of CI. Enter a key at the hidden prompt or use an existing `OPENAI_API_KEY`. Never share the key or pairing code.

1. For a local pairing check, use **OpenAI setup → Check helper** in the extension. This check sends no request to OpenAI.
2. To test the provider connection, run `npm run check:connection`. It opens a [Realtime session](https://developers.openai.com/api/reference/resources/realtime/client-events) with Marin at 0.90×. It sends no name and requests no audio. Check `local/connection-check-*/report.json` for the result.
3. Only if you agree to an API charge, run `npm run check:openai`. It requests *Eschscholzia californica* once with Marin at 0.90×. It has no automatic retry. Check `local/openai-check-*/report.json`. On success, listen to the AI-generated `poppy.wav` in that folder.

The speech report includes elapsed time and, when available, time to the first audio chunk, playback duration, and token count. It cannot confirm billing. On failure, check the error category, stage, HTTP status, and field when present. The commands omit raw provider messages. Keep the ignored `local/` files out of commits and release packages.

## Prepare a release

1. Keep the Gecko ID `{67bd5ebf-5943-4784-84fe-b77d8578a0ab}` stable in the [shared identifiers](src/extension/identity.ts).
2. Check the [Firefox declaration](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/browser_specific_settings) and [privacy notice](PRIVACY.md) if page data use changes.
3. Keep the previous release outside `dist/`.
4. Run the checks in a clean checkout. Packaging runs `web-ext lint` and fails on warnings.
5. Complete the [installation and listening checks](docs/TESTED.md).
6. Update the [release notes](docs/RELEASE.md) and test log.
7. Verify all files with `shasum -a 256 -c SHA256SUMS` in `dist/release/`.

### Publish or verify a release

Restrict who can push release tags. After approval, push a tag that matches the package version with a leading `v`. The [Tagged release workflow](.github/workflows/release.yml) runs the checks on Linux and macOS. Only the publication job has write access. It rebuilds `dist/release/` and compares the file names and SHA-256 checksums with the verified build. The workflow does not sign extensions or submit them to a store.

- If the tag has no release, the job publishes the verified files and release notes.
- If the release exists, the job checks each expected file against its GitHub digest. A match leaves the release, notes and extra downloads such as the Mac source kit unchanged.
- If a file is missing, incomplete or different, investigate before publishing a correction. The workflow never replaces an asset or publishes an existing draft.

To check an existing release, select **Actions → Tagged release → Run workflow** on a branch that builds the same version and files. The manual run has read access only. It fails if the published release is missing. For a local check, run `npm run package` and then `GITHUB_REPOSITORY=robert-bryson/pronuntia node scripts/release.ts verify` with an authenticated GitHub CLI.

### Prepare Firefox signing files locally

1. Run `npm run prepare:firefox` from a clean checkout. It runs the package checks first.
2. Open `dist/signing/`. The source ZIP includes the lockfile, [build instructions](docs/FIREFOX-BUILD.md), and required build inputs. It excludes listening trials, drafts, and editorial notes. Check the review metadata before you share this archive.
3. Run `shasum -a 256 -c SHA256SUMS` there. The unsigned XPI must match the XPI in `dist/release/`. The preparation command also rebuilds the source in a temporary folder with the installed dependencies. It compares each file with the XPI.
4. For an independent check, extract the source ZIP into an empty folder. Follow its `README.md` with a fresh dependency installation.

Stop here for local use. A permanent installation needs a signed build. Before any submission, get approval and read Mozilla’s [source requirements](https://extensionworkshop.com/documentation/publish/source-code-submission/) and [distribution options](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/). Keep signed files separate. Calculate a new checksum and test restart, upgrade, removal, and recovery before distribution.

### Prepare store submissions

Run `npm run prepare:stores` after updating the package version and file names in the [submission guide](store/README.md). The command includes `prepare:firefox`. CI checks the store kit with the release and signing files. The kit remains outside the GitHub release. Keep all credentials and private reviewer information out of the repository.

The [review simulator](tools/store/review-voices.ts) uses the same local port as the terminal helper. Stop other helpers, then run `npm run review:voices` in an interactive terminal. Follow the [review instructions](store/reviewer-notes.txt). A tone confirms a test connection only. Keep this tool out of both extension archives.

#### Refresh the images

1. Run `npm run build`. Open the [capture page](tools/store/preview.html) locally. Use 100% zoom and one device pixel per CSS pixel. Load a fresh page for each fragment. The fixture loads the built content script and simulates browser storage and speech.
2. Capture 1280 × 800 pixels from the top left. Use `#listen` and play the poppy. For `#practice` play white sage and select **apiana**. For `#voice` play the poppy and open **Voice and speed**. Compare the results with the [current screenshots](store/screenshots).
3. For the silent GIF, capture `#movie` at 880 × 480. Show the speaker, **Slower**, **californica** and **Close** in order. Keep the static image for reduced motion.
4. Open the [promotional page](tools/store/tiles.html). Capture `#small` at 440 × 280 and `#marquee` at 1400 × 560. Keep both images free of text. See the [artwork notes](store/art/README.md) for icon sizes.
5. Run `npm test` and inspect the kit. Keep the existing README downloads until each public store link works.

## Restore a previous build

For an incorrect reading, revert its catalog change and prepare a patch release.

1. Remove or disable the current build.
2. Reload the page.
3. Use the [installation instructions](README.md) with the previous folder, XPI, or userscript.
4. Reload the page again.
5. Check that the correct speaker and reading are available.
