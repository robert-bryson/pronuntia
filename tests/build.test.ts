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

test('Chromium restricts static injection to the two sites without extra host permissions', () => {
  const manifest = JSON.parse(read('chromium/manifest.json'))
  assert.deepEqual(manifest, {
    name: 'Pronuntia', version: pkg.version, manifest_version: 3,
    icons: Object.fromEntries([16, 32, 48, 64, 96, 128].map(n => [n, 'icons/' + n + '.png'])),
    permissions: ['storage'],
    content_security_policy: {
      extension_pages: "script-src 'self'; object-src 'none'; connect-src ws://127.0.0.1:39761/speech"
    },
    background: { service_worker: 'background.js' },
    options_ui: { page: 'consent.html', open_in_tab: true },
    description: pkg.description,
    content_scripts: [{ matches, js: ['content.js'], run_at: 'document_idle', all_frames: false }]
  })
  assert.doesNotMatch(read('chromium/content.js'), /poppy-en-us-a|sdsu\.edu|SHOLT|new WebSocket/)
})

test('Firefox keeps the Gecko ID and makes website content permission optional', () => {
  const chromium = JSON.parse(read('chromium/manifest.json'))
  const firefox = JSON.parse(read('firefox/manifest.json'))
  assert.deepEqual(firefox, {
    ...chromium,
    optional_permissions: ['nativeMessaging'],
    background: { scripts: ['background.js'] },
    options_ui: { page: 'consent.html', open_in_tab: true },
    browser_specific_settings: {
      gecko: {
        id: '{67bd5ebf-5943-4784-84fe-b77d8578a0ab}',
        strict_min_version: '142.0',
        data_collection_permissions: { required: ['none'], optional: ['websiteContent'] }
      }
    }
  })
  for (const file of ['CREDITS.txt', 'LICENSE', 'PRIVACY.md']) {
    assert.equal(read('firefox/' + file), read('chromium/' + file))
  }
  for (const file of ['background.js', 'consent.html', 'consent.js']) {
    assert.ok(files.get('firefox/' + file)?.length)
    assert.ok(files.get('chromium/' + file)?.length)
  }
  assert.match(read('firefox/content.js'), /pronuntia:check-consent/)
  assert.doesNotMatch(read('chromium/content.js'), /pronuntia:check-consent/)
})

test('both builds include correctly sized PNGs for each declared icon', () => {
  for (const [size, file] of Object.entries<string>(JSON.parse(read('firefox/manifest.json')).icons)) {
    const png = files.get('firefox/' + file)!
    assert.deepEqual(png, files.get('chromium/' + file))
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
    assert.equal(png.readUInt32BE(16), Number(size))
    assert.equal(png.readUInt32BE(20), Number(size))
  }
})

test('setup links to instructions and privacy without sharing a referrer or opening a helper automatically', () => {
  for (const target of ['firefox', 'chromium']) {
    const dom = new JSDOM(read(target + '/consent.html'))
    const links = Array.from(dom.window.document.links)
    const project = 'https://github.com/robert-bryson/pronuntia'
    assert.deepEqual(links.map(link => link.href), [project + '#choose-a-speech-engine', project + '/blob/main/PRIVACY.md'])
    for (const link of links) {
      assert.equal(link.target, '_blank')
      assert.ok(link.relList.contains('noopener') && link.relList.contains('noreferrer'))
    }
    assert.equal(dom.window.document.querySelector('[src^="http"], [download]'), null)
    dom.window.close()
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
  test(key + ' starts local and ignores page scripts that try to opt in', async t => {
    const w = poppy(t)
    const { plays, voices } = localVoices(w)
    voices.unshift({ lang: 'en-US', localService: false, voiceURI: 'online' })
    const calls: unknown[] = []
    const local = { async get() { return {} }, async set(value: unknown) { calls.push(value) } }
    const runtime = { sendMessage() { calls.push('settings') }, connect() { calls.push('openai') } }
    Object.assign(w, { [key.startsWith('firefox') ? 'browser' : 'chrome']: { storage: { local }, runtime } })
    w.eval(read(key))
    const speaker = w.document.querySelector('button')!
    speaker.click()
    const panel = w.document.querySelector('[role=region]')!.shadowRoot!
    const engine = panel.querySelector<HTMLSelectElement>('[aria-label="Speech engine"]')!
    const values = [...engine.options].map(o => o.value)
    assert.deepEqual(values, key.endsWith('user.js') ? ['local', 'remote'] : ['local', 'remote', 'openai', 'google', 'azure'])
    for (const target of values.slice(1)) {
      engine.value = target
      engine.dispatchEvent(new w.Event('change'))
      panel.querySelector<HTMLButtonElement>('.consent button')!.click()
      assert.equal(engine.value, 'local')
    }
    speaker.click()
    await new Promise<void>(resolve => setImmediate(resolve))
    assert.deepEqual(calls, [])
    assert.equal(plays.length, 2)
    assert.ok(plays.every(item => item.voice === voices[1]))
  })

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
    const keys = ['pronuntiaPreferences', 'pronuntia.v1.voice', 'pronuntia.v1.playback', 'pronuntia.v1.speed',
      'pronuntia.v1.engine', 'pronuntia.v1.remoteVoice', 'pronuntia.v1.openAIVoice', 'pronuntia.v1.googleVoice',
      'pronuntia.v1.azureVoice', 'pronuntia.v1.reuseAudio', 'pronuntia.v1.choice', 'pronuntia.v1.reset', 'pronuntia.v1.grant']
    assert.deepEqual(calls, extension ? keys : [], 'page events must never write extension settings')
    assert.equal(speed.value, extension ? 'slow' : 'normal')
  })
}

