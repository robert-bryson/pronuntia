# Privacy

Pronounce for iNaturalist runs in the top-level page on `https://www.inaturalist.org/*` and `https://inaturalist.org/*`. This grants access to those pages, including pages viewed while signed in. The forum, network partners and subframes are outside its match patterns.

The Firefox manifest declares no data collection with `browser_specific_settings.gecko.data_collection_permissions.required` set to `["none"]`. Both extensions use the same locally bundled script.

The script reads scientific labels and their surrounding markup, including rank, visibility and taxon links. It uses the URL for a taxon heading. It keeps playback state in memory. There is no analytics, persistent storage, login, background process, iNaturalist API client, remote executable code or automatic external audio request. The add-on does not send names or observation details to a server.

Speech uses a voice the browser explicitly reports as local through [SpeechSynthesisVoice.localService](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService). The browser and operating system supply this signal and voice implementation. To check your device, load a page, disconnect, then play a name. With no local English voice, the panel offers guidance and Retry.

A build with reviewed data may offer guide or attribution links. Only following a link opens another site. Links use a new tab with `noopener noreferrer`. Optional approved audio comes from the installed Chromium or Firefox package. This version contains no recordings.

The browser speech queue may be shared with the page. The add-on calls cancel only when stopping a request it owns. At that point the browser can also clear speech queued by other scripts. The site, browser and any installed userscript manager have their own privacy practices.
