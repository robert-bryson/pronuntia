import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { JSDOM } from 'jsdom'
import { artifacts } from '../scripts/artifacts.ts'
import { compile } from '../scripts/catalog.ts'
import { installSpeech } from '../fixtures/speech.ts'
import type { ExtensionAPI, SpeechChannel } from '../src/extension/api.ts'
import { engineChoice, engineKey, choiceKey } from '../src/platform/preferences.ts'
import { consentStore } from '../src/platform/consent.ts'
import { proof } from '../src/audio/openai.ts'

const files = await artifacts(compile([]))
type Browser = 'firefox' | 'chromium'
const read = (file: string, target: Browser = 'firefox') => files.get(target + '/' + file)!.toString()
const flush = () => new Promise<void>(resolve => setImmediate(resolve))
const sender = { id: 'test', frameId: 0, url: 'https://www.inaturalist.org/taxa/48225' }
const request = { text: 'Semele decisa', rate: 0.9, voice: 'marin' }

function hook<T>() {
  let listener: T
  return { addListener(fn: T) { listener = fn }, get listener() { return listener } }
}

function fixture(socket?: typeof WebSocket, target: Browser = 'firefox') {
  const onMessage = hook<Parameters<ExtensionAPI['runtime']['onMessage']['addListener']>[0]>()
  const onConnect = hook<(port: SpeechChannel) => void>()
  const onRemoved = hook<(change: { data_collection?: string[] }) => void>()
  const onChanged = hook<(change: Record<string, unknown>) => void>()
  const saved: Record<string, unknown> = {}
  const session: Record<string, unknown> = {}
  const state = { allowed: false, opened: 0, requests: 0, sockets: 0 }
  const browser: ExtensionAPI = {
    runtime: { id: sender.id, onMessage, onConnect, async openOptionsPage() { state.opened++ } },
    permissions: {
      onRemoved,
      async getAll() { return { data_collection: state.allowed ? ['websiteContent'] : [] } },
      async request(grant) {
        state.requests++
        return grant.data_collection?.join() === 'websiteContent' && state.allowed
      }
    },
    storage: {
      local: {
        async get() { return saved },
        async set(data) {
          Object.assign(saved, data)
          if (engineKey in data) onChanged.listener({ [engineKey]: { newValue: data[engineKey] } })
        },
        onChanged: { ...onChanged, removeListener() {} }
      },
      session: {
        async get() { return session },
        async set(data) { Object.assign(session, data) },
        async remove(key) { delete session[key] }
      }
    }
  }
  class UnexpectedSocket {
    constructor() { state.sockets++; throw Error('Unexpected connection') }
  }
  const host = target === 'firefox' ? { browser } : { chrome: browser }
  runInNewContext(read('background.js', target), {
    ...host, AbortController, WebSocket: socket ?? UnexpectedSocket, crypto, TextEncoder, setTimeout, clearTimeout
  })
  async function send(input: unknown, from = sender) {
    const replies: string[] = []
    const receive = hook<(message: unknown) => void>()
    onConnect.listener({
      name: 'pronuntia:openai', sender: from, onMessage: receive, onDisconnect: hook(),
      disconnect() { replies.push('disconnected') },
      postMessage(message) { replies.push((message as { error: string }).error) }
    })
    receive.listener?.(input)
    receive.listener?.(input)
    await flush()
    assert.equal(replies.length, 1)
    return replies[0]
  }
  return { browser, host, state, session, saved, send, onMessage, onRemoved, onConnect }
}

const code = 'fixture-pairing-code-123'

test('a pairing belongs to one saved choice and stays out of persistent storage', async () => {
  const { browser, saved, session } = fixture()
  const store = consentStore(browser.storage)
  let stops = 0
  store.onLeaveOpenAI(() => stops++)
  const initial = await store.selection()
  assert.equal(await store.commit(initial, 'openai'), false)
  assert.equal(await store.activePairing(), undefined)
  assert.ok(await store.commit(initial, 'openai', code))
  assert.equal((await store.activePairing())?.code, code)
  assert.ok(!JSON.stringify(saved).includes(code))
  assert.equal(await store.commit(initial, 'remote'), false)
  assert.equal(stops, 0)
  await store.useLocal()
  assert.equal(stops, 1)
  assert.deepEqual(session, {})
  assert.equal(await store.activePairing(), undefined)
  assert.ok(await store.commit(await store.selection(), 'remote'))
  assert.equal(saved[engineKey], 'remote')
})

test('a change during the session write invalidates the provisional pairing', async () => {
  const { browser, saved, session } = fixture()
  const store = consentStore(browser.storage)
  browser.storage.session.set = async data => {
    Object.assign(session, data)
    // Delay the notification until after setup, as happens across contexts.
    Object.assign(saved, engineChoice('local'))
  }
  assert.equal(await store.commit(await store.selection(), 'openai', code), false)
  assert.deepEqual(session, {})
  assert.equal(saved[engineKey], 'local')
})

