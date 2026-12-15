# Pronuntia 0.4.1 engineering review

The index, working tree, and untracked file list were empty at `60cd508` on `main`. This review covers the six commits after the roadmap at `4f46ddd`. The review used `git diff --merge-base 4f46ddd` and checked the untracked file list separately. Source line numbers refer to `60cd508`.

All 149 original tests passed. They missed lost settings and incorrect listening results. One test even required the tool to accept a verdict from the previous voice. The [test log](TESTED.md) records the new checks and the limits of the browser tests. See also the [0.1.2 review](REVIEW-0.1.2.md).

## Standards

The rules below come from the project documents at `60cd508`. All nine findings have code or documentation fixes.

| Severity | Original location and rule | Reproduction and correction |
| --- | --- | --- |
| Medium | `tools/listening/samples.ts` 1–18. Contribution guide 27 and 42. Speech text is optional. | Removing `speakAs` from the poppy JSON broke TypeScript and three tests. The build now selects the reading from validated records by ID and name. A hint-only reading leaves the proposal empty for manual entry. |
| Medium | `tests/listening.test.ts` 50–62. Previous review, Spec, “A maintainer can add a reading by changing data alone.” | The checks rejected a reviewed manzanita proposal containing `ark toh staf` and paths such as `audio/preview.wav`. Tests now use synthetic draft markers. The release check excludes tool directories and files. |
| High | `src/ui/settings.ts` 22 and `src/platform/preferences.ts` 38–60. Roadmap 101. Apply late settings to the next request. | Changing speed during load replaced the saved voice and playback mode. A stale tab could reverse Reset. Even a fresh read before each full write lost simultaneous edits. The store writes separate keys for edited fields and queues changes in each tab. |
| Medium | `src/ui/panel.ts` 54 and 75. README 73. Show a warning for a missing voice. | Remove the selected voice after a blocked request without sending a voice event. Retry used Automatic but still displayed the removed voice. All panel requests now refresh the voice list and warning. |
| Low | `PRIVACY.md` 24 and `tools/listening/main.ts` 169–176. Contribution guide 41. Export all saved rows. | The notice said export ended storage in memory. Export copies the rows. The revised notice explains repeat exports, the voice identifier, and when the page clears the rows. |
| Medium | `tools/listening/main.ts` 61 and 91. README 62. Say “cross” for ×. | The tool sent a literal × in an edited proposal. The tool now uses the same normalization as the resolver. It exports the text submitted for playback. |
| Medium | `tools/listening/main.ts` 56–59 and 119–134. Contribution guide 40. Count results per system and voice. | Two distinct voices with identical display names shared one summary. The tool now groups by the system and voice identifier. The selector distinguishes matching labels. |
| Low | `src/main.ts` 12 and 55–65. README 75. Keep userscript settings until reload. | Back restored the cached document with default settings. The userscript now restores its in-memory choices with the document. It stops speech and removes controls on page exit. |
| Medium | `src/audio/controller.ts` 48–57. README 79–81. Keep Retry available. | A change from waiting to unsupported cleared the timer and left Retry disabled. The controller now reports the missing capability and enables manual retry. It never starts speech from a voice event. |

### Maintenance judgments

These five judgments concern code clarity and test design. They are separate from the documented rules.

| Judgment | Original code | Change |
| --- | --- | --- |
| Possible duplicated code | `tools/listening/main.ts` 61 and 91 repeated `side === 'a' ? sample().spelling : proposal.value.trim()`. | Capture the side, speech text, and rate once. A late callback cannot substitute a later edit. |
| Possible mysterious name | `tests/listening.test.ts` 57–58 used `at(-2)` and `at(-4)` to identify the hybrid and variety. | Look up each example by its scientific name. |
| Possible duplicated code | `tests/build.test.ts` 64–78 and `tests/listening.test.ts` 13–23 repeated `getVoices: () => voices` and the speech recorder. | The [speech fixture](../fixtures/speech.ts) now serves the app, build, and listening tests. |
| Possible primitive obsession | `tools/listening/main.ts` 64 called `message.replace('Choose Retry.', 'Press Play again.')`. | Each interface chooses its instruction from the controller's retry state. |
| Test assumption | `tests/listening.test.ts` 123–127 expected `save.disabled` to become false after a voice change without another assessment. | Require a fresh outcome, verdict, and reason for the new voice. |

## Spec

The quoted requirements come from `docs/ROADMAP.md` at `4f46ddd`. The [current roadmap](ROADMAP.md) tracks the remaining release work.

| Requirement | Original location and finding | Result |
| --- | --- | --- |
| D3, lines 92–94. “Apply late settings to the next request.” | `src/platform/preferences.ts` 39 discarded a pending read after the first edit. A Slow edit reset the voice and the speech-only choice. | Fixed. Tests cover startup, simultaneous edits, Reset in another tab, and a failed write. |
| D1–D2, lines 90–91. “If a saved voice disappears, show the change and use Automatic.” | `src/ui/panel.ts` 75 bypassed the refresh on Retry. The displayed voice differed from the actual voice. | Fixed. A regression test checks the selected option, warning, voice, and slow rate. |
| B1, lines 38–40. “Use the same voice and rate for each pair.” | `tools/listening/main.ts` 58–61 kept the first voice's verdict and reason when Automatic switched voices. | Fixed. A change of voice invalidates the pair and assessment. A repeated event for the same voice preserves them. |
| B1, lines 37 and 46. “A reviewer can repeat the comparison without editing the shipping catalog.” | `tools/listening/main.ts` 91 and `src/core/resolve.ts` 66–77 used different text for an edited hybrid proposal. | Fixed. The test compares playback and export after normalization. |
| B2, lines 52–59. “Use synthetic records for alternative readings. Check the actual release catalog separately.” | `tests/browser.ts` 49–50 accepted any source label. Only JSDOM exercised alternative readings. | Added a separate Playwright case. The release case checks the expected label, hint, and links. A local browser verified the synthetic case. **Open** — the Playwright processes stopped at launch. |
| E2, line 114. “A 95th percentile below the 16 ms target.” | `fixtures/performance.html` 66–71 reported success at 16 ms or above. | Fixed. Deterministic tests accept 15 ms and reject 16 ms. The browser test waits for the result by ID and avoids frame polling. |

Two test assumptions affected repeatability. On macOS, ArrowDown opened the speed menu without selecting Slow. The test now types the first letter and moves focus. In the in-app browser, polling with a selector added 16 scans to the counter. Two control runs without selector polling recorded zero full scans.

No extra site permission or background service was added. The release contains no unreviewed readings or recordings. Human approval, rights checks, signing, and publication remain separate tasks.

**Summary** — Standards had 9 findings and 5 maintenance judgments. Lost preferences were the main risk. The specification had 6 findings. Reusing a verdict for a different voice was the main risk to pronunciation review.
