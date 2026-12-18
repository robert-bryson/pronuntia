# Firefox Add-ons

Choose **On this site** for a public listing on addons.mozilla.org. Use desktop Firefox 142 or later. Keep the existing ID `{67bd5ebf-5943-4784-84fe-b77d8578a0ab}`. Use **English (US)**, **Language Support** and the **MIT License**. The suggested slug is `pronuntia` if available. Suggested tags are pronunciation, science and accessibility.

## Listing

**Pronuntia**

Hear scientific names on iNaturalist. Slow down or practice one word at a time with a local English voice.

```text
How do you say Eschscholzia californica? Open the California poppy page on iNaturalist and select the speaker beside the scientific name. Replay it, slow it down or practice either word.

Pronuntia adds speakers beside supported scientific names on taxon pages, observations and Explore cards. The original name links still work. Use Enter or Space to play a name and Escape in the panel to close it.

Choose an English voice and speed. Compare voices using the same sample name. Pronunciations are synthesized estimates and can vary by voice.

Local speech is the default. It uses an English voice on your device. Once the page loads, playback works offline. Local speech is free and needs no account, key or helper.

Pronuntia reads scientific labels and checks the iNaturalist page address locally. It stores voice settings on this device. It has no analytics or advertising.

Online speech is optional. If you allow Website content and enable an online voice, the provider receives the text you play, including previews. Firefox may offer online English voices. Google Cloud Text-to-Speech, Microsoft Azure Speech and OpenAI require your own provider account and can charge for AI-generated speech.

Cloud speech needs a separate program. Use the terminal helper with Node.js 24 or later. On macOS 13 or later, you can also build the optional companion from source. The companion uses Firefox native messaging and stores provider credentials in Keychain. Select Local at any time to turn off online speech.

Pronuntia is independent of iNaturalist.
```

Use `firefox/icon-64.png` and the 32-pixel version where requested. Add the [screenshots, captions, support and homepage](../README.md). Use the publisher's verified contact address if requested.

## Disclosures

- Select **Yes** for source code. Upload the separate Firefox source ZIP. The XPI contains JavaScript compiled from TypeScript.
- Disclose **payment or non-free services**. The extension is free. Users who enable a cloud API may need a paid account and a separate program.
- Select **Yes** for a privacy policy. Supply the text of `PRIVACY.md` from the kit. Use its public URL when the form asks for a link.
- The manifest declares `required: ["none"]` and `optional: ["websiteContent"]`. The local engine requires no data transmission. Firefox checks the optional consent before speech text goes to a remote provider.
- `storage` keeps preferences on the device and the temporary pairing code in extension session storage. The two iNaturalist HTTPS origins allow the script to find visible scientific names and add controls.
- `nativeMessaging` is optional. Only the Mac companion uses it. The terminal helper uses an authenticated loopback socket. Provider keys stay outside Firefox.

## Version notes

```text
This version adds the poppy icon, updates the privacy notice and requires Firefox 142 or later. Local speech remains the default.
```

## Notes for reviewers

Paste the following paragraph and [the shared test steps](../reviewer-notes.txt). Provide approved test access privately as required.

```text
The source ZIP contains README.md, the lockfile and the inputs for this XPI. Use Node.js 24 and npm. Run npm ci --ignore-scripts and then npm run build. Compare dist/firefox with the unsigned XPI. The optional host org.pronuntia.speech, terminal helper and test simulator are separate from the extension. No helper or provider account is required to use local speech. The Mac option requests native messaging only when the user chooses it. The only extension-page connection allowed is ws://127.0.0.1:39761/speech for the paired helper.
```

See Mozilla’s [submission steps](https://extensionworkshop.com/documentation/publish/submitting-an-add-on/), [source requirements](https://extensionworkshop.com/documentation/publish/source-code-submission/), [listing advice](https://extensionworkshop.com/documentation/develop/create-an-appealing-listing/) and [built-in consent guide](https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/).
