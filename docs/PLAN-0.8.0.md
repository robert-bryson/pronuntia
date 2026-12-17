# Pronuntia 0.8.0 implementation plan

**[0.8.0 local preview](RELEASE.md).** Checked items have an implementation and local test evidence. The installed Firefox, Keychain and signing checks remain open. See the [test log](TESTED.md).

This plan changes how Firefox reaches Google Cloud TTS, Microsoft Azure Speech and OpenAI. **Local stays the default.** Local and browser voices work without the companion.

## What changes for the user

1. Put **Pronuntia Companion** in Applications. Open it once and select **Connect to Firefox**.
2. Configure the providers you use in the Mac app. Close the app.
3. In Pronuntia, open **Voice and speed**, select a cloud provider and choose **Use Mac companion**. Read the disclosure about speech text and charges. Grant the requested permissions.
4. Select **Check companion** for a local test. **Check provider** contacts the selected provider without sending a name or requesting audio.
5. Select **Replay** on iNaturalist. Firefox starts the companion for the request. It exits when the connection closes.

Normal playback needs no terminal window, pairing code, separate Node.js installation or login item. A locked Keychain, revoked credentials or an expired Google grant can require attention. Display the specific recovery action. Never retry paid speech automatically.

## Design decision

Use one Swift app with two launch modes. Opening it from Finder shows settings. Firefox starts the same signed executable in the background for [Native Messaging](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Native_messaging). The background mode reads only the selected provider's credentials. It cannot display, export, replace or delete them through Firefox.

Keep the [current terminal connection](../src/extension/relay.ts) available by explicit choice. Chromium keeps its existing helper. The userscript keeps browser voices only. A failed connection must never switch providers or connection methods.

| Module | Responsibility |
| --- | --- |
| [Panel and audio](../src/audio/pcm.ts) | Keep voice preferences, speed, Preview, Compare, Retry, cancellation and the existing audio fades. |
| [Extension background](../src/extension/background.ts) | Validate the sender, check consent and control the audio cache. Route each request through the selected connection. |
| [Connections](../src/extension/connection.ts) | Give the native and terminal adapters the same interface for local status, provider check and speech. Accept cancellation and a final authorization check. Return the existing [typed results](../src/audio/cloud.ts) or a safe setup error. |
| [Mac app](../companion/macos/) | Register the host, manage Keychain items, validate messages and make provider requests with Swift and URLSession. |

Swift keeps the installed companion self-contained. It adds a second implementation of the provider requests. Maintain one set of synthetic requests, responses and expected results for Swift and the [TypeScript helper](../tools/speech/main.ts). Require both implementations to pass them before changing a provider.

## Delivery order

The initial estimates exclude external reviews, signing accounts and provider approvals.

### 1. Prove Firefox can start and stop the app · 1–2 days