for (const engine of ['openai', 'google', 'azure', 'remote']) {
  test('late ' + engine + ' settings leave an initial local reading alone', async t => {
    const w = poppy(t)
    const speech = localVoices(w)
    const local = { async get() { return { 'pronuntia.v1.engine': engine } } }
    Object.assign(w, { browser: { storage: { local } } })
    w.eval(read('firefox/content.js'))
    w.document.querySelector('button')!.click()
    await new Promise<void>(resolve => setImmediate(resolve))
    assert.equal(speech.cancelled, 0)
    assert.equal(speech.plays.length, 1)
    const panel = w.document.querySelector('[role=region]')!.shadowRoot!
    assert.equal(panel.querySelector<HTMLSelectElement>('[aria-label="Speech engine"]')!.value, engine)
    if (engine === 'google' || engine === 'azure') {
      const provider = engine === 'google' ? 'Google Cloud TTS' : 'Microsoft Azure Speech'
      const list = panel.querySelector<HTMLSelectElement>('[aria-label="' + provider + ' voice"]')!
      assert.equal(list.value, engine === 'google' ? 'en-US-Chirp3-HD-Kore' : 'en-US-JennyNeural')
      assert.ok(list.options.length >= 2)
      assert.match(panel.querySelector('.voice-notice')!.textContent, new RegExp(provider))
      assert.ok(panel.querySelector<HTMLElement>('.reuse')!.hidden)
      assert.match(panel.querySelector('.comparisons p')!.textContent, /charge|cost/)
    }
    speech.plays[0]!.onend?.(new w.Event('end') as SpeechSynthesisEvent)
    assert.match(panel.querySelector('[role=status]')!.textContent, /Finished/)
  })

  test('page clicks cannot use the saved ' + engine + ' engine', async t => {
    const w = poppy(t)
    const { plays, voices } = localVoices(w)
    voices.push({ lang: 'en-US', localService: false, voiceURI: 'cloud' })
    let requests = 0
    const local = { async get() { return { 'pronuntia.v1.engine': engine } } }
    const runtime = { sendMessage() { requests++; return true }, connect() { requests++ } }
    Object.assign(w, { browser: { storage: { local }, runtime } })
    w.eval(read('firefox/content.js'))
    await new Promise<void>(resolve => setImmediate(resolve))
    w.document.querySelector('button')!.click()
    const panel = w.document.querySelector('[role=region]')!.shadowRoot!
    assert.equal(w.document.querySelector<HTMLElement>('[role=region]')!.hidden, true)
    for (const button of panel.querySelectorAll('button')) {
      if (['Replay', 'Slower', 'californica', 'Preview voice', 'Play sample'].includes(button.textContent)) button.click()
    }
    await new Promise<void>(resolve => setImmediate(resolve))
    assert.equal(requests, 0)
    assert.equal(plays.length, 0)
  })
}
