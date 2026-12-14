import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { isIP } from 'node:net'
import { join, resolve } from 'node:path'
import { Ajv2020 } from 'ajv/dist/2020.js'
import formats from 'ajv-formats'
import schema from '../contracts/entry.schema.json' with { type: 'json' }
import { normalize, practiceTokens, rankFits, validName } from '../src/core/name.ts'
import { indexRecords, taxonKey, type Reading, type TaxonRecord } from '../src/core/resolve.ts'
import { verify, type AuthoredClip } from './media.ts'

type Authored = Omit<TaxonRecord, 'variants'> & {
  variants: (Reading & { state: 'draft' | 'reviewed'; clip?: AuthoredClip })[]
}
const ajv = new Ajv2020({ strict: true, strictRequired: false, allErrors: true })
formats(ajv, ['date'])
ajv.addFormat('safe-https', value => {
  if (!/^https:\/\/[^/?#@]+(?:[/?#]|$)/i.test(value) || /[\\\s\p{Cc}]/u.test(value)) return false
  try {
    // Parse before checking for IP literals. URL canonicalizes numeric IPv4
    // aliases and converts international domain names to ASCII.
    const host = new URL(value).hostname.replace(/\.$/, '')
    if (isIP(host) || host.length > 253 || /(?:^|\.)(?:localhost|local|internal|home\.arpa)$/.test(host)) return false
    const labels = host.split('.')
    return labels.length > 1 && labels.every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
  } catch { return false }
})
const validate = ajv.compile<Authored>(schema)

export function compile(entries: unknown[], read?: (file: string) => Buffer) {
  const audio = new Map<string, Buffer>()
  const credits: string[] = []
  const records: TaxonRecord[] = []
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
    for (const v of entry.variants) {
      if (ids.has(v.id)) throw new Error('Duplicate reading ' + v.id)
      ids.add(v.id)
      const seen = new Set<string>()
      for (const { word } of v.words ?? []) {
        if (!tokens.has(word) || seen.has(word)) throw new Error('Invalid practice word for ' + v.id)
        seen.add(word)
      }
      if (v.state !== 'reviewed') continue
      const { id, locale, convention, primary, hint, speakAs, references, words } = v
      primaries.set(locale, (primaries.get(locale) ?? 0) + Number(primary))
      const variant: Reading = { id, locale, convention, primary, hint, speakAs, references, words }
      if (v.clip) {
        if (!read) throw new Error('Missing audio reader for ' + v.clip.file)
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

function readCatalogFile(path: string, maxBytes = Infinity) {
  const stat = lstatSync(path)
  if (!stat.isFile() || realpathSync(path) !== path || stat.size > maxBytes) {
    throw new Error('Unsafe catalog file ' + path)
  }
  return readFileSync(path)
}

export function loadCatalog(root = resolve('catalog')) {
  const dir = join(root, 'entries')
  const entries = readdirSync(dir).filter(file => file.endsWith('.json')).sort()
  const records = entries.map(file => JSON.parse(readCatalogFile(join(dir, file)).toString('utf8')))
  // compile validates the relative clip path against the schema before reading.
  return compile(records, file => readCatalogFile(join(root, file), schema.$defs.clip.properties.bytes.maximum))
}
