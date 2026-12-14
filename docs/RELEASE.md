# Pronounce for iNaturalist 0.1.0

Personal preview for desktop browsers. Hear a displayed scientific name, replay it slowly or practice each word. The first version uses local English speech throughout. Pronunciations are estimates. The catalog has no approved readings or recordings yet.

**Chromium.** Extract the ZIP to a permanent folder, turn on Developer mode in the extensions page, choose **Load unpacked** and select the folder containing the manifest.

**Firefox.** Paste the complete userscript into a new script in your userscript manager. Save it and refresh iNaturalist. Disable any earlier prototype first.

Use one build at a time. Try [California poppy](https://www.inaturalist.org/taxa/48225-Eschscholzia-californica). If a local voice is unavailable, the panel explains how to retry. Escape stops playback and closes the panel.

See [the test matrix](TESTED.md) for installation and listening checks still pending. Verify downloads with `shasum -a 256 -c SHA256SUMS` in a folder with all listed assets. For rollback, disable the current build, load the previous extracted extension or paste the previous userscript, and refresh. This preview has no automatic updater.
