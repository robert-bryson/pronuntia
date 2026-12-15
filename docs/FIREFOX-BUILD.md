# Rebuild Pronuntia for Firefox

Use Node.js 24 and npm on macOS or Linux. The build uses TypeScript directly. The source archive contains the lockfile and all inputs for the unsigned Firefox extension.

1. Extract the source archive into an empty folder.
2. Open a terminal in that folder.
3. Run `npm ci --ignore-scripts`. This command downloads the locked dependencies from npm.
4. Run `npm run build`. The build uses local files and replaces `dist/`.
5. Compare the files in `dist/firefox/` with the contents of the unsigned XPI.

The build validates the pronunciation catalog, compiles reviewed readings, and bundles the content script with esbuild. It generates the manifest and includes only verified recordings. Drafts, editorial notes, listening trials, and development tests are outside this source archive.

The unsigned XPI is a ZIP archive with the manifest at its root. Compare the extracted file contents. Mozilla adds signature files during signing.
