# Rebuild Pronuntia for Firefox

Use Node.js 24 and npm on macOS or Linux. The candidate was built with Node.js 24.22.3 and npm 11.21.3. The build uses TypeScript directly. The source archive contains the lockfile and all inputs for the unsigned Firefox extension.

1. Extract the source archive into an empty folder.
2. Open a terminal in that folder.
3. Run `npm ci --ignore-scripts`. This command downloads the locked dependencies from npm.
4. Run `npm run build`. The build uses local files and replaces `dist/`.
5. Compare the files in `dist/firefox/` with the contents of the unsigned XPI.

The build validates the pronunciation catalog, compiles reviewed readings, and bundles the content script, background script, and options page with esbuild. It generates the manifest and copies the six PNG icons directly from `src/icons/`. No graphics tools are necessary. Only verified recordings can enter the build. The archive excludes drafts, editorial notes, listening trials, and development tests.

The extension runs locally by default. The optional terminal helper and Mac companion are separate programs. Both stay outside the XPI and this source archive. You can rebuild the extension without either program or any keys. The Mac option requests native messaging only when the user selects it. The Firefox background script can then connect to `org.pronuntia.speech`. The extension restricts its WebSocket connection to `ws://127.0.0.1:39761/speech`. See `PRIVACY.md` for details.

The unsigned XPI is a ZIP archive with the manifest at its root. Compare the extracted file contents. Mozilla adds signature files during signing.
