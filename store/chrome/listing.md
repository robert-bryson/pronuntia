# Chrome Web Store

Use **New item** for the first submission. Upload the Chromium ZIP in the [submission guide](../README.md). Check the title and short description that Chrome reads from the manifest. The listing is in English (US). Select **Education** and **Public** for a public launch. The extension is free. External cloud providers can bill the user separately. No in-extension purchase or subscription is sold by Pronuntia.

## Listing

**Pronuntia**

Hear scientific names on iNaturalist. Slow down or practice one word at a time with a local English voice.

```text
How do you say Eschscholzia californica? Open the California poppy page on iNaturalist and select the speaker beside the scientific name. Listen to both words, slow them down or practice just one.

Pronuntia adds a small speaker to supported names on taxon pages, observations and Explore cards. You can still select the name to open its link. Press Enter or Space on a speaker to play a name. Press Escape in the panel to close it.

Choose an English voice, set the speed and compare the same sample with different voices. Pronunciations are synthesized estimates. They can vary by voice.

Local speech is the default. It uses a voice installed on your device. You can play a name offline after the page loads. No account, API key or helper is required for local speech.

Pronuntia reads scientific labels and checks the current iNaturalist page address locally. It saves voice preferences on this device. It has no advertising or analytics.

Online speech is optional. If you enable it, the selected provider receives the text you play, including previews. Your browser may offer online English voices. Google Cloud Text-to-Speech, Microsoft Azure Speech and OpenAI use AI-generated speech. These services require your own provider credentials and a separate local terminal helper with Node.js 24 or later. API charges may apply. Enter only the temporary pairing code in the extension. Select Local at any time to turn off online speech.

Pronuntia is independent of iNaturalist.
```

Use the [public links and screenshots](../README.md) and `chrome/icon-128.png`. Upload the [small tile](440x280.jpg) and the [marquee](1400x560.jpg) in their respective fields. Leave video and verified site blank unless separately available.

## Privacy practices

**Single purpose**

```text
Help people hear and practice the pronunciation of scientific names displayed on iNaturalist.
```

**Storage**

```text
Save voice, speed, engine and consent settings on this device. Keep the temporary local helper code in extension session storage. A change in one tab must also stop an obsolete selection in other tabs.
```

**Site access**

```text
The content script reads visible scientific labels, taxon links and the current page address on https://www.inaturalist.org/* and https://inaturalist.org/* to place speakers and identify the correct name when the page changes. It runs in the top frame. It sends no page URL, account details, photos or observation ID with a speech request.
```

**Remote code** — No. All executable code ships in the ZIP. The optional helper returns status or PCM audio. The extension never downloads code to run.

**Data types** — Disclose the following uses, including local processing. Confirm the exact labels against the live form.

- **Website content** — Scientific labels, rank and nearby links. The selected voice receives the text the user plays. Previews and comparison samples can also go to the chosen provider.
- **Web history** — The script checks the current iNaturalist URL locally to identify the taxon page. It keeps no browsing log and requests no history permission.
- **Authentication information** — A temporary pairing code authenticates the local helper. The code stays in extension session storage. The extension exchanges proofs on loopback. Provider keys stay outside Chrome.
- **User activity** — Voice trials, optional ratings and start times are visible in the current panel until cleared or reloaded. Pronuntia does not track browsing behavior or send analytics.

The local connection uses an authenticated loopback WebSocket. Its messages are unencrypted on this computer. The helper connects to cloud APIs over TLS. Browser voice delivery depends on Chrome and its provider. Review the [secure handling requirements](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq) and [Limited Use restrictions](https://developer.chrome.com/docs/webstore/program-policies/limited-use) before certification.

## Review and distribution

Paste [test instructions](../reviewer-notes.txt) into **Test instructions**. Keep any approved private test access separate. Review the distribution settings. To coordinate publication, disable automatic publication after review before submitting.

Check the official [store listing](https://developer.chrome.com/docs/webstore/cws-dashboard-listing), [image specifications](https://developer.chrome.com/docs/webstore/images), [privacy practices](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy) and [test instructions](https://developer.chrome.com/docs/webstore/cws-dashboard-test-instructions).
