import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { unzipSync } from 'fflate'
import { writeAssets } from '../scripts/archive.ts'
import { firefoxSource } from '../scripts/firefox-source.ts'
import { compile } from '../scripts/catalog.ts'
import { draft } from '../fixtures/catalog.ts'

test('rebuild sources reject unexpected imports and linked inputs', async t => {
  const root = mkdtempSync(join(tmpdir(), 'pronuntia-inputs-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  for (const dir of ['scripts', 'src', 'src/extension', 'local']) mkdirSync(join(root, dir))
  for (const file of ['background.ts', 'consent.ts', 'consent.html']) writeFileSync(join(root, 'src/extension', file), '')
  writeFileSync(join(root, 'scripts/build.ts'), '')
  writeFileSync(join(root, 'local/draft.ts'), '')
  writeFileSync(join(root, 'src/main.ts'), "import '../local/draft.ts'")
  const empty = compile([])
  await assert.rejects(firefoxSource(empty, root), /Unexpected extension input local\/draft.ts/)
  writeFileSync(join(root, 'src/main.ts'), '')
  symlinkSync(join(root, 'local/draft.ts'), join(root, 'package-lock.json'))
  await assert.rejects(firefoxSource(empty, root), /Unexpected extension input package-lock.json/)
})

test('the release and signing files have standard SHA-256 checksums and exact bytes', t => {
  const dir = mkdtempSync(join(tmpdir(), 'pronuntia-assets-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'assets')
  writeAssets(path, new Map([['example.xpi', Buffer.from('abc')]]))
  assert.deepEqual(readdirSync(path).sort(), ['SHA256SUMS', 'example.xpi'])
  assert.equal(readFileSync(join(path, 'example.xpi'), 'utf8'), 'abc')
  assert.equal(readFileSync(join(path, 'SHA256SUMS'), 'utf8'),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad  example.xpi\n')
})

test('Firefox rebuild sources include the lockfile and omit drafts, editor notes and local files', async () => {
  const variant = draft.variants[0]!
  const approved = {
    ...variant, state: 'reviewed', reviewedBy: 'Fixture', reviewedOn: '2026-12-01',
    id: 'approved', primary: true, hint: 'fixture guide', notes: 'editor notes'
  }
  const pack = compile([{ ...draft, variants: [variant, approved] }])
  const zip = await firefoxSource(pack)
  assert.deepEqual(await firefoxSource(pack), zip)
  const files = unzipSync(zip)
  for (const path of ['package-lock.json', 'tsconfig.json', 'README.md', 'src/main.ts', 'src/platform/preferences.ts',
    'src/audio/media.ts', 'scripts/build.ts', 'contracts/entry.schema.json', 'src/extension/background.ts',
    'src/platform/consent.ts', 'src/extension/consent.ts', 'src/extension/consent.html']) assert.ok(files[path], path)
  for (const size of [16, 32, 48, 64, 96, 128]) {
    const name = 'src/icons/' + size + '.png'
    assert.ok(readFileSync(name).equals(files[name]!))
  }
  assert.doesNotMatch(Object.keys(files).join(' '), /(?:local|research|fixtures|tools|tests|store|node_modules)\//)
  const entry = Buffer.from(files['catalog/entries/00000000.json']!).toString()
  assert.doesNotMatch(entry, /editor notes|poppy-en-us-a|draft sentinel/)
  assert.deepEqual(compile([JSON.parse(entry)]).catalog, pack.catalog)
  const empty = unzipSync(await firefoxSource(compile([draft])))
  assert.deepEqual(Object.keys(empty).filter(p => p.startsWith('catalog/')), ['catalog/entries/.keep'])
})
