import { readFileSync } from 'node:fs'
import { unzipSync } from 'fflate'
import assert from 'node:assert/strict'
import pkg from '../package.json' with { type: 'json' }
import { userscriptFile } from './artifacts.ts'
import { archive, writeAssets } from './archive.ts'
import { buildHelper } from './helper.ts'

const dir = 'dist/release/'

function packageExtension(target: 'chromium' | 'firefox') {
  const root = 'dist/' + target + '/'
  const manifest = JSON.parse(readFileSync(root + 'manifest.json', 'utf8'))
  assert.equal(manifest.version, pkg.version)
  const resources: string[] = manifest.web_accessible_resources?.[0]?.resources ?? []
  const icons = Object.values<string>(manifest.icons)
  const contents: Record<string, Buffer> = {}
  const consent = ['background.js', 'consent.html', 'consent.js']
  for (const file of ['manifest.json', 'content.js', 'CREDITS.txt', 'LICENSE', 'PRIVACY.md', ...consent, ...icons, ...resources]) {
    contents[file] = readFileSync(root + file)
  }
  const bytes = archive(contents)
  const expanded = unzipSync(bytes)
  assert.deepEqual(Object.keys(expanded).sort(), Object.keys(contents).sort())
  for (const [path, data] of Object.entries(expanded)) {
    assert.ok(contents[path]!.equals(data), 'Packaging mismatch in ' + path)
  }
  return bytes
}

const release = pkg.name + '-' + pkg.version
const files = new Map([
  [release + '-chromium.zip', packageExtension('chromium')],
  [release + '-firefox.xpi', packageExtension('firefox')],
  [userscriptFile, readFileSync('dist/' + userscriptFile)],
  ['pronuntia-speech.mjs', await buildHelper()],
  ['CREDITS.txt', readFileSync('dist/chromium/CREDITS.txt')],
  ['LICENSE', readFileSync('LICENSE')],
  ['PRIVACY.md', readFileSync('PRIVACY.md')],
  ['RELEASE.md', readFileSync('docs/RELEASE.md')],
  ['TESTED.md', readFileSync('docs/TESTED.md')]
])
writeAssets(dir, files)
console.log('Verified Chromium ZIP and unsigned Firefox XPI. Wrote release assets and SHA256SUMS to ' + dir)
