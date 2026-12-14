export const ranks = ['genus', 'species', 'subspecies', 'variety', 'form', 'hybrid'] as const
export type Rank = typeof ranks[number]
export type Candidate = { name: string; rank: Rank | null; taxonId: number | null }

export function normalize(text: string) {
  return text.normalize('NFC').replace(/\s+/gu, ' ').trim()
}

export function practiceTokens(name: string) {
  return name.split(/[ ×]+/u).filter(Boolean)
}

// Spelling alone does not establish rank. Apply the same restrictions to
// ordinary names and to both parents of a hybrid.
const genus = /^\p{Lu}[\p{Ll}\p{M}]+(?:-[\p{Ll}\p{M}]+)*$/u
const epithet = /^\p{Ll}[\p{Ll}\p{M}]*(?:-\p{Ll}[\p{Ll}\p{M}]*)*$/u
const placeholder = /^(?:life|unknown|placeholder|unidentified|none|taxon|genus|species|sp|spp|cf|aff|var|ssp|subsp|x)$/i

export function validName(name: string) {
  if (name.length > 180 || practiceTokens(name).some(word => placeholder.test(word))) return false
  const [first, ...rest] = name.replace(/^× ?/, '').replace(/ ×(?=\p{Ll})/u, ' × ').split(' ')
  if (!first || !genus.test(first)) return false
  if (!rest.includes('×')) return rest.length <= 2 && rest.every(word => epithet.test(word))
  if (name.startsWith('×')) return false
  if (rest[0] === '×') return rest.length === 2 && epithet.test(rest[1]!)
  if (rest[1] !== '×' || !epithet.test(rest[0]!)) return false
  if (rest.length === 3) return epithet.test(rest[2]!)
  return rest.length === 4 && genus.test(rest[2]!) && epithet.test(rest[3]!)
}

export function rankFits(name: string, rank: Rank) {
  if (name.includes('×')) return rank === 'hybrid'
  const count = name.split(' ').length
  if (rank === 'hybrid') return false
  return count === (rank === 'genus' ? 1 : rank === 'species' ? 2 : 3)
}
