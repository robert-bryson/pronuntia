import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { unzipSync } from 'fflate'
import pkg from '../package.json' with { type: 'json' }
import { storeKit } from '../scripts/prepare-stores.ts'

const base = pkg.name + '-' + pkg.version
const kitName = base + '-submission-kit.zip'
const files = storeKit(path => path.startsWith('dist/') ? Buffer.from(path) : readFileSync(path))

test('the kit contains only the named browser packages, listings and public review materials', () => {
  const packed = unzipSync(files.get(kitName)!)
  const expected = [
    'README.md', 'reviewer-notes.txt', 'PRIVACY.md', 'LICENSE',
    'firefox/listing.md', 'firefox/icon-32.png', 'firefox/icon-64.png',
    'chrome/listing.md', 'chrome/icon-128.png', 'chrome/440x280.jpg', 'chrome/1400x560.jpg',
    'screenshots/01-listen.jpg', 'screenshots/02-practice.jpg', 'screenshots/03-voice.jpg'
  ]
  for (const [folder, location, suffix] of [
    ['chrome', 'release', '-chromium.zip'], ['firefox', 'signing', '-firefox-unsigned.xpi'],
    ['firefox', 'signing', '-firefox-source.zip']
  ]) {
    const name = base + suffix
    const path = folder + '/' + name
    expected.push(path)
    assert.equal(files.get(path)!.toString(), 'dist/' + location + '/' + name)
  }
  assert.deepEqual(Object.keys(packed).sort(), expected.sort())
  assert.deepEqual([...files.keys()].sort(), [...expected, kitName].sort())
  for (const [path, bytes] of Object.entries(packed)) assert.ok(files.get(path)!.equals(bytes), path)
  assert.deepEqual(files.get('PRIVACY.md'), readFileSync('PRIVACY.md'))
  assert.ok(pkg.description.length <= 132)
  for (const target of ['firefox', 'chrome']) {
    const listing = files.get(target + '/listing.md')!.toString()
    assert.ok(listing.includes(pkg.description))
    assert.ok(listing.includes('Local speech is the default'))
  }
})

test('store preparation fails when a listing or upload guide is stale', () => {
  for (const stale of ['store/chrome/listing.md', 'store/firefox/listing.md', 'store/README.md']) {
    assert.throws(() => storeKit(path => path === stale || path.startsWith('dist/') ?
      Buffer.from('previous release') : readFileSync(path)), /Stale listing|Update store/)
  }
})

// Walk marker lengths up to the baseline or progressive JPEG frame header.
function jpegSize(file: string) {
  const bytes = files.get(file)!
  assert.equal(bytes.readUInt16BE(0), 0xffd8)
  for (let i = 2; i + 9 < bytes.length; i += 2 + bytes.readUInt16BE(i + 2)) {
    const marker = bytes.readUInt16BE(i)
    if (marker === 0xffc0 || marker === 0xffc2) {
      return [bytes.readUInt16BE(i + 7), bytes.readUInt16BE(i + 5)]
    }
    assert.ok(marker !== 0xffda && marker !== 0xffd9, file)
  }
  assert.fail('Missing JPEG frame header in ' + file)
}

test('listing images have the expected dimensions and the demo is an animated GIF', () => {
  for (const file of files.keys()) {
    if (file.startsWith('screenshots/')) assert.deepEqual(jpegSize(file), [1280, 800])
  }
  assert.deepEqual(jpegSize('chrome/440x280.jpg'), [440, 280])
  assert.deepEqual(jpegSize('chrome/1400x560.jpg'), [1400, 560])
  const demo = readFileSync('store/demo.gif')
  assert.equal(demo.toString('ascii', 0, 6), 'GIF89a')
  assert.deepEqual([demo.readUInt16LE(6), demo.readUInt16LE(8)], [880, 480])
  assert.ok(demo.includes('NETSCAPE2.0'))
  assert.equal(demo.at(-1), 0x3b)
})
