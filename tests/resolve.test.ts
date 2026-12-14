import { test } from 'node:test'
import assert from 'node:assert/strict'
import cases from '../fixtures/resolution-cases.json' with { type: 'json' }
import { indexRecords, resolve, practiceWords, type Reading } from '../src/core/resolve.ts'
import type { Rank } from '../src/core/name.ts'

export function reading(id: string): Reading {
  return {
    id, primary: true, locale: 'en-US', convention: 'botanical-english',
    hint: 'test hint', speakAs: 'test speech', references: ['https://example.org/guide']
  }
}

const oak = { ...reading('oak'), words: [{ word: 'Quercus', speakAs: 'test word', hint: 'test stress' }] }
const catalog = indexRecords([
  { taxonId: 1, name: 'Quercus agrifolia', rank: 'species', allowNameOnly: true,
    variants: [oak, { ...reading('other'), primary: false, convention: 'classical-latin' }] },
  { taxonId: 2, name: 'Quercus', rank: 'genus', allowNameOnly: false, variants: [reading('genus')] },
  { taxonId: 3, name: 'Rosa', rank: 'genus', allowNameOnly: true, variants: [reading('rose-a')] },
  { taxonId: 4, name: 'Rosa', rank: 'genus', allowNameOnly: false, variants: [reading('rose-b')] }
])

for (const row of cases) {
  const [title, taxonId, name, rank, conflict, variant, expected] = row as
    [string, number | null, string, Rank | null, boolean, string | null, string | null]
  test(title, () => {
    const plan = resolve(catalog, { taxonId, name, rank }, conflict, variant)
    assert.equal(plan.reading?.id ?? null, expected)
    assert.equal(plan.text, expected ? 'test speech' : name)
  })
}

test('word practice uses only the guide for that word and says cross only in the whole name', () => {
  const plan = resolve(catalog, { taxonId: 1, name: 'Quercus agrifolia', rank: 'species' }, false)
  assert.deepEqual(practiceWords(plan).map(w => [w.label, w.text, w.hint]), [
    ['Quercus', 'test word', 'test stress'], ['agrifolia', 'agrifolia', undefined]
  ])
  const hybrid = resolve(catalog, { taxonId: null, name: 'Quercus ×alvordiana', rank: 'hybrid' }, false)
  assert.equal(hybrid.text, 'Quercus cross alvordiana')
  assert.deepEqual(practiceWords(hybrid).map(w => w.label), ['Quercus', 'alvordiana'])
})
