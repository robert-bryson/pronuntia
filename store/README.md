# Submit Pronuntia 0.8.2

Run `npm ci --ignore-scripts` and `npm run prepare:stores` with Node.js 24 from a clean checkout. The command rebuilds `dist/`, runs Firefox lint, compares the Firefox source build with the XPI and prepares `dist/stores/`. It does not upload or sign anything.

In `dist/stores/`, run `shasum -a 256 -c SHA256SUMS` on macOS or `sha256sum -c SHA256SUMS` on Linux. The outer `pronuntia-0.8.2-submission-kit.zip` is a backup of the working files. **Upload only the files in the table to the corresponding fields.**

| Dashboard | Extension upload | Additional source upload |
| --- | --- | --- |
| [Firefox Add-ons](https://addons.mozilla.org/developers/addon/submit/distribution) | `firefox/pronuntia-0.8.2-firefox-unsigned.xpi` | `firefox/pronuntia-0.8.2-firefox-source.zip` |
| [Chrome Web Store](https://chrome.google.com/webstore/devconsole/) | `chrome/pronuntia-0.8.2-chromium.zip` | Leave empty |

## Before uploading

1. Check the [release tests](https://github.com/robert-bryson/pronuntia/blob/main/docs/TESTED.md#checks-before-a-public-release) and the build on the exact commit. Test each package in a clean desktop profile. Keep an older copy for rollback.
2. Confirm the publisher account and its public name, verified contact, two-step verification where required, legal status, countries and store agreements. These decisions belong to the publisher. Check for an existing listing before creating a new item.
3. Open the three public links below while signed out. Check that the hosted privacy notice matches `PRIVACY.md` in the kit. Verify the repository includes `tools/store/review-voices.ts`. Keep the release tag and store versions separate until approved.
4. Read the [Firefox form](firefox/listing.md) or [Chrome form](chrome/listing.md). Paste the description from the code block. Check each permission and data disclosure against this build. The store asks the publisher to certify the answers.
5. Put [the test steps](reviewer-notes.txt) in the private review field. Firefox also needs the build notes in its form. The local simulator tests pairing and audio without billing. It cannot demonstrate real provider access. [Mozilla requires review access for account-dependent features](https://extensionworkshop.com/documentation/publish/add-on-policies/). Arrange restricted test access with the reviewer where needed. Never upload personal credentials, pairing codes or live tokens with these files.

## Public links for both listings

- [Homepage](https://github.com/robert-bryson/pronuntia)
- [Support](https://github.com/robert-bryson/pronuntia/issues)
- [Privacy policy](https://github.com/robert-bryson/pronuntia/blob/main/PRIVACY.md)

## Screenshots and captions

Use these 1280 × 800 images in order for both stores. Each shows the extension on an illustrated sample page. The names and voice list are examples. The captured controls come from the built extension.

| Image | Caption |
| --- | --- |
| [01-listen.jpg](screenshots/01-listen.jpg) | Hear the scientific name of the California poppy. Replay the name at a slower speed. |
| [02-practice.jpg](screenshots/02-practice.jpg) | Select either word in Salvia apiana to practice it on its own. |
| [03-voice.jpg](screenshots/03-voice.jpg) | Preview a local English voice and set your preferred speed. |

## After approval

1. Install from each approved listing in a new profile. Check local playback, optional permissions, restart and removal. Disable manual copies before installing.
2. Replace each download button in the main README only when its public listing works. Link directly to that listing. Move the manual downloads into the existing disclosure for updates and alternative installations.
3. Record the permanent URLs and IDs. Reuse each listing and increment the package version for updates. Keep Mozilla's signed file separate from the unsigned input.
