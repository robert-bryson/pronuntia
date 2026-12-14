import { test } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import cases from '../fixtures/dom-cases.json' with { type: 'json' }
import { extract } from '../src/inat/extract.ts'

for (const sample of cases) {
  test(sample.case, () => {
    const page = new URL(sample.path, 'https://www.inaturalist.org')
    const { window } = new JSDOM(sample.html, { url: page.href })
    const body = window.document.body
    const before = body.innerHTML
    const results = [...body.querySelectorAll('.sciname')].flatMap(el => {
      const result = extract(el, page)
      if (result.kind === 'skip') return []
      const { name, rank, taxonId } = result.value
      return [[name, rank, taxonId, result.identityConflict]]
    })
    assert.deepEqual(results, sample.expected)
    assert.equal(body.innerHTML, before)
    window.close()
  })
}
