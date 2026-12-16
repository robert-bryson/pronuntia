import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, realpathSync, renameSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { unzipSync } from 'fflate'
import { JSDOM } from 'jsdom'
import { draft } from '../fixtures/catalog.ts'
import { poppyHeading } from '../fixtures/dom.ts'
import { compile, loadCatalog } from '../scripts/catalog.ts'
import { firefoxSource } from '../scripts/firefox-source.ts'
import { resolve } from '../src/core/resolve.ts'

test('every entry in the working catalog validates before release', () => {
  assert.doesNotThrow(() => loadCatalog())
})

const base = draft.variants[0]!
const reviewed = { ...base, id: 'sample', primary: true, state: 'reviewed', reviewedBy: 'Test reviewer',
  reviewedOn: '2026-10-12', notes: 'editorial only', references: ['https://example.org/one'] }
const alternate = { ...reviewed, id: 'alt', primary: false, convention: 'alternative',
  references: ['https://example.org/two'], speakAs: 'second pronunciation' }
const record = { ...draft, variants: [reviewed, alternate, base] }
const candidate = { taxonId: 48225, name: draft.name, rank: 'species' as const }

test('only reviewed readings reach the resolver and each keeps its own credit', () => {
  const { catalog } = compile([record])
  assert.doesNotMatch(JSON.stringify(catalog), /poppy-en-us-a|editorial only|Test reviewer|sdsu/)
  assert.equal(resolve(catalog, candidate, false, base.id).reading?.id, 'sample')
  const result = resolve(catalog, candidate, false, 'alt')
  assert.equal(result.text, alternate.speakAs)
  assert.deepEqual(result.reading?.references, alternate.references)
  assert.equal(resolve(compile([draft]).catalog, candidate, false).reading, undefined)
})

for (const [name, entries] of Object.entries({
  'unknown schema': [{ ...draft, schemaVersion: 2 }],
  'unexpected fields': [{ ...draft, override: 'bad' }],
  'non-normalized spelling': [{ ...draft, name: '  Salvia apiana' }],
  'unusable spelling': [{ ...draft, name: 'S. apiana' }],
  'rank mismatch': [{ ...draft, rank: 'variety' }],
  'duplicate record': [draft, draft],
  'duplicate variant ID across taxa': [draft, { ...draft, taxonId: 1 }],
  'missing primary': [{ ...draft, variants: [alternate] }],
  'second primary across conventions': [{ ...record, variants: [reviewed, { ...alternate, primary: true }] }],
  'new locale with no primary': [{ ...record, variants: [reviewed, { ...alternate, locale: 'en-GB' }] }],
  'draft primary': [{ ...draft, variants: [{ ...base, primary: true }] }],
  'fake review': [{ ...draft, variants: [{ ...base, state: 'reviewed', primary: true }] }],
  'invalid date': [{ ...draft, variants: [{ ...reviewed, reviewedOn: '2025-02-29' }] }],
  'non-HTTPS reference': [{ ...draft, variants: [{ ...base, references: ['javascript:alert(1)'] }] }],
  'credential reference': [{ ...draft, variants: [{ ...base, references: ['https://example.com@evil.invalid/'] }] }],
  'markup in speech': [{ ...draft, variants: [{ ...base, speakAs: '<speak/>' }] }],
  'too much speech after hybrid expansion': [{ ...draft, variants: [{ ...reviewed, speakAs: 'a'.repeat(299) + '×' }] }],
  'too much word speech after hybrid expansion': [{ ...draft, variants: [{ ...reviewed, words: [
    { word: 'californica', hint: 'word', speakAs: 'b'.repeat(299) + '×' }
  ] }] }],
  'unrelated practice hint': [{ ...draft, variants: [{ ...base, words: [{word:'Pinus',hint:'x',speakAs:'y'}] }] }]
})) test('catalog rejects ' + name, () => assert.throws(() => compile(entries)))

test('guide links must use HTTPS and a valid, non-local DNS name', () => {
  const guide = (url: string) => compile([{ ...draft, variants: [{ ...base, references: [url] }] }])
  for (const url of [
    'https://localhost/guide', 'https://printer.local/', 'https://intranet/', 'https://sub.localhost./',
    'https://127.1/', 'https://[::1]/', 'https://192.168.0.1/', 'https://0x7f000001/',
    'https://@example.org/', 'https://example.org/a\x00b', 'https://example.org/a\x7fb',
    'https://a..example.org/', 'https://example.org\\other', 'https://[invalid/'
  ]) assert.throws(() => guide(url), /safe-https/, url)
  assert.doesNotThrow(() => guide('https://plants.example.org/a%20b?language=en#guide'))
  assert.doesNotThrow(() => guide('https://münchen.example.org/'))
})

