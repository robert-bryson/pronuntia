import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { installSpeech } from '../fixtures/speech.ts'
import { artifacts } from '../scripts/artifacts.ts'
import { compile } from '../scripts/catalog.ts'
import { draft, guides, primary, secondary } from '../fixtures/catalog.ts'
import { poppyHeading } from '../fixtures/dom.ts'
import pkg from '../package.json' with { type: 'json' }

const files = await artifacts(compile([draft]))
const matches = ['https://www.inaturalist.org/*', 'https://inaturalist.org/*']
const read = (key: string) => files.get(key)!.toString()

test('MV3 has only static injection on the two exact sites and no background capabilities', () => {
  const manifest = JSON.parse(read('chromium/manifest.json'))
  assert.deepEqual(manifest, {
    name: 'Pronuntia', version: pkg.version, manifest_version: 3,
    permissions: ['storage'],
    description: pkg.description,
    content_scripts: [{ matches, js: ['content.js'], run_at: 'document_idle', all_frames: false }]
  })
  assert.doesNotMatch(read('chromium/content.js'), /poppy-en-us-a|sdsu\.edu|SHOLT|chrome\.runtime/)
})

test('Firefox pins the Gecko identity and declares no data collection without extra permissions', () => {
  const chromium = JSON.parse(read('chromium/manifest.json'))
  const firefox = JSON.parse(read('firefox/manifest.json'))
  assert.deepEqual(firefox, {
    ...chromium,
    browser_specific_settings: {
      gecko: {
        id: '{67bd5ebf-5943-4784-84fe-b77d8578a0ab}',
        data_collection_permissions: { required: ['none'] }
      }
    }
  })
  for (const file of ['content.js', 'CREDITS.txt', 'LICENSE', 'PRIVACY.md']) {
    assert.equal(read('firefox/' + file), read('chromium/' + file))
  }
})

test('the metadata block comes first, without grants, requires or clips', () => {
  const script = read('pronuntia.user.js')
  assert.ok(script.startsWith('// ==UserScript==\n'))
  assert.doesNotMatch(script, /(?:chrome|browser)\.storage|localStorage|sessionStorage/)
  assert.match(script, /^\/\/ @name Pronuntia \(local\)$/m)
  assert.match(script, /^\/\/ @namespace urn:pronuntia:local$/m)
  assert.ok(script.includes('// ==/UserScript==\n'))
  for (const rule of ['@grant none', '@noframes', '@run-at document-idle', '@version ' + pkg.version]) {
    assert.ok(script.includes(rule))
  }
  assert.deepEqual([...script.matchAll(/@match (.+)$/gm)].map(m => m[1]), matches)
  assert.doesNotMatch(script, /@require|chrome\.runtime|new Audio\(|poppy-en-us-a|sdsu\.edu|SHOLT/)
})

function poppy(t: TestContext) {
  const { window: w } = new JSDOM(poppyHeading.html, {
    runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://inaturalist.org/taxa/48225'
  })
  t.after(() => { w.dispatchEvent(new w.Event('pagehide')); w.close() })
  return w
}

function localVoices(w: JSDOM['window']) {
  return installSpeech(w, [
    { lang: 'en-US', localService: true, voiceURI: 'us' },
    { lang: 'en-GB', localService: true, voiceURI: 'gb' }
  ])
}

const guided = await artifacts(compile([guides]))

for (const key of ['chromium/content.js', 'firefox/content.js', 'pronuntia.user.js']) {
  test(key + ' keeps speech, hint, practice and source in step across reviewed alternatives', t => {
    const w = poppy(t)
    const { plays } = localVoices(w)
    w.eval(guided.get(key)!.toString())
    w.document.querySelector('button')!.click()
    const panel = w.document.querySelector('[role=region]')!.shadowRoot!
    const reading = panel.querySelector<HTMLSelectElement>('[aria-label="Reading"]')!
    const hint = panel.querySelector<HTMLElement>('.hint')!
    const source = () => panel.querySelector('a')?.href
    const practice = () => [...panel.querySelectorAll('button')].find(b => b.textContent === 'californica')!.click()
    assert.equal(reading.options.length, 2)
    assert.equal(reading.value, primary.id)
    assert.equal(plays.at(-1)?.text, draft.name)
    assert.equal(hint.textContent, primary.hint)
    assert.equal(source(), primary.references[0])
    assert.match(panel.querySelector('[role=status]')!.textContent, /^Synthesized estimate/)
    practice()
    assert.equal(plays.at(-1)?.text, 'californica')
    assert.equal(hint.hidden, true)
    reading.value = secondary.id
    reading.dispatchEvent(new w.Event('change'))
    assert.equal(plays.at(-1)?.text, secondary.speakAs)
    assert.equal(hint.textContent, secondary.hint)
    assert.equal(source(), secondary.references[0])
    practice()
    assert.equal(plays.at(-1)?.text, 'test word')
    assert.equal(hint.textContent, 'word hint')
    assert.equal(source(), secondary.references[0])
  })

  test(key + ' runs without a voice, fails visibly and makes no requests', t => {
    const w = poppy(t)
    const calls: string[] = []
    w.fetch = async url => { calls.push(String(url)); throw Error('unexpected fetch') }
    w.eval(read(key))
    w.eval(read(key))
    const buttons = w.document.querySelectorAll('button')
    assert.equal(buttons.length, 1)
    buttons[0]!.click()
    const panel = w.document.querySelector('[role=region]')!.shadowRoot!
    assert.match(panel.querySelector('[role=status]')!.textContent, /unavailable/)
    assert.equal(panel.querySelectorAll('a').length, 0)
    assert.deepEqual(calls, [])
  })

  test(key + ' starts immediately and only extensions apply late local settings', async t => {
    const w = poppy(t)
    let release!: () => void
    const loading = new Promise<void>(resolve => { release = resolve })
    const calls: string[] = []
    const local = {
      async get(keys: string[]) {
        calls.push(...keys)
        await loading
        return { pronuntiaPreferences: { version: 1, voice: 'gb', playback: 'speech', speed: 'slow' } }
      },
      async set() { calls.push('changed') }
    }
    const { plays, voices } = localVoices(w)
    Object.assign(w, { [key.includes('firefox') ? 'browser' : 'chrome']: { storage: { local } } })
    w.eval(read(key))
    const speaker = w.document.querySelector('button')!
    speaker.click()
    assert.equal(plays[0]!.voice, voices[0])
    assert.equal(plays[0]!.rate, 0.9)
    release()
    await new Promise<void>(resolve => setImmediate(resolve))
    assert.equal(plays.length, 1)
    const extension = !key.endsWith('.user.js')
    speaker.click()
    assert.equal(plays[1]!.voice, voices[extension ? 1 : 0])
    assert.equal(plays[1]!.rate, extension ? 0.62 : 0.9)
    const panel = w.document.querySelector('[role=region]')!.shadowRoot!
    const speed = panel.querySelector<HTMLSelectElement>('[aria-label="Default speed"]')!
    speed.value = 'normal'
    speed.dispatchEvent(new w.Event('change'))
    await Promise.resolve()
    const keys = ['pronuntiaPreferences', 'pronuntia.v1.voice', 'pronuntia.v1.playback', 'pronuntia.v1.speed']
    assert.deepEqual(calls, extension ? keys : [], 'page events must never write extension settings')
    assert.equal(speed.value, extension ? 'slow' : 'normal')
  })
}
