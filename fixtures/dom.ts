import cases from './dom-cases.json' with { type: 'json' }

// Integration tests must not depend on the order of extraction cases.
function fixture(name: string) {
  const matches = cases.filter(sample => sample.case === name)
  if (matches.length !== 1) throw new Error('Expected one DOM fixture named ' + name)
  return matches[0]!
}

export const poppyHeading = fixture('taxon-slug')
export const oakHeading = fixture('observation-title')
export const duplicateNames = fixture('wrapping taxon link + duplicates')
export const hiddenRank = fixture('Explore with a hidden structural rank')
export const noCommonName = fixture('Explore with no common name')
export const gridCard = fixture('React grid uses species rank and observation link')
export const exploreList = fixture('Explore List with full-width links')
