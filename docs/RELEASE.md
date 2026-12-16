# Pronuntia 0.4.2

This desktop preview reads scientific names on iNaturalist with a local English voice. Pronunciations are estimates. The catalog has no approved readings or recordings.

## Changes

- In Explore List, the speaker follows the last word of the scientific name. The name and speaker remain separate controls.
- The desktop speaker scales from 18 to 22 pixels. The mouse target is at least 24 pixels. The touch target is 44 pixels.
- Pronuntia requests 80% volume for speech at both speeds. Your device volume stays the same. Firefox on macOS can still produce [a click at the end of speech](https://bugzilla.mozilla.org/show_bug.cgi?id=2057741).

The Firefox ID and the two permitted iNaturalist sites are unchanged. Read `PRIVACY.md` in the release folder or at the project root.

### Test scope

Firefox and the in-app browser ran the generated userscript on local pages. The last live installation checks used 0.4.0. See [TESTED.md](TESTED.md) for results and open checks.

## Check the files

Keep the previous release in a separate folder. On macOS, run `shasum -a 256 -c SHA256SUMS` in the folder that contains all release files. If a check fails, stop the installation.

## Load one build

Disable any previous copy first.

### Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Select **Load Temporary Add-on…**.
3. Select `pronuntia-0.4.2-firefox.xpi`. For a source build, select `dist/firefox/manifest.json`.

To update a temporary copy that uses this project’s manifest, rebuild the project and select **Reload** on its debugging card. For an XPI, remove the old temporary copy first.

This XPI is unsigned. Firefox removes the [temporary extension](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) at restart. To remove it sooner, select **Remove** on the debugging page.

### Chrome or Edge

1. Extract `pronuntia-0.4.2-chromium.zip` to a permanent folder.
2. Open `chrome://extensions` or `edge://extensions`.
3. Enable **Developer mode**.
4. Select **Load unpacked**.
5. Select the folder that contains `manifest.json`.

### Userscript

1. Create a script in your userscript manager.
2. Replace the editor contents with the complete `pronuntia.user.js` file.
3. Save the script.

## Check operation

1. Open or reload [California poppy](https://www.inaturalist.org/taxa/48225-Eschscholzia-californica).
2. Select the speaker beside *Eschscholzia californica*.
3. Press **Escape** once with focus on the speaker or panel.
4. Check that the panel closes and focus returns to the speaker.
5. Press **Enter** to play the name again.
6. Open [Explore](https://www.inaturalist.org/observations) and select **List**.
7. Find a name that takes two lines. Check that the speaker follows the last word.
8. Select the speaker to play the name. Select the name to follow the link.

See the [test log](TESTED.md) for results and open checks. This preview has no automatic updater. To restore a previous version, remove the current copy. Load the previous files with the applicable procedure above. Reload the page.