// Short silent PCM test vector. Never written to the project or shipped.
function wav() {
  const bytes = Buffer.alloc(1644)
  bytes.write('RIFF')
  bytes.writeUInt32LE(1636, 4)
  bytes.write('WAVEfmt ', 8)
  bytes.writeUInt32LE(16, 16)
  bytes.writeUInt16LE(1, 20)
  bytes.writeUInt16LE(1, 22)
  bytes.writeUInt32LE(8000, 24)
  bytes.writeUInt32LE(16000, 28)
  bytes.writeUInt16LE(2, 32)
  bytes.writeUInt16LE(16, 34)
  bytes.write('data', 36)
  bytes.writeUInt32LE(1600, 40)
  return bytes
}
const clip = {
  file: 'audio/test.wav', format: 'pcm16-mono-wav', bytes: 1644, durationMs: 100,
  sha256: createHash('sha256').update(wav()).digest('hex'), source: 'https://example.org/test',
  creator: 'Test', attribution: 'Test fixture', license: 'CC0-1.0', edits: 'none',
  reviewedBy: 'Test reviewer', reviewedOn: '2026-10-12'
}
function sample(metadata: object, bytes = wav()) {
  return compile([{ ...draft, variants: [{ ...reviewed, clip: metadata }] }], () => bytes)
}

function diskCatalog(t: TestContext) {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), 'pronuntia-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const root = join(dir, 'catalog')
  mkdirSync(join(root, 'entries'), { recursive: true })
  mkdirSync(join(root, 'audio'))
  const entry = join(root, 'entries/test.json')
  const audio = join(root, clip.file)
  writeFileSync(entry, JSON.stringify({ ...draft, variants: [{ ...reviewed, clip }] }))
  writeFileSync(audio, wav())
  return { root, entry, audio, dir }
}

test('disk catalog verifies the exact bytes and rejects oversized files before decoding', t => {
  const { root, audio } = diskCatalog(t)
  assert.deepEqual(loadCatalog(root).audio.get(clip.file), wav())
  truncateSync(audio, 1048577)
  assert.throws(() => loadCatalog(root), /Unsafe catalog file/)
})

for (const target of ['entry', 'audio', 'audio folder'] as const) {
  test('catalog rejects a symbolic link for the ' + target, t => {
    const { root, entry, audio, dir } = diskCatalog(t)
    const path = target === 'entry' ? entry : target === 'audio' ? audio : join(root, 'audio')
    const outside = join(dir, 'outside')
    renameSync(path, outside)
    symlinkSync(outside, path)
    assert.throws(() => loadCatalog(root), /Unsafe catalog file/)
  })
}

test('recording sources use the same URL policy and a clip can have only one owner', () => {
  assert.throws(() => sample({ ...clip, source: 'https://[::1]/credit' }), /safe-https/)
  const variants = [{ ...reviewed, clip }, { ...alternate, clip }]
  assert.throws(() => compile([{ ...record, variants }], wav), /Duplicate clip/)
  assert.throws(() => compile([{ ...draft, variants: [{ ...reviewed, clip }] }]), /Missing audio/)
})

test('eligible clips provide recording credits and never ship with a userscript', () => {
  const result = sample(clip)
  assert.equal(resolve(result.catalog, candidate, false).file, clip.file)
  assert.deepEqual(result.audio.get(clip.file), wav())
  assert.match(result.credits, /Test fixture.*CC0-1.0/)
  assert.doesNotMatch(JSON.stringify(result.speechOnly), /test.wav|Test fixture/)
  assert.equal(resolve(result.speechOnly, candidate, false).text, reviewed.speakAs)
})

test('the Firefox source archive can reproduce a verified clip and removes it on rollback', async () => {
  const original = sample(clip)
  const files = unzipSync(await firefoxSource(original))
  const input = JSON.parse(Buffer.from(files['catalog/entries/00000000.json']!).toString())
  const rebuilt = compile([input], path => Buffer.from(files['catalog/' + path]!))
  assert.deepEqual(rebuilt, original)
  const reverted = compile([record])
  const rollback = unzipSync(await firefoxSource(reverted))
  assert.equal(rollback['catalog/' + clip.file], undefined)
  assert.equal(reverted.credits, 'No recordings included.')
  assert.equal(resolve(reverted.catalog, candidate, false).text, reviewed.speakAs)
})

test('unsafe, unlicensed, missing or mismatched files fail closed', () => {
  assert.throws(() => compile([{ ...draft, allowNameOnly: true, variants: [{ ...reviewed, clip }] }], wav), /exact taxon ID/)
  for (const patch of [
    { file: 'audio/../test.wav' }, { file: 'https://example.org/test.wav' }, { license: 'unknown' },
    { reviewedBy: '  ' }, { bytes: 1645 }, { durationMs: 110 }, { sha256: '0'.repeat(64) }
  ]) assert.throws(() => sample({ ...clip, ...patch }))
  const corrupt = Buffer.alloc(1644)
  assert.throws(() => sample({ ...clip, sha256: createHash('sha256').update(corrupt).digest('hex') }, corrupt))
  assert.throws(() => compile([{ ...draft, variants: [{ ...reviewed, clip }] }], () => { throw Error('missing') }))
})

