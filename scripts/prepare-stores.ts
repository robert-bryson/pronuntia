import assert from 'node:assert/strict'
import { readFileSync, realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import { unzipSync } from 'fflate'
import pkg from '../package.json' with { type: 'json' }
import { archive, writeAssets } from './archive.ts'

const base = pkg.name + '-' + pkg.version
const chrome = base + '-chromium.zip'
const firefox = base + '-firefox-unsigned.xpi'
const source = base + '-firefox-source.zip'

// Only these files belong in the handoff. An untracked file beside a listing
// or in dist/release must never be copied into the kit.
const documents = [
  'README.md', 'reviewer-notes.txt', 'firefox/listing.md', 'chrome/listing.md',
  'screenshots/01-listen.jpg', 'screenshots/02-practice.jpg', 'screenshots/03-voice.jpg',
  'chrome/440x280.jpg', 'chrome/1400x560.jpg'
]

function input(file: string) {
  const path = resolve(file)
  assert.equal(realpathSync(path), path, 'Unexpected link in store input ' + file)
  return readFileSync(path)
}

export function storeKit(read: (file: string) => Buffer = input) {
  const files = new Map<string, Buffer>()
  for (const path of documents) files.set(path, read('store/' + path))
  for (const file of ['PRIVACY.md', 'LICENSE']) files.set(file, read(file))
  for (const size of [32, 64, 128]) {
    const folder = size === 128 ? 'chrome' : 'firefox'
    files.set(folder + '/icon-' + size + '.png', read('src/icons/' + size + '.png'))
  }
  files.set('chrome/' + chrome, read('dist/release/' + chrome))
  files.set('firefox/' + firefox, read('dist/signing/' + firefox))
  files.set('firefox/' + source, read('dist/signing/' + source))

  const instructions = files.get('README.md')!.toString()
  for (const name of [chrome, firefox, source]) assert.ok(instructions.includes(name), 'Update store/README.md for ' + name)
  for (const target of ['chrome', 'firefox']) {
    assert.ok(files.get(target + '/listing.md')!.toString().includes(pkg.description), 'Stale listing for ' + target)
  }
  const zip = archive(Object.fromEntries(files))
  const unpacked = unzipSync(zip)
  assert.equal(Object.keys(unpacked).length, files.size)
  for (const [path, bytes] of files) assert.ok(bytes.equals(unpacked[path]!), 'Store kit mismatch in ' + path)
  files.set(base + '-submission-kit.zip', Buffer.from(zip))
  return files
}

if (import.meta.main) {
  writeAssets('dist/stores', storeKit())
  console.log('Prepared dist/stores for local review. No store submission or publication was made.')
}
