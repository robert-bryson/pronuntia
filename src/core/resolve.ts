import { normalize, type Candidate } from './name.ts'

export type Clip = {
  file: string
  creator: string
  attribution: string
  edits: string
  license: 'CC0-1.0' | 'CC-BY-4.0'
  source: string
}

type Word = { word: string; hint: string; speakAs: string }
export type Reading = {
  id: string
  locale: string
  convention: string
  primary: boolean
  hint: string
  speakAs?: string
  references: string[]
  words?: Word[]
  clip?: Clip
}

export type TaxonRecord = {
  [K in keyof Candidate]: NonNullable<Candidate[K]>
} & { allowNameOnly: boolean; variants: Reading[] }

export type Catalog = { byId: Record<string, TaxonRecord>; byName: Record<string, string[]> }
const key = (...values: (string | number)[]) => JSON.stringify(values)

// Only validated, reviewed data crosses the build boundary into this index.
export function indexRecords(records: TaxonRecord[]): Catalog {
  const index: Catalog = { byId: {}, byName: {} }
  for (const record of records) {
    const id = key(record.taxonId, record.name)
    index.byId[id] = record
    const ids = index.byName[key(record.name, record.rank)] ??= []
    ids.push(id)
  }
  return index
}

function lookup(catalog: Catalog, { taxonId, name, rank }: Candidate) {
  if (taxonId !== null) {
    const entry = catalog.byId[key(taxonId, name)]
    return rank && entry?.rank !== rank ? undefined : entry
  }
  if (!rank) return
  const keys = catalog.byName[key(name, rank)]
  if (keys?.length !== 1) return
  const entry = catalog.byId[keys[0]!]
  return entry?.allowNameOnly ? entry : undefined
}

export type Playback = {
  label: string
  text: string
  hint?: string
  guided: boolean
  file?: string
}
export type Decision = Playback & { reading?: Reading; alternatives: Reading[] }

export function resolve(catalog: Catalog, candidate: Candidate, conflict: boolean,
  requested: string | null = null, locale = 'en-US'): Decision {
  const record = conflict ? undefined : lookup(catalog, candidate)
  const alternatives = record?.variants.filter(v => v.locale === locale) ?? []
  const reading = alternatives.find(v => v.id === requested) ?? alternatives.find(v => v.primary)
  return {
    label: candidate.name,
    text: normalize((reading?.speakAs ?? candidate.name).replaceAll('×', ' cross ')),
    guided: !!reading?.speakAs,
    hint: reading?.hint,
    file: reading?.clip?.file,
    reading, alternatives
  }
}

export function practiceWords(plan: Decision): Playback[] {
  return plan.label.split(/[ ×]+/u).filter(Boolean).map(label => {
    const guide = plan.reading?.words?.find(entry => entry.word === label)
    return { label, text: guide?.speakAs ?? label, hint: guide?.hint, guided: !!guide }
  })
}
