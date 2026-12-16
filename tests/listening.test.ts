import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { installSpeech } from '../fixtures/speech.ts'
import { listeningPage } from '../scripts/listening-page.ts'
import { loadCatalog } from '../scripts/catalog.ts'
import { artifacts } from '../scripts/artifacts.ts'
import { listeningSamples } from '../tools/listening/samples.ts'
import { draft, primary } from '../fixtures/catalog.ts'

const samples = listeningSamples([draft])
const page = await listeningPage(samples)
const voice = { name: 'Tester', voiceURI: 'local:1', lang: 'en-US', localService: true }
function setup(t: TestContext, html = page) {
  const win = new JSDOM(html, { runScripts: 'outside-only' }).window
  const { api, plays, voices } = installSpeech(win, [voice, { ...voice, localService: false, name: 'Cloud' }])
  win.eval(win.document.querySelector('script')!.textContent!)
  t.after(() => { win.dispatchEvent(new win.PageTransitionEvent('pagehide')); win.close() })
  const field = (id: string) => win.document.getElementById(id)! as HTMLInputElement
  function fill(id: string, value: string) {
    field(id).value = value
    field(id).dispatchEvent(new win.Event('input'))
    field(id).dispatchEvent(new win.Event('change'))
  }
  const done = (index = plays.length - 1) => plays[index]!.onend!(new win.Event('end') as SpeechSynthesisEvent)
  const play = (id: string) => { field(id).click(); done() }
  const assess = () => {
    fill('system', 'Test OS and browser')
    fill('effect', 'Improved')
    fill('verdict', 'Revise')
    fill('notes', 'Stress <test> and syllables')
  }
  async function exportRows() {
    let row!: Blob
    win.URL.createObjectURL = (blob: Blob | MediaSource) => { row = blob as Blob; return 'blob:test' }
    win.HTMLAnchorElement.prototype.click = () => {}
    field('download').click()
    return JSON.parse(await row.text())
  }
  return { win, voices, api, plays, field, fill, play, done, assess, exportRows }
}

test('the listening page plays all ten examples with separate spelling and proposal text', t => {
  const f = setup(t)
  assert.equal(f.field('sample').children.length, 10)
  assert.equal(f.field('voice').children.length, 2)
  assert.equal(f.field('spelling').textContent, 'Eschscholzia californica')
  assert.match(f.field('guide').textContent!, /NC State/)
  assert.equal(f.plays.length, 0)
  for (const sample of samples) {
    f.fill('sample', sample.name)
    f.play('raw')
    f.play('candidate')
    assert.equal(f.plays.at(-2)!.text, sample.spelling)
    assert.equal(f.plays.at(-1)!.text, sample.proposed)
  }
  const spelling = (name: string) => samples.find(s => s.name === name)?.spelling
  assert.equal(spelling('Quercus × alvordiana'), 'Quercus cross alvordiana')
  assert.equal(spelling('Quercus agrifolia var. oxyadenia'), 'Quercus agrifolia oxyadenia')
})

test('a hint-only or absent poppy entry still accepts an editable proposal', async t => {
  for (const records of [[{ ...draft, variants: [primary] }], []]) {
    const f = setup(t, await listeningPage(listeningSamples(records)))
    assert.equal(f.field('candidate').disabled, true)
    if (records.length) assert.ok(f.field('guide').textContent?.includes(primary.hint))
    f.fill('proposal', 'trial only')
    f.play('raw')
    f.play('candidate')
    assert.equal(f.plays.at(-1)?.text, 'trial only')
  }
})

