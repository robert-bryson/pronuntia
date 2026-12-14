import { test } from 'node:test'
import assert from 'node:assert/strict'
import draft from '../catalog/entries/48225-eschscholzia-californica.json' with { type: 'json' }
import { compile } from '../scripts/catalog.ts'
import { resolve } from '../src/core/resolve.ts'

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
  'unrelated practice hint': [{ ...draft, variants: [{ ...base, words: [{word:'Pinus',hint:'x',speakAs:'y'}] }] }]
})) test('catalog rejects ' + name, () => assert.throws(() => compile(entries)))

import { createHash } from 'node:crypto'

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

test('eligible clips provide recording credits and never ship with a userscript', () => {
  const result = sample(clip)
  assert.equal(resolve(result.catalog, candidate, false).file, clip.file)
  assert.deepEqual(result.audio.get(clip.file), wav())
  assert.match(result.credits, /Test fixture.*CC0-1.0/)
  assert.doesNotMatch(JSON.stringify(result.speechOnly), /test.wav|Test fixture/)
  assert.equal(resolve(result.speechOnly, candidate, false).text, reviewed.speakAs)
})

test('unsafe, unlicensed, missing or mismatched files fail closed', () => {
  for (const patch of [
    { file: 'audio/../test.wav' }, { file: 'https://example.org/test.wav' }, { license: 'unknown' },
    { reviewedBy: '  ' }, { bytes: 1645 }, { durationMs: 110 }, { sha256: '0'.repeat(64) }
  ]) assert.throws(() => sample({ ...clip, ...patch }))
  const corrupt = Buffer.alloc(1644)
  assert.throws(() => sample({ ...clip, sha256: createHash('sha256').update(corrupt).digest('hex') }, corrupt))
  assert.throws(() => compile([{ ...draft, variants: [{ ...reviewed, clip }] }], () => { throw Error('missing') }))
})
