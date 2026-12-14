export const ranks = ['genus', 'species', 'subspecies', 'variety', 'form', 'hybrid'] as const
export type Rank = typeof ranks[number]
export type Candidate = { name: string; rank: Rank | null; taxonId: number | null }

export function normalize(text: string) {
  return text.normalize('NFC').replace(/\s+/gu, ' ').trim()
}

// Restrict free text before sending it to the speech engine. A single word
// may be a genus or a higher taxon. Spelling alone doesn't establish rank.
const genus = /^(?:×)?\p{Lu}[\p{Ll}\p{M}]+(?:-[\p{Ll}\p{M}]+)*$/u
const epithet = /^\p{Ll}[\p{Ll}\p{M}]*(?:-\p{Ll}[\p{Ll}\p{M}]*)*$/u
export function validName(name: string) {
  if (name.length > 180 || /^(?:Life|Unknown|Placeholder|Unidentified|None|Taxon|Genus|Species)$/i.test(name)) return false
  const [first, ...rest] = name.replace(/^× /, '×').replace(/ ×(?=\p{Ll})/u, ' × ').split(' ')
  if (!first || !genus.test(first)) return false
  if (rest.includes('×')) {
    if (first.startsWith('×')) return false
    if (rest.length === 2) return rest[0] === '×' && epithet.test(rest[1]!)
    return rest[1] === '×' && epithet.test(rest[0]!) &&
      ((rest.length === 3 && epithet.test(rest[2]!)) ||
       (rest.length === 4 && genus.test(rest[2]!) && epithet.test(rest[3]!)))
  }
  return rest.length <= 2 && rest.every(w => epithet.test(w) && !/^(?:sp|spp|cf|aff|var|ssp|subsp|x)$/.test(w))
}

export function rankFits(name: string, rank: Rank) {
  if (name.includes('×')) return rank === 'hybrid'
  const count = name.split(' ').length
  if (rank === 'hybrid') return false
  return count === (rank === 'genus' ? 1 : rank === 'species' ? 2 : 3)
}
