# Pronuntia 0.8.1 engineering review

The index and working tree were clean on `main`. The review covered the 47 files in `4c4306b` against `76de270`, the commit with the [0.8.0 plan](PLAN-0.8.0.md). File and line references below point to `4c4306b`. The [previous review](REVIEW-0.5.1.md) covers 0.5.1.

All 279 original Node tests passed. The suite missed a serious consent failure. If setup paused just before the last write, a user could select Reset, see Local, then have the delayed write enable cloud speech again. A separate test showed that a click could use an account selected **after** the click. Both tests used simulated services.

The corrections below are in 0.8.1. See the [test log](TESTED.md#081-local-preview) for the measured coverage and the installation checks that remain open.

## Standards

The rule references use the original [privacy notice](../PRIVACY.md), [contributor guide](../CONTRIBUTING.md), [user guide](../README.md), [release instructions](RELEASE.md) and [0.5.1 review](REVIEW-0.5.1.md).

| Severity | Original code and rule | Problem and correction |
| --- | --- | --- |
| High | `src/platform/consent.ts` 50–55. PRIVACY 38 and CONTRIBUTING 117 require Reset to stop setup. | A late selection snapshot could overwrite a completed Reset. A second read before the write left the same gap. Reset now writes a separate marker. Both the panel and background ignore a grant that does not match that marker. |
| High | `src/platform/consent.ts` 55–61. README 152 says a failed opt-in cannot enable speech. | The final read could fail after the browser had saved the grant. Setup reported a failed save while the account remained active. Setup now distinguishes a write failure from an unverified success. It tells the user to reopen setup and check the active engine. |
| Medium | `src/platform/consent.ts` 58–59. PRIVACY 64 and REVIEW 16 tie a pairing to one selection. | A delayed call to `session.remove` could delete a newer terminal pairing. Each selection now owns a separate session key. Cleanup can delete only that key and the legacy entry. |
| Medium | `src/extension/background.ts` 70–72. PRIVACY 68–72 and CONTRIBUTING 121 limit reuse to ten minutes. | The cache returned a clip before the connection check. Advancing the test clock 601 seconds during that check still returned the clip. The lookup now follows the local proof and checks the saved reuse setting again. |
| Medium | `src/extension/consent.ts` 160–174 and `background.ts` 51–57. CONTRIBUTING 136 and RELEASE 8 require an accurate voice check. | The setup page and background read the voice separately. Changing Marin to Cedar between reads could produce a success message for the wrong voice. The background now returns the voice it actually checked. |
| Medium | `companion/macos/Credentials.swift` 48–89. PRIVACY 50–54 limits an edit to one record. | A lookup could read the first item in a search list. A broad update or deletion could affect other matches. Reads now use one user keychain. Edits verify the expected revision and use one persistent item reference. |
| Medium | `scripts/test-firefox-mac.ts` 52–65. CONTRIBUTING 128 requires test cleanup. | The timeout started after Firefox connected. A stalled launch or interrupt could leave a registration that blocked the next run. The deadline now starts before launch. Exit, interrupt and termination handlers check file identity and contents before removal. |
| Low | `companion/macos/OAuth.swift` 121–155. PRIVACY 52 sets a three-minute deadline. | A late connection got three extra seconds. Each socket read now uses the earlier of the client limit and the original sign-in deadline. |
| Low | `src/extension/consent.ts` 41–42. README 34 and RELEASE 29 describe a temporary installation. | Setup promised that the choice survived restart. It now explains that Firefox removes temporary extensions on restart. |

The record checks account for the [macOS keychain search list](https://developer.apple.com/documentation/security/ksecmatchsearchlist) and the scope of [SecItemDelete](https://developer.apple.com/documentation/security/secitemdelete%28_%3A%29). The [file-based keychain](https://developer.apple.com/documentation/technotes/tn3137-on-mac-keychains) needs two compatibility calls for the user default and background prompts. Only those calls suppress deprecation warnings. The simulated tests inspect the queries. They cannot verify real Keychain access after signing.

### Additional technical findings

- **Account replacement.** `App.swift` 177–194 treated an unreadable record like an absent one. `Credentials.swift` 79 then converted a duplicate Add into an update. The app blocks edits on a read error. Add stops on a duplicate. Test, Replace and Remove reject an obsolete revision. The app displays only the public fields from a successful save.
- **Provider error handling.** `Realtime.swift` 34–43 lost the error type when OpenAI returned a null or unfamiliar code. Both implementations now use the same test cases for authentication, access, service and quota failures.
- **Concurrent tests.** `tests/Tests.swift` used a mutable dictionary for simultaneous credential reads and writes. A lock now protects the test vault. The renewal test still runs two requests concurrently.

### Maintenance judgments

These are design judgments. The project does not prohibit the original forms.

| Possible issue | Original example | Change |
| --- | --- | --- |
| Duplicate code | The setup page and background both read `providers[provider].field`. | Read the checked voice once. Return it with the result. |
| Repeated conditions and primitive arguments | `Speech.swift` 48–105 used `let google = provider == .google` and an empty default token. | Separate the Google and Azure operations. Share the response limit check and voice-list validation. |
| Ambiguous name | `item.location` meant a project or a region. | Use `project` and `region` at the request boundary. Keep the stored field name to read existing records. |
| Repeated groups of fields | Refresh copied `location`, `clientID`, `clientSecret` and `revision`. | `Credential.renewed` changes just the token. |
| Duplicate architecture rules | Both Mac scripts tested `process.arch === 'arm64'`. | The compiler and packager now share `macArch`. |
| Long function | `native.ts` handled `m.kind === 'chunk'` inside the port state machine. | A separate function validates chunk order, size, encoding and the final byte count for one clip. |

## Spec

Each quotation is from the [implementation plan](PLAN-0.8.0.md). Some cases also violate a project rule above. The two checks answer separate questions.

### Incorrect behavior

| Severity | Plan requirement | Problem and correction |
| --- | --- | --- |
| High | Line 81, “refusal, Reset or revocation in another tab wins over an unfinished setup.” | `src/platform/consent.ts` let a delayed native or manual setup complete after Reset. Refusal also left pending approvals valid. A new marker invalidates old attempts. A refusal preserves an already confirmed selection when it still matches. |
| High | Line 75, “Recheck both grants, the provider, the connection and the saved selection ID before sending text.” | `src/audio/pcm.ts` 64–68 and 95, `preferences.ts` 118–132 and `background.ts` 63 and 92–98 did not bind a click to its selection. A delayed audio start could use a new account or connection for the same provider. The player captures the ID before resuming audio. The background rejects a missing or stale ID. |
| High | Line 68, “a temporary loopback callback during sign-in only”. | `OAuth.swift` 141–165 called `shutdown` on the listener. The worker still waited two seconds after cancellation on the test Mac. A poll error could also lead to a blocking accept. The worker now checks cancellation at intervals of at most 100 ms. It uses nonblocking sockets and closes them before it returns. |
| Medium | Line 65, “Distinguish authentication, model access and quota failures.” | `Realtime.swift` 34–42 ignored a useful error type. `Speech.swift` 92 reported malformed voice metadata as a network error. The new tests cover null codes, unknown codes, invalid JSON and missing voice fields. |
| Medium | Line 79, “deletes the selected Keychain item.” | `Credentials.swift` 48–89 did not bind the operation to the selected record. A stale Remove now fails before deletion. |

### Partial requirements

| Plan requirement | Problem and correction |
| --- | --- |
| Lines 27 and 52, “Accept cancellation” and “Abort on … permission loss”. | `src/extension/consent.ts` 164–168 discarded the terminal check's cancellation handle. A provider check could run for 23 seconds after Reset. The background now owns and cancels both types of provider check. |
| Line 78, “Check local status before a cache hit.” | `src/extension/connection.ts` 28–31 accepted a cached terminal clip without proving the helper still had the code. A restarted helper now requires pairing again. A cache hit sends no text to the helper. |
| Lines 91 and 79, “reinstalling or removing the companion cannot silently activate a cloud engine” and “Explain the difference in both places.” | `App.swift` 98–103 and `Registration.swift` 52–55 allowed Disconnect and reconnect to reuse the original approval. The revision now includes a new registration identifier on reconnect or move. An in-place update preserves the registration. Both interfaces explain Reset and Remove. |

### Behavior outside the plan

Line 78 says “Clear clips and stop pending work on changes.” In `src/extension/background.ts` 74–76, any native failure could erase regular clips. A failed private request could cause a later paid request in a regular tab. An unrelated failure now leaves the regular cache intact. A missing or replaced account still clears it.

**Totals** — Standards found 9 rule violations, worst at high severity for a late write that reversed Reset. Spec found 9 issues, worst at high severity for a click that could charge a different account.
