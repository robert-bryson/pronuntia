# Pronounce for iNaturalist 0.1.1

This desktop preview uses local English speech to play a scientific name, slow it down or practice each word. Pronunciations are estimates. The catalog has no approved readings or recordings yet.

## Changes in 0.1.1

- The new Firefox build has a stable Gecko ID and declares no data collection. Page access remains limited to the two iNaturalist hosts listed in [the privacy notice](PRIVACY.md).
- Escape closes the panel on the first press and returns focus to the speaker. Opening the panel clears duplicate empty carets that could consume the first Escape in Firefox. Selected text and editor carets are preserved.

## Try one build at a time

**Firefox extension.** Open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on…** and select `inat-pronounce-0.1.1-firefox.xpi`. From a source build, select `dist/firefox/manifest.json`. This unsigned preview uses Firefox's [temporary loader](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/). Choose **Remove** when done or restart Firefox.

**Chromium.** Extract the ZIP to a permanent folder, turn on Developer mode in the extensions page, choose **Load unpacked** and select the folder containing the manifest.

**Userscript.** Paste the complete userscript into a new script in your userscript manager. Save it and refresh iNaturalist. Disable any earlier prototype first.

Refresh [California poppy](https://www.inaturalist.org/taxa/48225-Eschscholzia-californica). Click the speaker and press Escape once, then press Enter to play again. If a local voice is unavailable, the panel explains how to retry.

See [the test log](TESTED.md) for the live results and remaining checks. Verify downloads with `shasum -a 256 -c SHA256SUMS` in a folder with all listed assets. For rollback, remove the current build, load a previous extension or paste the previous userscript, and refresh. This preview has no automatic updater.
