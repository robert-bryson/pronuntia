// Deliberately synthetic. A human review or rename in catalog/entries must
// never require changing these tests.
export const draft = {
  schemaVersion: 1,
  taxonId: 48225,
  name: 'Eschscholzia californica',
  rank: 'species',
  allowNameOnly: false,
  variants: [{
    id: 'poppy-en-us-a', locale: 'en-US', convention: 'botanical-english',
    state: 'draft', primary: false, hint: 'SHOLT draft sentinel',
    speakAs: 'synthetic pronunciation', references: ['https://example.org/draft']
  }]
}

// Only the second choice overrides word practice. Neither reading goes into the real catalog.
export const primary = {
  id: 'hint-only', locale: 'en-US', convention: 'test', state: 'reviewed', primary: true,
  reviewedBy: 'Test reviewer', reviewedOn: '2026-12-01', references: ['https://example.org/one'],
  hint: 'written hint only'
}
export const secondary = {
  ...primary, id: 'guided', primary: false, references: ['https://example.org/two'],
  hint: 'alternative hint', speakAs: 'test full name',
  words: [{ word: 'californica', hint: 'word hint', speakAs: 'test word' }]
}
export const guides = { ...draft, variants: [...draft.variants, secondary, primary] }
