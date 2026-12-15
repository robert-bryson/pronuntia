# Pronuntia 0.4.0

This desktop preview reads scientific names on iNaturalist with a local English voice. Pronunciations are estimates. The catalog has no approved readings or recordings.

## Changes

- Open **Voice and speed** in a speaker panel. Choose a local English voice and the default speed.
- Select **Preview voice** for a fixed sample. Use **Reset** to restore Automatic and Normal.
- The extensions use the storage permission to save these choices on the device. The userscript keeps them on the current page.
- Maintainers can compare ten names in the separate listening tool. Experimental readings and trial results stay out of distributed builds.

The Firefox ID and the two permitted iNaturalist sites are unchanged. Read `PRIVACY.md` in the release folder or at the project root.

### Test scope

Live checks covered California poppy, a public observation, and Explore in Chrome and Firefox on macOS. The Firefox XPI test used a separate ID to protect an existing installation. The userscript ran in Tampermonkey. Playwright exited at launch in the local sandbox. Offline operation on a disconnected device, touch input, and pronunciation review on two systems remain open. See [TESTED.md](TESTED.md) before distribution.

## Check the files

Keep the previous release in a separate folder. On macOS, run `shasum -a 256 -c SHA256SUMS` in the folder that contains all release files. If a check fails, stop the installation.

## Load one build

Disable any previous copy first.

### Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Select **Load Temporary Add-on…**.
3. Select `pronuntia-0.4.0-firefox.xpi`. For a source build, select `dist/firefox/manifest.json`.

To update a temporary copy that uses this project’s manifest, rebuild the project and select **Reload** on its debugging card. For an XPI, remove the old temporary copy first.

This XPI is unsigned. Firefox removes the [temporary extension](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) at restart. To remove it sooner, select **Remove** on the debugging page.

### Chrome or Edge

1. Extract `pronuntia-0.4.0-chromium.zip` to a permanent folder.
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

See the [test log](TESTED.md) for results and open checks. This preview has no automatic updater. To restore a previous version, remove the current copy. Load the previous files with the applicable procedure above. Reload the page.
