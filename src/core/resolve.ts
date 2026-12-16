import { normalize, practiceTokens, type Candidate } from './name.ts'

export type Clip = {
  file: string
  creator: string
  attribution: string
  edits: string
  license: 'CC0-1.0' | 'CC-BY-4.0'
  source: string
}

type Word = { word: string; hint: string; speakAs: string; ipa?: string }
export type Reading = {
  id: string
  locale: string
  convention: string
  primary: boolean
  hint: string
  speakAs?: string
  ipa?: string
  references: string[]
  words?: Word[]
  clip?: Clip
}

export type TaxonRecord = {
  [K in keyof Candidate]: NonNullable<Candidate[K]>
} & { allowNameOnly: boolean; variants: Reading[] }

export type Catalog = { byId: Record<string, TaxonRecord>; byName: Record<string, string[]> }
export const taxonKey = (id: number, name: string) => JSON.stringify([id, name])
const nameKey = (name: string, rank: string) => JSON.stringify([name, rank])

// Only validated, reviewed data crosses the build boundary into this index.
export function indexRecords(records: TaxonRecord[]): Catalog {
  const index: Catalog = { byId: {}, byName: {} }
  for (const record of records) {
    const id = taxonKey(record.taxonId, record.name)
    index.byId[id] = record
    const ids = index.byName[nameKey(record.name, record.rank)] ??= []
    ids.push(id)
  }
  return index
}

function lookup(catalog: Catalog, { taxonId, name, rank }: Candidate) {
  if (taxonId !== null) {
    const entry = catalog.byId[taxonKey(taxonId, name)]
    return rank && entry?.rank !== rank ? undefined : entry
  }
  if (!rank) return
  const keys = catalog.byName[nameKey(name, rank)]
  if (keys?.length !== 1) return
  const entry = catalog.byId[keys[0]!]
  return entry?.allowNameOnly ? entry : undefined
}

export type Playback = {
  label: string
  text: string
  ipa?: string
  hint?: string
  guided: boolean
  file?: string
}
export type Decision = Playback & { reading?: Reading; alternatives: Reading[] }

export function speechText(name: string) {
  return normalize(name.replaceAll('×', ' cross '))
}

export function validSpeechText(text: unknown): text is string {
  return typeof text === 'string' && !!text.trim() && text.length <= 300 && !/[<>\p{Cc}]/u.test(text)
}

// Plain transcription only. Never accept XML or provider-specific markup.
export function validIPA(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 300 && /\p{L}/u.test(value) &&
    /^[\p{L}\p{M} .ˈˌːˑ‿]+$/u.test(value)
}

export function resolve(catalog: Catalog, candidate: Candidate, conflict: boolean,
  requested: string | null = null, locale = 'en-US'): Decision {
  const record = conflict ? undefined : lookup(catalog, candidate)
  const alternatives = record?.variants.filter(v => v.locale === locale) ?? []
  const reading = alternatives.find(v => v.id === requested) ?? alternatives.find(v => v.primary)
  return {
    label: candidate.name,
    text: speechText(reading?.speakAs ?? candidate.name),
    ...(reading?.ipa && { ipa: reading.ipa }),
    guided: !!reading?.speakAs,
    hint: reading?.hint,
    file: reading?.clip?.file,
    reading, alternatives
  }
}

export function practiceWords(plan: Decision): Playback[] {
  return practiceTokens(plan.label).map(label => {
    const guide = plan.reading?.words?.find(entry => entry.word === label)
    return { label, text: speechText(guide?.speakAs ?? label), hint: guide?.hint, guided: !!guide,
      ...(guide?.ipa && { ipa: guide.ipa }) }
  })
}