- [x] Build a minimal host that reports its protocol version and returns a synthetic clip. Use a test extension ID, separate host name and disposable Firefox profile. Use no real keys.
- [x] Register a [per-user native manifest](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Native_manifests) at `~/Library/Application Support/Mozilla/NativeMessagingHosts/org.pronuntia.speech.json` for production. Use the absolute executable path, `stdio` and only the existing Gecko ID `{67bd5ebf-5943-4784-84fe-b77d8578a0ab}` in `allowed_extensions`. Read the Gecko ID for both manifests from one build setting.
- [x] In [the Firefox build](../scripts/artifacts.ts), declare [optional `nativeMessaging`](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/optional_permissions). Open one [`runtime.connectNative` port](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/runtime/connectNative) per operation from the background script. Keep the two iNaturalist hosts unchanged.
- [ ] Verify launch arguments, manifest ownership and path. The Firefox allowlist covers browser launches. A local program can supply the same arguments. Prototype a [code signature check](https://developer.apple.com/documentation/Security/code-signing-services) for the actual launcher on supported Macs. Test that invoking the host directly cannot read a key or make a billable request. If launcher identity is unreliable, resolve authorization before using real credentials.

**Pass when** the Mac app is closed, the terminal helper is stopped and a click plays the test clip. A different extension ID must fail. Disconnect must stop the host. Local playback must start no process.

### 2. Deliver a complete clip safely · 2–3 days

Firefox limits each [message from a native app](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Native_messaging#app_side) to 1 MB. The current limit of 20 seconds of mono 24 kHz PCM16 is 960,000 bytes. Base64 expands that to 1,280,000 bytes before JSON. A single response would fail on longer clips.

- [x] Define versioned JSON messages with a request ID and an unsigned 32-bit length in native byte order. Count UTF-8 bytes. Limit browser requests to 8 KiB. Handle partial reads and writes. Reserve standard output for protocol frames.
- [x] Exchange version and provider status before sending any text. Accept only status, voice check or synthesis. Revalidate provider, voice, rate, text and reviewed IPA in the host. Reject unknown fields, URLs, file paths and commands.
- [x] Split validated audio into numbered chunks of at most 192 KiB of raw PCM. Require a final byte count. Reject missing, duplicate, out-of-order, malformed or oversized data. Reassemble in the background and give [the player](../src/audio/pcm.ts) one complete clip.
- [x] Keep the existing 20-second provider timeout within the player's 25-second start limit. Abort on Escape, tab close, a new request, permission loss or a broken connection. Discard late replies.

**Pass when** the maximum clip round-trips byte for byte. An interrupted clip produces no playback or cache entry. Two tabs cannot exchange responses.

### 3. Save credentials and connect providers · 4–7 days

- [ ] Use Apple's [Keychain Services](https://developer.apple.com/documentation/technotes/tn3137-on-mac-keychains) with one device-local record per provider. Verify signing and entitlements early. Test the app's access in both launch modes, including after an update. Keep secrets out of extension storage, manifests, command arguments, logs, reports and crash messages.
- [x] Give the Mac app **Add**, **Replace**, **Test** and **Remove** controls. Return only configuration status and an opaque revision to Firefox. Change the revision on replacement or deletion. A locked or inaccessible record must stop the request.
- [x] Start with Azure and one voice. Match the [regional request and PCM behavior](../tools/speech/rest.ts). Then implement [OpenAI session checks and speech](../tools/speech/realtime.ts), followed by Google synthesis. Keep fixed destinations, response limits, redirect protection and safe error messages. Use the existing voice lists and tests for each provider.

| Provider | Setup in the companion | Recovery |
| --- | --- | --- |
| Microsoft Azure Speech | Enter the resource key and region. | Check the region and replace a rejected key. |
| OpenAI | Enter the API key. | Distinguish authentication, model access and quota failures. |
| Google Cloud TTS | Enter the project ID. Sign in with [desktop OAuth and PKCE](https://developers.google.com/identity/protocols/oauth2/native-app) in the system browser. Store the refresh token in Keychain. | Renew short-lived access tokens in memory. Offer **Sign in again** if renewal fails. |

Google needs a desktop OAuth client and a project with Cloud Text-to-Speech enabled. Explain the [Cloud Platform scope](https://docs.cloud.google.com/text-to-speech/docs/reference/rest/v1/text/synthesize#authorization-scopes) before sign-in. Use a verified state value, a temporary loopback callback during sign-in only and an expiry deadline. Serialize refreshes across simultaneous launches. Google's [token expiration rules](https://developers.google.com/identity/protocols/oauth2#expiration) can limit an external app in testing to seven days. The simulated renewal tests pass. Confirm live sign-in and renewal before distribution.

**Pass when** synthetic credentials survive app restart, rotation invalidates old requests and removal blocks reuse. Confirm that neither check generates speech. Test Google renewal, revocation and simultaneous requests with simulated responses.

### 4. Make the connection an explicit choice · 2–3 days

- [x] Add **Mac companion** and **Terminal helper** to [setup](../src/extension/consent.ts) on macOS Firefox. Explain which provider receives the text. Keep the existing terminal instructions accessible. Show separate messages for a missing app, outdated protocol, denied permission, locked Keychain, missing credentials and provider rejection.
- [x] Request native access only from a trusted setup action. Keep Firefox's [Website content consent](https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/) for remote speech. Recheck both grants, the provider, the connection and the saved [selection ID](../src/platform/consent.ts) before sending text. Limit settings actions to the extension page. Keep the top-frame checks for playback.
- [x] Preserve 0.7 voice and speed preferences. Treat an existing cloud choice without a connection field as manual. Never turn a session pairing into persistent companion consent. Save a native choice only after explicit provider opt-in and a successful local check. Never import terminal credentials.
- [x] Bind each native selection to the provider and credential revision. Require confirmation if a different account replaces it. Token renewal for the same account keeps the revision. Store no native pairing secret. Keep the manual code in extension session storage.
- [x] Scope [OpenAI reuse](../src/extension/cache.ts) to the connection, selection ID and credential revision. Check local status before a cache hit. Clear clips and stop pending work on changes. Keep reuse off by default and disabled in private tabs.
- [x] **Reset** returns to Local and clears saved choices, pairings and cached clips. **Remove** in the Mac app deletes the selected Keychain item. Explain the difference in both places.

**Pass when** refusal, Reset or revocation in another tab wins over an unfinished setup. No text leaves after the change. A previously authorized user can play again after a restart without entering a code.

### 5. Verify installation, updates and rollback · 2–3 days

- [x] Add a macOS job alongside [the Linux checks](../.github/workflows/checks.yml). Run Swift tests with fake credentials and providers. Exercise the packaged executable over real pipes. Keep all existing Node, browser, lint and archive checks. Keep the companion outside the XPI and Firefox source ZIP.
- [x] Test macOS registration with paths containing spaces, a moved app, repair, an update and uninstall. Write the manifest atomically. Never overwrite an unrelated registration. Remove only Pronuntia's registration. Offer separate deletion of saved credentials before uninstall.
- [ ] In a clean Firefox profile, start with [California poppy](https://www.inaturalist.org/taxa/48225-Eschscholzia-californica). Check offline Local, opt-in, Preview, Replay, Slower, comparison, Escape, provider changes and two tabs. Verify no background listener remains. Run simulated providers first. Record any authorized live checks separately.
- [x] Update the release, setup, privacy and test documents. Check the unsigned XPI and local Mac signature separately.
- [ ] A [temporary Firefox copy](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) disappears on restart. Test restart with a [signed, self-distributed extension](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/). Complete [Developer ID signing and notarization](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution) for Mac distribution. Keep external submissions subject to owner approval.

**Rollback.** Select Local, then explicitly select the terminal helper if needed. Keep the 0.7.0 archives and matching helper available. Test reverting to those files and pairing again. Verify that reinstalling or removing the companion cannot silently activate a cloud engine.

**Release target.** With the signed extension installed, restart Firefox and the Mac. Leave Terminal and the app window closed. An opted-in user can play a name with the saved voice. A new user can play locally without granting either optional permission. Record any unverified provider or installation path in the test log before release.
