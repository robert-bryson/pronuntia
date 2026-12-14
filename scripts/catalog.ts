import { readFileSync, readdirSync } from 'node:fs'
import { Ajv2020 } from 'ajv/dist/2020.js'
import formats from 'ajv-formats'
import schema from '../contracts/entry.schema.json' with { type: 'json' }
import { normalize, rankFits, validName } from '../src/core/name.ts'
import { indexRecords, type Reading, type TaxonRecord } from '../src/core/resolve.ts'

import { readAudio, verify, type AuthoredClip } from './media.ts'

type Authored = Omit<TaxonRecord, 'variants'> & {
  variants: (Reading & { state: 'draft' | 'reviewed'; clip?: AuthoredClip })[]
}
const ajv = new Ajv2020({ strict: true, strictRequired: false, allErrors: true })
formats(ajv, ['date'])
ajv.addFormat('safe-https', value => {
  if (!/^https:\/\/[^/]/.test(value) || /[\\\s]/u.test(value)) return false
  try {
    const url = new URL(value)
    return !url.username && !url.password && !!url.hostname
  } catch { return false }
})
const validate = ajv.compile<Authored>(schema)

export function compile(entries: unknown[], read = readAudio) {
  const audio = new Map<string, Buffer>()
  const credits: string[] = []
  const records: TaxonRecord[] = []
  const keys = new Set<string>()
  const ids = new Set<string>()
  for (const [i, entry] of entries.entries()) {
    if (!validate(entry)) throw new Error('Entry ' + (i + 1) + ': ' + ajv.errorsText(validate.errors))
    const { taxonId, name, rank, allowNameOnly } = entry
    const key = JSON.stringify([taxonId, name])
    if (keys.has(key)) throw new Error('Duplicate taxon ' + key)
    keys.add(key)
    if (name !== normalize(name) || !validName(name) || !rankFits(name, rank)) {
      throw new Error('Invalid spelling or rank for ' + key)
    }
    const primaries = new Map<string, number>()
    const variants: Reading[] = []
    for (const v of entry.variants) {
      if (ids.has(v.id)) throw new Error('Duplicate reading ' + v.id)
      ids.add(v.id)
      const seen = new Set<string>()
      for (const { word } of v.words ?? []) {
        if (!name.split(/[ ×]+/u).includes(word) || seen.has(word)) throw new Error('Invalid practice word for ' + v.id)
        seen.add(word)
      }
      if (v.state !== 'reviewed') continue
      const { id, locale, convention, primary, hint, speakAs, references, words } = v
      primaries.set(locale, (primaries.get(locale) ?? 0) + Number(primary))
      const variant: Reading = { id, locale, convention, primary, hint, speakAs, references, words }
      if (v.clip) {
        if (audio.has(v.clip.file)) throw new Error('Duplicate clip ' + v.clip.file)
        const data = read(v.clip.file)
        const clip = verify(v.clip, data)
        variant.clip = clip
        audio.set(clip.file, data)
        credits.push([name, id, clip.file, clip.creator, clip.attribution, clip.license, clip.source, clip.edits].join(' · '))
      }
      variants.push(variant)
    }
    for (const [locale, count] of primaries) {
      if (count !== 1) throw new Error('Expected one primary reading for ' + key + ' ' + locale)
    }
    if (variants.length) records.push({ taxonId, name, rank, allowNameOnly, variants })
  }
  const catalog = indexRecords(records)
  const speechOnly = structuredClone(catalog)
  for (const record of Object.values(speechOnly.byId)) {
    for (const variant of record.variants) delete variant.clip
  }
  return { catalog, speechOnly, audio, credits: credits.join('\n') || 'No recordings included.' }
}

export function loadCatalog() {
  const entries = readdirSync('catalog/entries').filter(file => file.endsWith('.json')).sort()
  return compile(entries.map(file => JSON.parse(readFileSync('catalog/entries/' + file, 'utf8'))))
}