test('a session storage error cannot keep a pairing active after switching to Local', async () => {
  const { browser, saved } = fixture()
  const store = consentStore(browser.storage)
  let stopped = false
  store.onLeaveOpenAI(() => { stopped = true })
  assert.ok(await store.commit(await store.selection(), 'openai', code))
  browser.storage.session.remove = async () => { throw Error('unavailable') }
  await assert.rejects(store.useLocal(), /unavailable/)
  assert.equal(stopped, true)
  assert.equal(saved[engineKey], 'local')
  assert.equal(await store.activePairing(), undefined)
})

test('a failed pairing save removes its own code without erasing a newer pairing', async () => {
  const { browser, saved } = fixture()
  const store = consentStore(browser.storage)
  const write = browser.storage.local.set
  for (const replacement of [false, true]) {
    browser.storage.local.set = async () => {
      if (replacement) {
        browser.storage.local.set = write
        await store.commit(await store.selection(), 'openai', 'replacement')
      }
      throw Error('write failed')
    }
    await assert.rejects(store.commit(await store.selection(), 'openai', code), /write failed/)
    assert.equal((await store.activePairing())?.code, replacement ? 'replacement' : undefined)
    assert.equal(saved[engineKey], replacement ? 'openai' : undefined)
  }
})

// Hold the last step of a successful local handshake until the test releases it.
function helper() {
  let release!: (finish: () => Promise<void>) => void
  const ready = new Promise<() => Promise<void>>(resolve => { release = resolve })
  const spoken: unknown[] = []
  class Socket {
    static OPEN = 1
    readyState = 1
    onmessage!: (event: { data: string }) => Promise<void>
    constructor() { queueMicrotask(() => this.onmessage({ data: crypto.randomUUID() })) }
    close() { this.readyState = 3 }
    send(text: string) {
      const value = JSON.parse(text)
      if (!value.challenge) {
        spoken.push(value)
        queueMicrotask(() => this.onmessage({ data: JSON.stringify({ pcm: 'AQI=' }) }))
        return
      }
      release(async () => {
        const signature = await proof(code, 'server:' + value.challenge)
        await this.onmessage({ data: signature })
        await flush()
      })
    }
  }
  return { socket: Socket as unknown as typeof WebSocket, ready, spoken }
}

async function pairing(t: TestContext, target: Browser = 'firefox') {
  const peer = helper()
  const f = fixture(peer.socket, target)
  f.state.allowed = true
  const { window: w } = new JSDOM(read('consent.html', target), { runScripts: 'outside-only' })
  t.after(() => w.close())
  Object.defineProperty(w, 'crypto', { value: crypto })
  Object.assign(w, f.host, { WebSocket: peer.socket, TextEncoder })
  w.eval(read('consent.js', target))
  await flush()
  const button = w.document.querySelector<HTMLButtonElement>('#pair')!
  const input = w.document.querySelector<HTMLInputElement>('#code')!
  const result = w.document.querySelector('#result')!
  async function start() {
    input.value = code
    button.onclick!.call(button, { isTrusted: true } as PointerEvent)
    return peer.ready
  }
  return { ...f, start, result, input, spoken: peer.spoken }
}

for (const target of ['firefox', 'chromium'] as const) {
  test(target + ' setup saves a matched pairing without sending speech', async t => {
    const f = await pairing(t, target)
    const finish = await f.start()
    assert.equal(f.input.value, '')
    assert.equal(f.state.requests, target === 'firefox' ? 1 : 0)
    assert.deepEqual(f.saved, {})
    await finish()
    assert.match(f.result.textContent, /OpenAI speech selected/)
    assert.equal((await consentStore(f.browser.storage).activePairing())?.code, code)
    assert.ok(!JSON.stringify(f.saved).includes(code))
    assert.deepEqual(f.spoken, [])
  })
}

test('Firefox setup rechecks the website grant after the handshake', async t => {
  const f = await pairing(t)
  const finish = await f.start()
  f.state.allowed = false
  await finish()
  assert.match(f.result.textContent, /permissions changed/)
  assert.deepEqual(f.saved, {})
  assert.deepEqual(f.session, {})
})

test('Reset wins over a delayed OpenAI pairing even when the previous engine is Local', async t => {
  const f = await pairing(t)
  Object.assign(f.saved, engineChoice('local'))
  const finish = await f.start()
  await f.browser.storage.local.set(engineChoice('local'))
  await finish()
  assert.equal(f.saved[engineKey], 'local')
  assert.deepEqual(f.session, {})
  assert.doesNotMatch(f.result.textContent, /OpenAI speech selected/)
})

