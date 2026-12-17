# Pronuntia 0.5.1 engineering review

The working tree and index were clean at `e3ac973` on `main`. There were no untracked files. The review therefore covered the latest change, 0.5.0, against 0.4.2 at `5a7be1d`. That change touched 44 files. Line numbers below refer to `e3ac973`.

All 201 original tests passed. Those tests checked consent before a request started. They missed what happened when the user changed a setting while the helper was still connecting. A regression test reproduced delivery of the scientific name to a simulated helper **after Firefox permission was revoked**. No test used a paid account.

See the [test log](TESTED.md#051-local-preview) for results and limits. The [previous review](REVIEW-0.4.1.md) covers 0.4.1.

## Standards

The project documents at `e3ac973` supply the rules in this table. All seven findings have fixes in 0.5.1.

| Severity | Original code and rule | Fault and correction |
| --- | --- | --- |
| High | `src/extension/background.ts` 23–37 and 42–59, `src/extension/relay.ts` 33–37, `src/platform/preferences.ts` 97–102. CONTRIBUTING 104 and PRIVACY 30–34 require revocation to stop remote speech. | Delay the helper proof and revoke the Firefox grant. The background had already read the code. It sent the name after revocation. A failed speed save could also suppress the switch to Local. The background now aborts pending requests. The relay checks the active pairing and permission again before it sends text. Tabs apply the engine change even with unrelated unsaved edits. |
| High | `src/extension/consent.ts` 51–71. CONTRIBUTING 96 and PRIVACY 42 require Reset to clear pairing. README 111 rules out playback after failed opt-in. | Select Reset in a second tab during setup. The late proof selected OpenAI again. Separately, a failed write after a browser restart could activate a new code against the remembered engine. Each selection now has an identifier. Setup checks the previous selection and writes the matching local identifier last. A failed save removes its own provisional code. |
| Medium | `src/platform/preferences.ts` 97–102 and 146–151. README 68 and 84 require a shared choice and no remote provider substitution. | Change only the remote voice in one tab. A second tab kept Automatic and could send text to another provider. Tabs now process individual settings changes. Playback checks the saved voice identifier even if a tab missed the event. |
| Medium | `src/main.ts` 13–18. ROADMAP 102 applies late settings to the next request. | Start a local reading before storage returns a remote engine. The first request stopped. A request now keeps its controller through completion or recording fallback. An explicit engine change still stops playback. |
| Medium | `src/main.ts` 41–43 and 67–72, `src/ui/panel.ts` 48–54, 74 and 113–150. README 125 requires Retry to keep the word and speed. PRIVACY 24–26 limits playback to the user's choice. | After a failed slow reading, a page-generated click could replace the heading or speed before the remote check. The panel now rejects the event before changing the active name, reading, or word. Retry stores the failed item and speed together. |
| Medium | `tools/openai/main.ts` 35. CONTRIBUTING 105 excludes pairing codes from logs. | Start the helper with an environment key and redirect standard output. The log received a usable code. The helper now checks the output terminal before it reads the key or starts the listener. |
| Low | `src/extension/background.ts` 26, 32–34 and 57–59, `src/extension/consent.ts` 63–67. ROADMAP 102 puts browser storage in `src/platform/`. | Two extension contexts handled the same storage keys independently. The [consent store](../src/platform/consent.ts) now owns the saved selection, session code and invalidation checks. |

[Firefox can report unchanged storage keys](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage/StorageArea/onChanged). The store compares old and new values. An explicit Reset still gets a new identifier when Local is already active. The temporary code stays in [session storage](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage/session).

### Additional technical findings

These three findings came from code and dependency checks. They are separate from the documented rules.

- **Medium · Audio validation.** In `tools/openai/realtime.ts` 60, Node accepted a valid base64 prefix with trailing junk. The helper now rejects non-string, empty, and malformed audio chunks. The tests also check incomplete audio, size limits, cancellation, and stale playback callbacks.
- **Medium · Catalog validation.** In `src/audio/openai.ts` 12, the helper enforced the length limit after the resolver expanded ×. The catalog checked only the source value. A 299-letter string followed by × passed validation and then exceeded the limit. The compiler now checks normalized speech for the full reading and each practice word.
- **Medium · Development dependencies.** The first full npm audit reported eight moderate findings in the `web-ext` dependency tree. The production audit was clean. The affected components were `css-what` 6.2.2 ([parser](https://github.com/advisories/GHSA-2xp8-p559-r942), [escaping](https://github.com/advisories/GHSA-4x64-245j-54h4), [serialization](https://github.com/advisories/GHSA-9j36-46c5-8qff)) and `minimatch` 10.2.6 under `multimatch` ([matching](https://github.com/advisories/GHSA-g3hv-75wg-m249), [escaping](https://github.com/advisories/GHSA-c859-jr93-m5j4)). Scoped overrides select 8.1.0 and 11.0.13 respectively. Both cross major versions. Remove the overrides when upstream accepts fixed versions. Repeat the clean install, audit, Firefox lint, and package checks.

### Maintenance judgments

These are design judgments. The project has no rule against the original forms.

| Possible issue | Original location | Correction |
| --- | --- | --- |
| Duplicate engine labels | `src/ui/panel.ts` 109 and `src/extension/consent.ts` 68 | Use one map for the selection messages. |
| Repeated engine checks | `src/main.ts` 29–34 | Select a controller once for each request. Keep the OpenAI timeout with its audio port. |
| Fragile DOM traversal | `src/ui/settings.ts` 124–129 | Keep the field label and caption when creating the selector. Update the caption directly. |
| Unclear voice indexes | `tests/audio.test.ts` 377–397 and 422 | Name the selected voice and the alternatives. Remove the selected voice by identity. |
| Duplicate browser fixtures | `tests/browser.ts` 206–220 and 252–270 | Use one simulated voice list and capture both speech text and request rates. |
| Duplicate rate constants | `src/audio/openai.ts` 6 and 13, `src/audio/controller.ts` | Derive supported rates and the request type from the playback presets. |

## Spec

The 0.5 request called for a local default, opt-in browser voices, and OpenAI with the user's own key. The implementation provided all three. The following four behaviors conflicted with the stated contract. This list overlaps the standards review.

| Original requirement | Reproduction | Resolution and test |
| --- | --- | --- |
| PRIVACY 32 and 42. “Select **Local** or **Reset** under **Voice and speed** to turn off remote speech.” | Start pairing, reset from another tab, then finish the handshake. The late result enabled OpenAI. | Fixed. [Setup tests](../tests/extension.test.ts) interrupt the handshake and the session write. They also cover Reset while Local is already active. |
| README 111. “A failed remote opt-in cannot start remote playback.” | Retain the OpenAI preference, clear the session and fail the final local write during reconnection. The new pairing still worked. | Fixed. A request requires matching local and session identifiers. [Storage tests](../tests/extension.test.ts) check failed saves, cleanup errors and a newer replacement pairing. |
| README 68. “The extension remembers your choice across iNaturalist tabs.” | Select a specific online voice while another tab still shows Automatic. The stale tab could use another provider. | Fixed. [Preference tests](../tests/preferences.test.ts) check voice-only edits, missed events and failed saves. A mismatch blocks playback. |
| PRIVACY 32 and 34. “Switching engines or closing the panel stops current playback.” “Revocation also switches the extension to Local.” | Revoke permission after a request starts but before the helper returns its proof. The name reached the helper. | Fixed. [Background tests](../tests/extension.test.ts) hold the final proof and check the messages received after Reset, revocation, and a missed notification. The positive control delivers one request. |

The patch keeps the existing hosts, Gecko ID, and engine choices. Unreviewed readings remain in the listening tool. Remote audio quality, live installations of 0.5.1, and signed distribution remain unverified.

**Summary** — Standards had 7 findings, 3 additional technical findings and 6 maintenance judgments. The largest standards risk was delivery after permission loss. Spec had 4 findings. The largest spec risk was a stale setup that reversed Reset.
