# Privacy

## Page access

Pronuntia runs in the top-level page on two HTTPS sites.

- `https://www.inaturalist.org/*`
- `https://inaturalist.org/*`

This access includes pages you view while signed in. The extension skips frames, the forum, and partner sites.

The script reads scientific names, rank labels, visibility, and nearby taxon links. It checks the page URL for the taxon heading. It keeps the current playback state in memory.

## Data use

Pronuntia sends no names or observation details to a server. It uses no analytics, background process, remote code, or iNaturalist API requests.

Both extensions contain the same local script. The Firefox manifest declares no data collection. It sets `browser_specific_settings.gecko.data_collection_permissions.required` to `["none"]`.

## Settings

The extensions use the `storage` permission for [local preferences](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage/local). They save the settings format version, selected voice identifier, playback mode, and default speed. They do not store taxon names, page URLs, or playback history. **Reset** replaces your choices with the defaults. Pronuntia does not sync settings.

The userscript keeps these settings in memory for the current page. The browser can restore that page and its settings when you go Back. Reloading the page resets them.

## Local listening trials

The separate listening tool keeps the results in memory until you reload or close the page. **Export JSON** copies all saved trials to a local file. You can export the same trials again.

The file includes the system description, voice name and identifier, speed, speech text, reference URL, verdict, and notes. Check the file before you share it. Delete the file when you no longer need it.

## Speech

Before each speech request, Pronuntia checks the voices that the browser lists. It uses an English voice only if the browser reports [localService](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService) as true. The browser and operating system supply this information and the voice.

To check playback on your device, open an iNaturalist page. Disconnect from the network. Select a speaker. If no local English voice is available, the panel gives instructions.

Pronuntia cancels speech only while it has an active request. The browser can also clear speech that another script put in the same queue.

## Recordings and links

This build contains no recordings. If a future extension includes approved audio, the player reads the file from the installed package. The userscript uses speech only.

A reviewed reading can include links to a guide or a recording credit. A link opens in a new tab only when you select it. The links use `noopener noreferrer`. The site, browser, and userscript manager have their own privacy practices.
