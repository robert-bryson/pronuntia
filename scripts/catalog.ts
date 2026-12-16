import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { Ajv2020 } from 'ajv/dist/2020.js'
import formats from 'ajv-formats'
import schema from '../contracts/entry.schema.json' with { type: 'json' }
import { normalize, practiceTokens, rankFits, validName } from '../src/core/name.ts'
import { safeReference } from '../src/core/reference.ts'
import { indexRecords, speechText, taxonKey, validIPA, validSpeechText, type Reading, type TaxonRecord } from '../src/core/resolve.ts'
import { verify, type AuthoredClip } from './media.ts'

type Authored = Omit<TaxonRecord, 'variants'> & {
  variants: (Reading & { state: 'draft' | 'reviewed'; clip?: AuthoredClip; notes?: string })[]
}
const ajv = new Ajv2020({ strict: true, strictRequired: false, allErrors: true })
formats(ajv, ['date'])
ajv.addFormat('safe-https', safeReference)
const validate = ajv.compile<Authored>(schema)

export function compile(entries: unknown[], read?: (file: string) => Buffer) {
  const audio = new Map<string, Buffer>()
  const credits: string[] = []
  const records: TaxonRecord[] = []
  const reviewedEntries: Authored[] = []
  const keys = new Set<string>()
  const ids = new Set<string>()
  for (const [i, entry] of entries.entries()) {
    if (!validate(entry)) throw new Error('Entry ' + (i + 1) + ': ' + ajv.errorsText(validate.errors))
    const { taxonId, name, rank, allowNameOnly } = entry
    const key = taxonKey(taxonId, name)
    if (keys.has(key)) throw new Error('Duplicate taxon ' + key)
    keys.add(key)
    if (name !== normalize(name) || !validName(name) || !rankFits(name, rank)) {
      throw new Error('Invalid spelling or rank for ' + key)
    }
    const tokens = new Set(practiceTokens(name))
    const primaries = new Map<string, number>()
    const variants: Reading[] = []
    const approved: Authored['variants'] = []
    for (const v of entry.variants) {
      if (ids.has(v.id)) throw new Error('Duplicate reading ' + v.id)
      ids.add(v.id)
      for (const guide of [v, ...(v.words ?? [])]) {
        if (guide.ipa !== undefined && !validIPA(guide.ipa)) throw Error('Invalid IPA for ' + v.id)
        if (guide.speakAs && !validSpeechText(speechText(guide.speakAs))) {
          throw new Error('Invalid normalized speech text for ' + v.id)
        }
      }
      const seen = new Set<string>()
      for (const { word } of v.words ?? []) {
        if (!tokens.has(word) || seen.has(word)) throw new Error('Invalid practice word for ' + v.id)
        seen.add(word)
      }
      if (v.state !== 'reviewed') continue
      const { id, locale, convention, primary, hint, speakAs, ipa, references, words } = v
      primaries.set(locale, (primaries.get(locale) ?? 0) + Number(primary))
      const variant: Reading = { id, locale, convention, primary, hint, speakAs, references, words }
      if (ipa) variant.ipa = ipa
      if (v.clip) {
        if (allowNameOnly) throw new Error('A recording requires an exact taxon ID for ' + v.id)
        if (!read) throw new Error('Missing audio reader for ' + v.clip.file)
        if (audio.has(v.clip.file)) throw new Error('Duplicate clip ' + v.clip.file)
        const data = read(v.clip.file)
        const clip = verify(v.clip, data)
        variant.clip = clip
        audio.set(clip.file, data)
        credits.push([name, id, clip.file, clip.creator, clip.attribution, clip.license, clip.source, clip.edits].join(' · '))
      }
      variants.push(variant)
      // Rebuild sources need the review fields and original audio metadata.
      const { notes: _notes, ...source } = v
      approved.push(source)
    }
    for (const [locale, count] of primaries) {
      if (count !== 1) throw new Error('Expected one primary reading for ' + key + ' ' + locale)
    }
    if (variants.length) {
      records.push({ taxonId, name, rank, allowNameOnly, variants })
      reviewedEntries.push({ ...entry, variants: approved })
    }
  }
  const catalog = indexRecords(records)
  const speechOnly = structuredClone(catalog)
  for (const record of Object.values(speechOnly.byId)) {
    for (const variant of record.variants) delete variant.clip
  }
  return { catalog, speechOnly, audio, reviewedEntries, credits: credits.join('\n') || 'No recordings included.' }
}

function readCatalogFile(path: string, maxBytes = Infinity) {
  const stat = lstatSync(path)
  if (!stat.isFile() || realpathSync(path) !== path || stat.size > maxBytes) {
    throw new Error('Unsafe catalog file ' + path)
  }
  return readFileSync(path)
}

export function readCatalog(root = resolve('catalog')) {
  const dir = join(root, 'entries')
  const entries = readdirSync(dir).filter(file => file.endsWith('.json')).sort()
  const records: Authored[] = entries.map(file => JSON.parse(readCatalogFile(join(dir, file)).toString('utf8')))
  // compile validates the relative clip path against the schema before reading.
  const compiled = compile(records, file => readCatalogFile(join(root, file), schema.$defs.clip.properties.bytes.maximum))
  return { records, compiled }
}

// Only the listening page needs access to draft readings.
export function loadCatalog(root?: string) {
  return readCatalog(root).compiled
}
