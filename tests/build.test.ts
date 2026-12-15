import { test } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { artifacts } from '../scripts/artifacts.ts'
import { compile } from '../scripts/catalog.ts'
import { draft } from '../fixtures/catalog.ts'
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

for (const key of ['chromium/content.js', 'firefox/content.js', 'pronuntia.user.js']) {
  test(key + ' runs without a voice, fails visibly and makes no requests', () => {
    const { window: w } = new JSDOM(poppyHeading.html, {
      runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://inaturalist.org/taxa/48225'
    })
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
    w.dispatchEvent(new w.Event('pagehide'))
    w.close()
  })
}

for (const key of ['chromium/content.js', 'firefox/content.js', 'pronuntia.user.js']) {
  test(key + ' starts immediately and only extensions apply late local settings', async t => {
    const { window: w } = new JSDOM(poppyHeading.html, {
      runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://inaturalist.org/taxa/48225'
    })
    t.after(() => { w.dispatchEvent(new w.Event('pagehide')); w.close() })
    let release!: () => void
    const loading = new Promise<void>(resolve => { release = resolve })
    const calls: string[] = []
    const local = {
      async get(name: string) {
        calls.push(name)
        await loading
        return { [name]: { version: 1, voice: 'gb', playback: 'speech', speed: 'slow' } }
      },
      async set() { calls.push('changed') }
    }
    const api = { storage: { local } }
    const played: SpeechSynthesisUtterance[] = []
    const voices = ['en-US', 'en-GB'].map((lang, i) => ({ lang, localService: true, voiceURI: i ? 'gb' : 'us' }))
    Object.assign(w, {
      [key.includes('firefox') ? 'browser' : 'chrome']: api,
      speechSynthesis: Object.assign(new w.EventTarget(), {
        getVoices: () => voices,
        speak(item: SpeechSynthesisUtterance) { played.push(item) },
        cancel() {}
      }),
      SpeechSynthesisUtterance: class {}
    })
    w.eval(read(key))
    const speaker = w.document.querySelector('button')!
    speaker.click()
    assert.equal(played[0]!.voice, voices[0])
    assert.equal(played[0]!.rate, 0.9)
    release()
    await new Promise<void>(resolve => setImmediate(resolve))
    assert.equal(played.length, 1)
    const extension = !key.endsWith('.user.js')
    speaker.click()
    assert.equal(played[1]!.voice, voices[extension ? 1 : 0])
    assert.equal(played[1]!.rate, extension ? 0.62 : 0.9)
    const panel = w.document.querySelector('[role=region]')!.shadowRoot!
    const speed = panel.querySelector<HTMLSelectElement>('[aria-label="Default speed"]')!
    speed.value = 'normal'
    speed.dispatchEvent(new w.Event('change'))
    await Promise.resolve()
    assert.deepEqual(calls, extension ? ['pronuntiaPreferences'] : [], 'page events must never write extension settings')
    assert.equal(speed.value, extension ? 'slow' : 'normal')
  })
}
