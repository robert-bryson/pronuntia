import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { zipSync, unzipSync, type Zippable } from 'fflate'
import assert from 'node:assert/strict'
import pkg from '../package.json' with { type: 'json' }

const dir = 'dist/release/'
mkdirSync(dir, { recursive: true })
const manifest = JSON.parse(readFileSync('dist/chromium/manifest.json', 'utf8'))
assert.equal(manifest.version, pkg.version)
const resources: string[] = manifest.web_accessible_resources?.[0]?.resources ?? []
const contents: Zippable = {}
for (const file of ['manifest.json', 'content.js', 'CREDITS.txt', 'LICENSE', 'PRIVACY.md', ...resources]) {
  contents[file] = readFileSync('dist/chromium/' + file)
}
// A fixed local calendar date avoids ZIP differences between runs/time zones.
const archive = zipSync(contents, { level: 9, mtime: new Date(2020, 0, 1) })
const expanded = unzipSync(archive)
assert.deepEqual(Object.keys(expanded).sort(), Object.keys(contents).sort())
for (const [path, bytes] of Object.entries(expanded)) {
  assert.ok(Buffer.from(bytes).equals(readFileSync('dist/chromium/' + path)))
}

const files = new Map([
  ['inat-pronounce-' + pkg.version + '-chromium.zip', archive],
  ['inat-pronounce.user.js', readFileSync('dist/inat-pronounce.user.js')],
  ['CREDITS.txt', readFileSync('dist/chromium/CREDITS.txt')],
  ['LICENSE', readFileSync('LICENSE')],
  ['PRIVACY.md', readFileSync('PRIVACY.md')],
  ['RELEASE.md', readFileSync('docs/RELEASE.md')],
  ['TESTED.md', readFileSync('docs/TESTED.md')]
])
const sums: string[] = []
for (const [name, bytes] of files) {
  writeFileSync(dir + name, bytes)
  sums.push(createHash('sha256').update(bytes).digest('hex') + '  ' + name)
}
writeFileSync(dir + 'SHA256SUMS', sums.join('\n') + '\n')
console.log('Verified ZIP contents. Wrote release assets and SHA256SUMS to ' + dir)
