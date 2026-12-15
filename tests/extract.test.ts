import { test } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import cases from '../fixtures/dom-cases.json' with { type: 'json' }
import { extract } from '../src/inat/extract.ts'
import { poppyHeading } from '../fixtures/dom.ts'

test('native visibility checks include opacity and CSS visibility', t => {
  const page = new URL(poppyHeading.path, 'https://www.inaturalist.org')
  const { window } = new JSDOM(poppyHeading.html, { url: page.href })
  t.after(() => window.close())
  const label = window.document.querySelector('.sciname')!
  label.checkVisibility = options => {
    assert.deepEqual(options, { visibilityProperty: true, opacityProperty: true })
    return false
  }
  assert.equal(extract(label, page).kind, 'skip')
})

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
