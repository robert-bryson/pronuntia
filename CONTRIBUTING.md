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

The compiler checks URL syntax offline. Use a domain name with at least two parts. Do not use an IP address, local host, embedded credentials, control characters, or backslashes. The check cannot confirm the destination or detect a redirect to a private address.

## Compare two pronunciations

1. Run `npm run listen` in the project folder.
2. Open `local/listening.html` in a desktop browser. The page works offline after the build.
3. Select a name, local English voice, and speed. Start with California poppy.
4. Play the scientific spelling and the experimental proposal. You can edit the proposal. Repeat both samples after an edit.
5. Check stress, syllables, and word boundaries against a source. Enter its public HTTPS address. The suggested links are research leads.
6. Enter the browser and OS. Choose the outcome and verdict. Explain the decision.
7. Select **Add trial**. The summary uses the latest result per name for each system and voice.
8. Select **Export JSON** before you close the page. The export includes every saved row.
9. Repeat on a second system with a different local voice. Compare the two exports. If a respelling causes a new error, revise it or retain only a verified hint.

The [listening tool](tools/listening/main.ts) keeps trials in memory. It cannot approve a reading or change the catalog. Keep exports outside Git. The [NC State guide](https://plants.ces.ncsu.edu/plants/eschscholzia-californica/) and the draft differ in their endings. Compare both before proposing an edit.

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
- Run the [test and package commands](README.md#test-and-package). Inspect the changes and generated credits.

## Prepare a release

1. Keep the Gecko ID `{67bd5ebf-5943-4784-84fe-b77d8578a0ab}` stable in the [build script](scripts/artifacts.ts).
2. Check the [Firefox declaration](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/browser_specific_settings) and [privacy notice](PRIVACY.md) if page data use changes.
3. Keep the previous release outside `dist/`.
4. Run the checks in a clean checkout. Packaging runs `web-ext lint` and fails on warnings.
5. Complete the [installation and listening checks](docs/TESTED.md).
6. Update the [release notes](docs/RELEASE.md) and test log.
7. Verify all files with `shasum -a 256 -c SHA256SUMS` in `dist/release/`.

On GitHub, pull request checks have read access. A tag that matches the package version with a leading `v` starts the release workflow. Restrict who can push release tags. Only the publication job has write access. The workflow does not sign extensions or submit them to a store.

## Restore a previous build

For an incorrect reading, revert its catalog change and prepare a patch release.

1. Remove or disable the current build.
2. Reload the page.
3. Use the [installation instructions](README.md) with the previous folder, XPI, or userscript.
4. Reload the page again.
5. Check that the correct speaker and reading are available.
