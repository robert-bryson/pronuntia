import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { listeningPage } from '../scripts/listening-page.ts'
import { loadCatalog } from '../scripts/catalog.ts'
import { artifacts } from '../scripts/artifacts.ts'
import { samples } from '../tools/listening/samples.ts'

const page = await listeningPage()
const voice = { name: 'Tester', voiceURI: 'local:1', lang: 'en-US', localService: true }
function setup(t: TestContext) {
  const win = new JSDOM(page, { runScripts: 'outside-only' }).window
  const plays: SpeechSynthesisUtterance[] = []
  const voices = [voice, { ...voice, localService: false, name: 'Cloud' }]
  const api = Object.assign(new win.EventTarget(), {
    getVoices: () => voices,
    speak(u: SpeechSynthesisUtterance) { plays.push(u) },
    cancel() {}
  })
  Object.assign(win, {
    speechSynthesis: api,
    SpeechSynthesisUtterance: class { text: string; constructor(text: string) { this.text = text } }
  })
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
  return { win, voices, api, plays, field, fill, play, done, assess }
}

test('the listening page includes all ten examples and keeps experimental data out of the real build', async t => {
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
  assert.equal(f.plays.at(-2)!.text, 'Quercus cross alvordiana')
  assert.equal(f.plays.at(-4)!.text, 'Quercus agrifolia oxyadenia')
  const files = await artifacts(loadCatalog())
  for (const [file, bytes] of files) {
    assert.doesNotMatch(file, /listen|research|review/i)
    if (file.endsWith('.js')) assert.doesNotMatch(bytes.toString(), /pronuntia-trials|ark toh staf|Listening trials/)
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
  let row!: Blob
  f.win.URL.createObjectURL = (blob: Blob | MediaSource) => { row = blob as Blob; return 'blob:test' }
  f.win.HTMLAnchorElement.prototype.click = () => {}
  f.field('download').click()
  const [result] = JSON.parse(await row.text())
  assert.equal(result.voice, 'Tester (en-US)')
  assert.equal(result.rate, 0.9)
  assert.equal(result.verdict, 'Revise')
  assert.equal(result.spelling, 'Eschscholzia californica')
  assert.equal(result.proposal, f.plays[1]!.text)
  assert.equal(result.reason, 'Stress <test> and syllables')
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
  assert.equal(f.field('save').disabled, true)
  f.play('candidate')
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