test('a failed re-pair cannot make a remembered OpenAI choice billable', async t => {
  const f = await pairing(t)
  f.saved[engineKey] = 'openai'
  f.browser.storage.local.set = async () => { throw Error('quota') }
  const finish = await f.start()
  await finish()
  assert.match(f.result.textContent, /Could not save/)
  assert.deepEqual(f.session, {})
  assert.equal(await f.send(request), 'setup')
  assert.equal(f.input.value, '')
})

for (const outcome of ['success', 'revoked', 'missed notification', 'reset'] as const) {
  test('after the helper challenge the background rechecks consent for ' + outcome, async () => {
    const peer = helper()
    const f = fixture(peer.socket)
    Object.assign(f.saved, engineChoice('openai'))
    f.session['pronuntia.pairing'] = { id: f.saved[choiceKey], code }
    f.state.allowed = true
    let receive!: (message: unknown) => void
    const replies: unknown[] = []
    f.onConnect.listener({
      name: 'pronuntia:openai', sender, onDisconnect: hook(),
      onMessage: { addListener(fn) { receive = fn } },
      postMessage(message) { replies.push(message) }, disconnect() {}
    })
    receive(request)
    const finish = await peer.ready
    if (outcome === 'reset') await f.browser.storage.local.set(engineChoice('local'))
    if (outcome === 'revoked' || outcome === 'missed notification') f.state.allowed = false
    if (outcome === 'revoked') f.onRemoved.listener({ data_collection: ['websiteContent'] })
    await finish()
    assert.deepEqual(peer.spoken, outcome === 'success' ? [request] : [])
    if (outcome === 'reset' || outcome === 'revoked') {
      assert.equal(f.saved[engineKey], 'local')
      assert.deepEqual(f.session, {})
    }
    assert.deepEqual(structuredClone(replies), outcome === 'success' ? [{ pcm: 'AQI=' }] : [{ error: 'consent' }])
  })
}

test('only a top-frame script on an allowed host can open settings or request speech', async () => {
  const { onMessage, state, send } = fixture()
  for (const from of [{ ...sender, id: 'other' }, { ...sender, frameId: 1 },
    { ...sender, url: 'https://www.inaturalist.org.example.org/' }, { ...sender, url: 'http://inaturalist.org/' }]) {
    assert.equal(onMessage.listener('pronuntia:open-consent', from, () => assert.fail()), false)
    assert.equal(await send(request, from), 'disconnected')
  }
  assert.equal(state.opened, 0)
  const message = (action: string) => new Promise<boolean>(resolve => {
    assert.equal(onMessage.listener('pronuntia:' + action, sender, resolve), true)
  })
  assert.equal(await message('open-consent'), true)
  assert.equal(state.opened, 1)
  assert.equal(await message('check-consent'), false)
  state.allowed = true
  assert.equal(await message('check-consent'), true)
  assert.equal(state.sockets, 0)
})

test('invalid, unpaired, disabled and revoked requests stop before any helper connection', async () => {
  const { send, state, session, saved, onRemoved } = fixture()
  assert.equal(await send({ ...request, rate: 2 }), 'provider')
  assert.equal(await send(request), 'setup')
  Object.assign(saved, engineChoice('local'))
  session['pronuntia.pairing'] = { id: saved[choiceKey], code }
  state.allowed = true
  saved[engineKey] = 'local'
  assert.equal(await send(request), 'setup')
  saved[engineKey] = 'openai'
  state.allowed = false
  assert.equal(await send(request), 'consent')
  onRemoved.listener({ data_collection: ['websiteContent'] })
  await flush()
  assert.equal(saved[engineKey], 'local')
  assert.deepEqual(session, {})
  assert.equal(state.sockets, 0)
})

test('Firefox setup requires an available voice and explicit permission before saving', async t => {
  const { browser, state, saved } = fixture()
  const { window: w } = new JSDOM(read('consent.html'), { runScripts: 'outside-only' })
  t.after(() => w.close())
  const { api, voices } = installSpeech(w, [{ lang: 'en-US', localService: true }])
  Object.assign(w, { browser })
  w.eval(read('consent.js'))
  await flush()
  const allow = w.document.querySelector<HTMLButtonElement>('#allow')!
  assert.equal(allow.disabled, true)
  voices.push({ lang: 'en-GB', localService: false })
  api.dispatchEvent(new w.Event('voiceschanged'))
  assert.equal(allow.disabled, false)
  allow.click()
  assert.equal(state.requests, 0)
  const approve = async () => {
    allow.onclick!.call(allow, { isTrusted: true } as PointerEvent)
    await flush()
  }
  await approve()
  assert.equal(state.requests, 1)
  assert.deepEqual(saved, {})
  assert.match(w.document.querySelector('#result')!.textContent, /Permission denied/)
  state.allowed = true
  await approve()
  assert.equal(saved[engineKey], 'remote')
  assert.equal(state.sockets, 0)
})