test('the real listening page builds separately from all shipping files', async t => {
  const f = setup(t, await listeningPage())
  assert.equal(f.field('sample').children.length, 10)
  assert.equal(f.field('spelling').textContent, draft.name)
  const files = await artifacts(loadCatalog())
  for (const [file, bytes] of files) {
    assert.doesNotMatch(file, /(?:^|\/)(?:tools|local|research|tests|fixtures|catalog)\//)
    if (file.endsWith('.html')) assert.match(file, /^(firefox|chromium)\/consent\.html$/)
    if (file.endsWith('.js')) assert.doesNotMatch(bytes.toString(), /pronuntia-trials\.json|__SAMPLES__/)
  }
})

test('a trial requires a completed pair, source, verdict and reason before local export', async t => {
  const f = setup(t)
  f.assess()
  f.play('raw')
  assert.equal(f.field('save').disabled, true)
  f.play('candidate')
  assert.match(f.field('progress').textContent!, /Tester.*0.9×/)
  assert.equal(f.field('save').disabled, false)
  f.fill('source', 'https://127.1/')
  assert.equal(f.field('save').disabled, true)
  f.fill('source', 'https://example.org/guide')
  f.field('save').click()
  assert.equal(f.field('save').disabled, true)
  assert.equal(f.field('results').children.length, 1)
  assert.equal(f.field('results').querySelector('test'), null)
  assert.match(f.field('summary').textContent!, /Improved 1/)
  const [result] = await f.exportRows()
  assert.equal(result.voice, 'Tester (en-US)')
  assert.equal(result.rate, 0.9)
  assert.equal(result.verdict, 'Revise')
  assert.equal(result.spelling, 'Eschscholzia californica')
  assert.equal(result.proposal, f.plays[1]!.text)
  assert.equal(result.reason, 'Stress <test> and syllables')
  assert.deepEqual(await f.exportRows(), [result])
})

test('edited proposals use the shipped hybrid pronunciation and export the actual request', async t => {
  const f = setup(t)
  f.fill('sample', 'Quercus × alvordiana')
  f.fill('source', 'https://example.org/hybrid')
  f.fill('proposal', '  Kwer   kus × Al vor dee ah nuh  ')
  f.play('raw')
  f.field('candidate').click()
  const spoken = 'Kwer kus cross Al vor dee ah nuh'
  assert.equal(f.plays.at(-1)?.text, spoken)
  f.field('proposal').value = 'unplayed text'
  f.done()
  f.assess()
  f.field('save').click()
  const [result] = await f.exportRows()
  assert.equal(result.proposal, spoken)
})

test('Automatic clears ratings when the effective voice changes', t => {
  const f = setup(t)
  f.play('raw')
  f.play('candidate')
  f.assess()
  f.api.dispatchEvent(new f.win.Event('voiceschanged'))
  assert.equal(f.field('save').disabled, false, 'unchanged voice')
  f.voices[0] = { ...voice, voiceURI: 'local:2' }
  f.api.dispatchEvent(new f.win.Event('voiceschanged'))
  assert.equal(f.field('save').disabled, true)
  f.play('raw')
  f.play('candidate')
  for (const id of ['effect', 'verdict', 'notes']) assert.equal(f.field(id).value, '')
  assert.equal(f.field('save').disabled, true)
})

test('two voices with the same label have independent summaries and export IDs', async t => {
  const f = setup(t)
  f.voices.push({ ...voice, voiceURI: 'local:2' })
  f.api.dispatchEvent(new f.win.Event('voiceschanged'))
  const options = f.field('voice').querySelectorAll('option')
  assert.notEqual(options[1]!.textContent, options[2]!.textContent)
  for (const id of ['local:1', 'local:2', 'local:2']) {
    f.fill('voice', id)
    f.play('raw')
    f.play('candidate')
    f.assess()
    f.field('save').click()
  }
  const summary = f.field('summary')
  assert.equal(summary.children.length, 2)
  assert.notEqual(summary.children[0]!.textContent, summary.children[1]!.textContent)
  const rows = await f.exportRows()
  assert.deepEqual(rows.map((r: { voiceId: string }) => r.voiceId), ['local:1', 'local:2', 'local:2'])
})

test('removal of a selected voice stops the trial and rejects its late completion', t => {
  const f = setup(t)
  f.fill('voice', voice.voiceURI)
  f.play('raw')
  f.field('candidate').click()
  f.voices[0] = { ...voice, voiceURI: 'replacement' }
  f.api.dispatchEvent(new f.win.Event('voiceschanged'))
  f.done()
  assert.equal(f.field('voice').value, '')
  assert.match(f.field('progress').textContent!, /unavailable/)
  f.assess()
  assert.equal(f.field('save').disabled, true)
  assert.equal(f.field('a').hasAttribute('data-done'), false)
  assert.equal(f.field('b').hasAttribute('data-done'), false)
})

test('a blocked comparison asks the listener to play again', t => {
  const f = setup(t)
  f.field('raw').click()
  f.plays[0]!.onerror!({ error: 'not-allowed' } as SpeechSynthesisErrorEvent)
  assert.match(f.field('progress').textContent!, /blocked.*Press Play again/)
  assert.equal(f.field('stop').disabled, true)
  assert.equal(f.field('a').hasAttribute('data-done'), false)
})

test('the listening tool cites the variety and monarch guides and clears sources between names', t => {
  const f = setup(t)
  f.fill('sample', 'Quercus agrifolia var. oxyadenia')
  assert.match(f.field('source').value, /plants\.sdsu\.edu\/sdpls\/plants\/Quercus_agrifolia\/$/)
  assert.equal(f.field('sources').querySelector('a')?.textContent, 'SDSU ↗')
  f.fill('sample', 'Danaus plexippus')
  const link = f.field('sources').querySelector('a')!
  assert.equal(link.textContent, 'Ohio DNR · PDF ↗')
  assert.equal(link.href, f.field('source').value)
  assert.equal(link.rel, 'noopener noreferrer')
  f.fill('sample', 'Quercus × alvordiana')
  assert.equal(f.field('source').value, '')
  assert.equal(f.field('sources').querySelector('a'), null)
  assert.match(f.field('sources').textContent!, /Supply a pronunciation source/)
  f.play('raw')
  f.play('candidate')
  f.assess()
  assert.equal(f.field('save').disabled, true)
})

test('interrupted, stale and mixed-voice trials cannot count as a pair', t => {
  const f = setup(t)
  f.field('raw').click()
  f.field('stop').click()
  f.done()
  f.play('candidate')
  f.assess()
  assert.equal(f.field('save').disabled, true)
  f.voices[0] = { ...voice, name: 'Replacement', voiceURI: 'local:2' }
  f.play('raw')
  assert.equal(f.field('notes').value, '')
  assert.equal(f.field('save').disabled, true)
  f.play('candidate')
  assert.equal(f.field('save').disabled, true)
  f.assess()
  assert.equal(f.field('save').disabled, false)
  f.fill('rate', 'slow')
  f.play('raw')
  assert.equal(f.plays.at(-1)!.rate, 0.62)
  f.assess()
  assert.equal(f.field('save').disabled, true)
  f.field('candidate').click()
  f.fill('proposal', 'another test')
  f.done()
  f.assess()
  assert.equal(f.field('save').disabled, true)
  f.voices.splice(0, 1)
  f.api.dispatchEvent(new f.win.Event('voiceschanged'))
  assert.equal(f.field('voice').disabled, true)
  f.field('raw').click()
  assert.match(f.field('progress').textContent!, /local English/)
})
