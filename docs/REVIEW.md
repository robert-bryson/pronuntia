# Pronuntia 0.1.2 engineering review

The working tree, index, and untracked file list were empty at `ad8fb9a` on `main`. This review covers the committed project at that point. Line numbers refer to that revision. The specification is the supplied implementation plan with the later Firefox and naming requests.

The original 99 tests passed. They missed failures in voice selection, keyboard handling, and card replacement. The updated [test log](TESTED.md) distinguishes automated checks from browser and listening tests.

The instructions use short sentences, direct commands, and task headings from [ASD-STE100 Issue 9](https://www.asd-ste100.org/assets/files/ASD-STE100_ISSUE9.pdf#page=77). This review did not assess full compliance with the controlled vocabulary.

## Standards

The rules in this section come from the original README, privacy notice, and contribution instructions. The following ten findings have fixes.

| Severity | Original location and rule | Failure and correction |
| --- | --- | --- |
| High | `src/audio/speech.ts` 20–27. Privacy notice, line 9. Use a local English voice. | `if (!selected) refresh()` trusted a cached voice after its removal. The player now checks the list before speech and requires a local voice at start. The test removes a voice without a change event. No remote transmission was observed. |
| High | `src/audio/controller.ts` 59–67 and `src/ui/panel.ts` 151. README, line 32. Recover from delayed voices. | An empty list disabled Retry indefinitely if the browser sent no event. A seven-second timer now enables manual retry. A voice event, cancellation, or replacement clears the timer. No timer starts speech. |
| High | `src/inat/observe.ts` 33. Privacy notice, line 3. Run in the top page. | `label.isConnected` remained true after a frame adopted the card. The observer now checks the document root. It removes the old speaker and stops its audio. |
| Medium | `src/inat/extract.ts` 47–59. README, lines 34 and 58. Require a visible label. | `child.closest('.rank')` could find an ancestor outside the label. That allowed a hidden epithet into speech. The exception now applies only inside a structural rank in the label. |
| Medium | `src/inat/extract.ts` 40–42 and 77–84. README, lines 58–60. Require consistent identity. | A nested split label hid an outer taxon ID. Relative links also ignored a foreign document base. The adapter checks the wrapper evidence and resolves the link against the document base before checking its origin. Conflicts use raw speech. |
| Medium | `src/core/name.ts` 14–24. README, line 34. Skip incomplete names. | Hybrid branches accepted `Quercus × sp` and invalid second parents. All parent tokens now use the same placeholder checks. A rank marker without the required epithet also prevents playback. |
| Medium | `scripts/catalog.ts` 15–20. Contribution instructions, lines 12 and 16. Require public HTTPS sources. | `!!url.hostname` accepted local hosts and literal addresses. Validation now rejects these, credentials, and control characters. It cannot establish where DNS or redirects lead. Reviewers must check the destination. |
| Medium | `src/inat/observe.ts` 142–144. README, line 58. Reconcile page changes. | `inspect(child)` missed a removed card if the site had already cleared it. The observer checks tracked labels once per removal batch. This costs a pass over known names. It avoids a document query. |
| Medium | `src/ui/panel.ts` 90. README, lines 28–32. Provide playback controls. | Replacing the body removed the panel. Later clicks could start speech with no visible controls. Opening the panel now restores its host and style if necessary. |
| Low | `docs/RELEASE.md` 7 and `docs/TESTED.md` 54. Release instructions in the contribution guide. | The privacy link failed in the checkout. The performance link failed in the release. Tests now check relative links in both layouts and the XPI name. |

A related build check now rejects symbolic links to entry files or recordings. Before this change, the JSON reader followed links. Disk tests cover a regular file, a linked file, a linked parent directory, and an oversized recording.

During a clean install, npm reported two deprecated packages under `web-ext` and `addons-linter`. These are `eslint@9.39.4` and `whatwg-encoding@3.1.1`. They run in development only. Check them again when updating the Firefox linter.

### Maintenance judgments

These three changes address possible code smells. They are separate from the ten documented rule violations.

| Judgment | Original code | Change |
| --- | --- | --- |
| Duplicated code | The compiler and resolver both used `split(/[ ×]+/u)` and constructed record keys. | [Name parsing](../src/core/name.ts) owns practice tokens. The compiler uses the [resolver](../src/core/resolve.ts) key function. |
| Mysterious name | Expressions such as `cases[22]!` encoded test intent in the order of the JSON array. | [Named fixtures](../fixtures/dom.ts) require exactly one match per case. |
| Divergent change | The panel mixed `collapseEmptyBodyCarets()` and Escape event dispatch with rendering. | [Keyboard handling](../src/ui/keyboard.ts) owns selection checks, key pairing, and listener cleanup. |

## Spec

The quoted phrases refer to the corresponding lines in the supplied plan. Seven findings have fixes. The sixth requires additional release testing.

| Severity | Requirement and original location | Finding and disposition |
| --- | --- | --- |
| High | Line 237, “Stop only activation events on the add-on controls”. `src/ui/panel.ts` 107–121. | A window listener consumed both Escape events on unrelated page controls and moved focus. The handler now checks the event path and initiating speaker. It keeps the unfocused page fallback, composition guard, and key release fallback. The site control test receives both events. |
| Medium | Lines 215 and 217, “Mount the button after the name or its enclosing link.” `src/inat/observe.ts` 129–150. | A moved speaker could remain beside another name. A new sibling could separate it from its own link. The observer repairs the position. A click before the repair restores the speaker without playing the wrong name. |
| Medium | Lines 217 and 306, “a hidden label becoming visible”. `src/inat/observe.ts` 157–163. | The observer ignored the `open` attribute. Opening a disclosure now adds speakers. Closing it removes them and stops active playback. |
| Medium | Line 215, “Never nest interactive elements”. `src/inat/extract.ts` 14–20. | A custom link or menu item could contain a speaker. The adapter rejects these containers and keeps speakers outside native links. |
| Medium | Line 292, “A maintainer can add a reading by changing data alone.” `tests/browser.ts` 48. | The browser test required a raw estimate for California poppy. It now checks the exact heading and permits the three valid source labels. Separate tests check which source wins, the credit, and the guide. |
| Medium | Lines 294 and 304–306, “Install through a real userscript manager in Firefox” and “on two systems”. | **Open.** Direct script injection cannot verify a manager installation. Installed builds, offline listening, rollback, and two-system pronunciation review still need evidence for this version. See the [test log](TESTED.md). |
| Low | Line 308, “no subsequent full-document scan”. `fixtures/performance.html` 26–29. | The counter missed queries on the body and root element. It now watches all three roots and exercises a global class change before timing replacements. |
| Low | Line 229, “A visible Retry also recovers when a browser needs a fresh gesture.” `src/ui/panel.ts` 57 and 82. | After a decode failure and blocked speech, Retry started the failed clip again. Retry now calls speech within the new gesture. If the browser blocked the clip itself, Retry still selects the clip. |

**Summary** — Standards had 10 findings and 3 maintenance judgments. The main risk was reuse of a removed voice. The specification had 8 findings. The main risk was taking Escape and focus from other site controls.
