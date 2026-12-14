# Contributing

## Propose a pronunciation

Use the [issue form](.github/ISSUE_TEMPLATE/pronunciation.yml) with a public taxon URL, exact scientific spelling, rank, locale, pronunciation convention, stress guide and supporting sources. Avoid observation links, personal locations and recordings of others. A different regional reading can coexist with the current one.

The pilot listening list is in [the test log](docs/TESTED.md). The [SDSU research queue](research/sdsu.json) is for manual research only. Follow the [media policy](CREDITS.md).

## Edit a reading

1. Start from [the California poppy draft](catalog/entries/48225-eschscholzia-californica.json). Use one JSON file per ID and spelling in `catalog/entries/`. Preserve case and Unicode NFC. Omit rank tokens from the name, retain the epithets and set the correct rank. Set `allowNameOnly` to false unless confident that spelling and rank alone are unambiguous.
2. Use a unique variant ID, locale such as `en-US`, a convention, and public HTTPS references. Write the stress guide in `hint`. Use optional plain-text `speakAs` for the synthesizer. A written hint can stand alone. A per-word guide in `words` has `word`, `hint` and `speakAs` fields. Keep practice words identical to displayed tokens. Keep the variant in `draft` with `primary` false.
3. A maintainer checks the sources and spelling, listens on two local voices and documents both results in the review. Record disagreements as editorial notes or add separate variants. After approval set `state` to `reviewed` and add `reviewedBy` and `reviewedOn` using YYYY-MM-DD. Each locale with reviewed readings needs exactly one primary across all conventions.
4. Run `npm run validate`, `npm run typecheck`, `npm test`, `npm run test:browser` and `npm run package`. Review the diff and credits. Only reviewed data is eligible for shipping. The player selects US English by default. Test both the ID-based and name-only paths before opting into name-only use.

[The schema](contracts/entry.schema.json) and compiler enforce structure, uniqueness, dates, normalization, safe HTTPS links and primary counts. The compiler registers the custom format `safe-https`. Human review is still needed for pronunciation quality and permission to distribute material.

## Optional audio

The pilot accepts original or explicitly licensed CC0 1.0 or CC BY 4.0 media. Document permission first. Listen to the exact file and verify the name, convention, author and any edits. Use one clip per reviewed variant. Put the approved asset under `catalog/audio/` with a lowercase slug, and reference it as `audio/slug.wav`. Audio files are ignored by default. Stage only the specific approved file explicitly after review.

Use a canonical 44-byte header with mono 16-bit PCM, 8–48 kHz, 100–10,000 ms, at most 1 MiB. Supply all fields of `$defs.clip`, including the source page, attribution, creator, edits, license, byte count, duration in rounded milliseconds, SHA-256 and a separate sound review. Check the digest with `shasum -a 256`. This intentionally small format allowlist keeps the build independent of external decoders.

The build adds only verified paths to [web accessible resources](https://developer.chrome.com/docs/extensions/reference/manifest/web-accessible-resources) for the two matched hosts. Check the actual clip under the site's content policy, then simulate a missing file, a decode failure and blocked autoplay. Verify that the source label changes on speech fallback. The userscript retains the guide without a media path.

## Report a bug

Include browser, OS, voice name, whether offline, and a minimal synthetic label or reproduction. Never include a logged-in DOM dump. Add a failing case to `fixtures/dom-cases.json` for selector drift or `fixtures/resolution-cases.json` for lookup changes. Expected DOM tuples are ordered as name, rank, taxon ID and identity conflict. Preserve duplicate labels.

## Release and rollback

Keep the Gecko ID `{67bd5ebf-5943-4784-84fe-b77d8578a0ab}` in [the build script](scripts/artifacts.ts) stable across releases. Review the [Firefox data collection declaration](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/browser_specific_settings) and [privacy notice](PRIVACY.md) together whenever handling of page data changes. Run `npm run build` followed by `npm run lint:firefox`. Packaging also runs this check and fails on warnings.

Run checks on a clean checkout. Install the Chromium extension, temporary Firefox extension and userscript one at a time, smoke-test the public site, record targets and listening results, and update the release notes. Retain the previous release outside `dist/`. After review, a Git tag matching the package version with a leading `v` triggers the release workflow on GitHub. Protect release tags and restrict who can push them. The write token is used only for publishing on the tag job.

For a bad reading, revert the record and ship a patch. For a local rollback, remove the current build and refresh the page. Load the previous Chromium folder, load the previous Firefox XPI through **Load Temporary Add-on…** or replace the userscript contents. Refresh again.