test('both MV3 builds expose only verified files and the userscript gets no media code', async () => {
  const { artifacts } = await import('../scripts/artifacts.ts')
  const files = await artifacts(sample(clip))
  for (const target of ['chromium', 'firefox']) {
    assert.deepEqual(files.get(target + '/audio/test.wav'), wav())
    const manifest = JSON.parse(files.get(target + '/manifest.json')!.toString())
    assert.deepEqual(manifest.web_accessible_resources, [{
      resources: [clip.file], matches: ['https://www.inaturalist.org/*', 'https://inaturalist.org/*']
    }])
    assert.match(files.get(target + '/content.js')!.toString(), /chrome\.runtime\.getURL/)
  }
  assert.doesNotMatch(files.get('pronuntia.user.js')!.toString(), /chrome\.runtime|test\.wav|new Audio\(/)
})

test('recording failure switches to the reviewed estimate and choices keep the correct guide', async () => {
  const { artifacts } = await import('../scripts/artifacts.ts')
  const pack = compile([{ ...record, variants: [{ ...reviewed, clip }, alternate] }], wav)
  const js = (await artifacts(pack)).get('chromium/content.js')!
  const { window: win } = new JSDOM(poppyHeading.html, {
    runScripts: 'outside-only', url: 'https://www.inaturalist.org/taxa/48225', pretendToBeVisual: true
  })
  const played: string[] = []
  const api = Object.assign(new win.EventTarget(), {
    getVoices: () => [{ lang: 'en-US', localService: true }],
    speak(item: SpeechSynthesisUtterance) {
      played.push(item.text)
      if (played.length === 2) item.onerror!({ error: 'not-allowed' } as SpeechSynthesisErrorEvent)
      else item.onend!(new win.Event('end') as SpeechSynthesisEvent)
    },
    cancel() {}
  })
  let reject!: (reason: Error) => void
  Object.assign(win, {
    chrome: { runtime: { getURL: (path: string) => 'chrome-extension://id/' + path } },
    Audio: class {
      constructor(url: string) { played.push(url) }
      play() { return new Promise((_, fail) => { reject = fail }) }
      pause() {}
      removeAttribute() {}
      load() {}
    },
    speechSynthesis: api,
    SpeechSynthesisUtterance: class {
      text: string
      constructor(text: string) { this.text = text }
    }
  })
  win.eval(js.toString())
  const panel = win.document.querySelector('[role=region]')!.shadowRoot!
  const status = panel.querySelector('[role=status]')!
  win.document.querySelector('button')!.click()
  assert.match(status.textContent!, /Recording/)
  assert.equal(panel.querySelector('a')?.textContent, 'Test fixture')
  const credits = panel.querySelector('.links')!
  const credit = credits.querySelector('span')!
  assert.equal(credit.hidden, false)
  assert.match(credit.textContent!, /Test fixture · Test · CC0-1.0 · none/)
  assert.deepEqual(played, ['chrome-extension://id/audio/test.wav'])
  reject(new Error('decode failed'))
  await Promise.resolve()
  assert.match(status.textContent!, /reviewed guide \(estimate\)/)
  assert.equal(credit.hidden, true)
  assert.equal(played[1], reviewed.speakAs)
  assert.match(status.textContent!, /blocked/)
  const retry = [...panel.querySelectorAll('button')].find(b => b.textContent === 'Retry')!
  retry.click()
  assert.equal(played[2], reviewed.speakAs, 'Retry must run speech during the new user gesture')
  assert.match(status.textContent!, /Finished/)
  const playback = panel.querySelector<HTMLSelectElement>('[aria-label="Playback"]')!
  assert.equal(playback.value, 'recording')
  playback.value = 'speech'
  playback.dispatchEvent(new win.Event('change'))
  assert.equal(played.length, 3)
  const replay = [...panel.querySelectorAll('button')].find(b => b.textContent === 'Replay')!
  replay.click()
  assert.equal(played[3], reviewed.speakAs)
  assert.equal(credit.hidden, true)
  assert.equal(panel.querySelector('.hint')!.textContent, reviewed.hint)
  assert.match(status.textContent!, /reviewed guide/)
  const select = panel.querySelector('select')!
  assert.equal(select.options.length, 2)
  select.value = 'alt'
  select.dispatchEvent(new win.Event('change'))
  assert.equal(played[4], alternate.speakAs)
  const guide = panel.querySelector('a')!
  assert.equal(guide.href, 'https://example.org/two')
  assert.equal(guide.rel, 'noopener noreferrer')
  assert.equal(guide.target, '_blank')
  win.dispatchEvent(new win.Event('pagehide'))
  win.close()
})
