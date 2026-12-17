import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { JSDOM } from 'jsdom'
import { artifacts } from '../scripts/artifacts.ts'
import { compile } from '../scripts/catalog.ts'
import { installSpeech } from '../fixtures/speech.ts'
import type { ExtensionAPI, SpeechChannel } from '../src/extension/api.ts'
import { engineChoice, engineKey, choiceKey, reuseKey } from '../src/platform/preferences.ts'
import { consentStore } from '../src/platform/consent.ts'
import { proof } from '../src/audio/cloud.ts'

const files = await artifacts(compile([]))
type Browser = 'firefox' | 'chromium'
const read = (file: string, target: Browser = 'firefox') => files.get(target + '/' + file)!.toString()
const flush = () => new Promise<void>(resolve => setImmediate(resolve))
const sender = { id: 'test', frameId: 0, url: 'https://www.inaturalist.org/taxa/48225', tab: { incognito: false } }
const request = { text: 'Semele decisa', rate: 0.9, voice: 'marin' }

function hook<T>() {
  let listener: T
  return { addListener(fn: T) { listener = fn }, get listener() { return listener } }
}

function fixture(socket?: typeof WebSocket, target: Browser = 'firefox') {
  const onMessage = hook<Parameters<ExtensionAPI['runtime']['onMessage']['addListener']>[0]>()
  const onConnect = hook<(port: SpeechChannel) => void>()
  const onRemoved = hook<(change: { data_collection?: string[]; permissions?: string[] }) => void>()
  const onChanged = hook<(change: Record<string, unknown>) => void>()
  const saved: Record<string, unknown> = {}
  const session: Record<string, unknown> = {}
  const state = { allowed: false, opened: 0, requests: 0, sockets: 0, url: '' }
  const browser: ExtensionAPI = {
    runtime: { id: sender.id, onMessage, onConnect, async openOptionsPage() { state.opened++ },
      getURL: path => 'moz-extension://test/' + path },
    tabs: { async create({ url }) { state.url = url } },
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
          const changes = Object.fromEntries(Object.entries(data).map(([key, newValue]) =>
            [key, { oldValue: saved[key], newValue }]))
          Object.assign(saved, data)
          onChanged.listener(changes)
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
  const runtime = browser.runtime
  runtime.connect = ({ name }) => {
    const incoming = hook<(message: unknown) => void>()
    const outgoing = hook<(message: unknown) => void>()
    const disconnect = hook<() => void>()
    onConnect.listener({
      name, sender: { ...sender, url: runtime.getURL('consent.html#settings') },
      onMessage: incoming, onDisconnect: disconnect,
      postMessage(message) { outgoing.listener(structuredClone(message)) },
      disconnect() { throw Error('Invalid setup port') }
    })
    return { name, onMessage: outgoing, onDisconnect: hook(), disconnect: () => disconnect.listener(),
      postMessage: message => incoming.listener(structuredClone(message)) }
  }
  class UnexpectedSocket {
    constructor() { state.sockets++; throw Error('Unexpected connection') }
  }
  const host = target === 'firefox' ? { browser } : { chrome: browser }
  runInNewContext(read('background.js', target), {
    ...host, AbortController, WebSocket: socket ?? UnexpectedSocket, crypto, TextEncoder, setTimeout, clearTimeout, Date, atob, btoa
  })
  async function send(input: unknown, from = sender) {
    const replies: string[] = []
    const receive = hook<(message: unknown) => void>()
    onConnect.listener({
      name: 'pronuntia:openai', sender: from, onMessage: receive, onDisconnect: hook(),
      disconnect() { replies.push('disconnected') },
      postMessage(message) { replies.push((message as { error: string }).error) }
    })
    receive.listener?.({ selectionId: saved[choiceKey], ...input as object })
    receive.listener?.({ selectionId: saved[choiceKey], ...input as object })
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
  let clears = 0
  store.onPairingChange(() => stops++, () => clears++)
  const initial = await store.selection()
  assert.equal(await store.commit(initial, 'openai'), false)
  assert.equal(await store.activePairing(), undefined)
  assert.ok(await store.commit(initial, 'openai', code))
  assert.equal(clears, 1)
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

test('pairing a second helper for the same provider stops previous requests', async () => {
  const { browser } = fixture()
  const store = consentStore(browser.storage)
  let stops = 0
  store.onPairingChange(() => stops++)
  assert.ok(await store.commit(await store.selection(), 'google', code))
  const first = await store.activePairing()
  assert.ok(await store.commit(await store.selection(), 'google', 'another-fixture-code-123'))
  const second = await store.activePairing()
  assert.notEqual(second?.id, first?.id)
  assert.equal(second?.provider, 'google')
  assert.equal(stops, 1)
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
  store.onPairingChange(() => { stopped = true })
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
function helper(automatic = false) {
  let currentCode = code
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
        const reply = value.action === 'check' ? { ready: true } : { pcm: 'AQIDBAUG' }
        queueMicrotask(() => this.onmessage({ data: JSON.stringify(reply) }))
        return
      }
      const finish = async () => {
        const signature = await proof(currentCode, 'server:' + value.provider + ':' + value.challenge)
        await this.onmessage({ data: signature })
        await flush()
      }
      if (automatic) void finish()
      else { automatic = true; release(finish) }
    }
  }
  return { socket: Socket as unknown as typeof WebSocket, ready, spoken,
    restart() { currentCode = crypto.randomUUID().slice(0, 24) } }
}

test('the paired service, selected engine, tab request and voice must all agree before delivery', async () => {
  const peer = helper(true)
  const f = fixture(peer.socket)
  f.state.allowed = true
  const store = consentStore(f.browser.storage)
  const send = (provider: string, voice: string) => new Promise<unknown>(resolve => {
    const receive = hook<(message: unknown) => void>()
    f.onConnect.listener({
      name: 'pronuntia:' + provider, sender, onMessage: receive, onDisconnect: hook(),
      disconnect() { resolve('disconnected') }, postMessage: resolve
    })
    receive.listener?.({ selectionId: f.saved[choiceKey], ...request, voice, reuseAudio: true, ipa: 'tɛst' })
  })
  const googleVoice = 'en-US-Chirp3-HD-Puck'
  const azureVoice = 'en-US-AriaNeural'
  assert.ok(await store.commit(await store.selection(), 'google', code))
  assert.equal((await store.activePairing())?.provider, 'google')
  assert.deepEqual(structuredClone(await send('google', googleVoice)), { pcm: 'AQIDBAUG' })
  assert.deepEqual(structuredClone(await send('google', azureVoice)), { error: 'provider' })
  assert.deepEqual(structuredClone(await send('azure', azureVoice)), { error: 'setup' })
  f.saved[engineKey] = 'azure'
  assert.equal(await store.activePairing(), undefined)
  assert.ok(await store.commit(await store.selection(), 'azure', code))
  assert.deepEqual(structuredClone(await send('azure', azureVoice)), { pcm: 'AQIDBAUG' })
  assert.deepEqual(structuredClone(await send('google', googleVoice)), { error: 'setup' })
  assert.deepEqual(peer.spoken, [{ ...request, voice: googleVoice, ipa: 'tɛst' }, { ...request, voice: azureVoice, ipa: 'tɛst' }])
  await store.useLocal()
  assert.deepEqual(f.session, {})
})

test('OpenAI reuse needs opt-in, the same text, rate, voice, session and current permission', async t => {
  const peer = helper(true)
  const f = fixture(peer.socket)
  Object.assign(f.saved, engineChoice('openai'))
  f.session['pronuntia.pairing'] = { id: f.saved[choiceKey], code, provider: 'openai' }
  f.state.allowed = true
  const write = f.browser.storage.local.set
  t.after(() => write(engineChoice('local')))
  const play = (input = request, from = sender, reuseAudio = true) => new Promise<{ cached?: boolean; error?: string }>(resolve => {
    const receive = hook<(message: unknown) => void>()
    f.onConnect.listener({
      name: 'pronuntia:openai', sender: from, onMessage: receive, onDisconnect: hook(),
      disconnect() { assert.fail() }, postMessage(message) { resolve(message as { cached?: boolean }) }
    })
    receive.listener({ ...input, reuseAudio, selectionId: f.saved[choiceKey] })
  })
  await play()
  await play()
  assert.equal(peer.spoken.length, 2)
  await write({ [reuseKey]: true })
  await play()
  assert.equal((await play()).cached, true)
  assert.equal(peer.spoken.length, 3)
  await play({ ...request, rate: 1.17 })
  await play({ ...request, text: 'Quercus' })
  await play({ ...request, voice: 'cedar' })
  await play(request, { ...sender, tab: { incognito: true } })
  assert.equal(peer.spoken.length, 7)
  f.state.allowed = false
  assert.equal((await play()).error, 'consent')
  f.state.allowed = true
  await write({ [reuseKey]: false })
  await write({ [reuseKey]: true })
  assert.ok(!(await play()).cached)
  await consentStore(f.browser.storage).commit(await consentStore(f.browser.storage).selection(), 'openai', code)
  assert.ok(!(await play()).cached)
  assert.equal(peer.spoken.length, 9)
  // An unchecked box must take effect even if the storage write is still pending.
  assert.ok(!(await play(request, sender, false)).cached)
  assert.ok(peer.spoken.every(input => !Object.hasOwn(input as object, 'reuseAudio')))
  // A preference change during the permission check invalidates this request's cache access.
  const permission = f.browser.permissions.getAll
  f.browser.permissions.getAll = async () => {
    f.browser.permissions.getAll = permission
    await write({ [reuseKey]: false })
    await write({ [reuseKey]: true })
    return permission()
  }
  assert.ok(!(await play()).cached)
  assert.ok(!(await play()).cached)
  const sent = peer.spoken.length
  peer.restart()
  assert.equal((await play()).error, 'setup')
  assert.equal(peer.spoken.length, sent, 'a restarted helper cannot authorize a cache hit or receive a name')
  await write(engineChoice('local'))
  assert.equal((await play()).error, 'setup')
})

async function pairing(t: TestContext, target: Browser = 'firefox', selected = 'openai', mac = false) {
  const peer = helper()
  const f = fixture(peer.socket, target)
  f.state.allowed = true
  const app = mac ? companion(f) : undefined
  const { window: w } = new JSDOM(read('consent.html', target), {
    runScripts: 'outside-only', url: 'moz-extension://test/consent.html#' + selected
  })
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
  const check = w.document.querySelector<HTMLButtonElement>('#check')!
  return { ...f, app, start, result, input, check, document: w.document, spoken: peer.spoken, ready: peer.ready }
}

for (const [service, label, voice] of [
  ['google', 'Google Cloud TTS', 'en-US-Chirp3-HD-Kore'], ['azure', 'Microsoft Azure Speech', 'en-US-JennyNeural']
] as const) {
  test('setup targets ' + service + ' and tests the account only on explicit request', async t => {
    const f = await pairing(t, 'firefox', service)
    assert.equal(f.onMessage.listener('pronuntia:setup:bad', sender, () => assert.fail()), false)
    assert.equal(f.onMessage.listener('pronuntia:setup:' + service, sender, () => {}), true)
    assert.equal(f.state.url, 'moz-extension://test/consent.html#' + service)
    assert.equal(f.document.querySelector('select')!.value, service)
    assert.ok(f.document.querySelector('#pair')!.textContent.includes(label))
    assert.ok(f.document.querySelector('#command')!.textContent.includes(service))
    const finish = await f.start()
    await finish()
    assert.equal(f.saved[engineKey], service)
    assert.equal(f.result.textContent, label + ' selected. Return to iNaturalist and choose Replay.')
    assert.deepEqual(f.spoken, [])
    const testButton = f.document.querySelector<HTMLButtonElement>('#test-provider')!
    testButton.click()
    assert.equal(testButton.disabled, false)
    await testButton.onclick!.call(testButton, { isTrusted: true } as PointerEvent)
    assert.deepEqual(f.spoken, [{ action: 'check', voice }])
    assert.match(f.result.textContent, /accepted|available/)
    assert.equal(f.state.requests, 1)
  })
}

test('check helper verifies the active pairing without sending speech or changing permissions', async t => {
  const f = await pairing(t)
  const check = async () => {
    f.check.onclick!.call(f.check, { isTrusted: true } as PointerEvent)
    await flush()
  }
  await check()
  assert.match(f.result.textContent, /Pair the helper/)
  const store = consentStore(f.browser.storage)
  await store.commit(await store.selection(), 'openai', code)
  f.state.allowed = false
  await check()
  assert.match(f.result.textContent, /permission/)
  f.state.allowed = true
  f.check.click()
  assert.equal(f.check.disabled, false)
  await check()
  const finish = await f.ready
  await finish()
  assert.match(f.result.textContent, /helper is connected/)
  assert.deepEqual(f.spoken, [])
  assert.equal(f.state.requests, 0)
})

test('a delayed helper check cannot confirm a pairing removed in another tab', async t => {
  const f = await pairing(t)
  const store = consentStore(f.browser.storage)
  await store.commit(await store.selection(), 'openai', code)
  f.check.onclick!.call(f.check, { isTrusted: true } as PointerEvent)
  const finish = await f.ready
  await store.useLocal()
  await finish()
  assert.match(f.result.textContent, /changed/)
  assert.deepEqual(f.spoken, [])
})

for (const target of ['firefox', 'chromium'] as const) {
  test(target + ' setup saves a matched pairing without sending speech', async t => {
    const f = await pairing(t, target)
    const finish = await f.start()
    assert.equal(f.input.value, '')
    assert.equal(f.state.requests, target === 'firefox' ? 1 : 0)
    assert.deepEqual(f.saved, {})
    await finish()
    assert.match(f.result.textContent, /OpenAI selected/)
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
  assert.doesNotMatch(f.result.textContent, /OpenAI selected/)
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
    f.session['pronuntia.pairing'] = { id: f.saved[choiceKey], code, provider: 'openai' }
    f.state.allowed = true
    let receive!: (message: unknown) => void
    const replies: unknown[] = []
    f.onConnect.listener({
      name: 'pronuntia:openai', sender, onDisconnect: hook(),
      onMessage: { addListener(fn) { receive = fn } },
      postMessage(message) { replies.push(message) }, disconnect() {}
    })
    receive({ ...request, selectionId: f.saved[choiceKey] })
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
    assert.deepEqual(structuredClone(replies), outcome === 'success' ? [{ pcm: 'AQIDBAUG' }] : [{ error: 'consent' }])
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
  Object.assign(saved, engineChoice('openai'))
  session['pronuntia.pairing'] = { id: saved[choiceKey], code, provider: 'openai' }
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
  assert.equal(saved[engineKey], undefined)
  assert.match(w.document.querySelector('#result')!.textContent, /Permission denied/)
  state.allowed = true
  await approve()
  assert.equal(saved[engineKey], 'remote')
  assert.equal(state.sockets, 0)
})

test('companion persists without a session secret and cannot be inferred from a legacy selection', async () => {
  const f = fixture()
  const store = consentStore(f.browser.storage)
  const revision = crypto.randomUUID()
  Object.assign(f.saved, { [engineKey]: 'google', [choiceKey]: crypto.randomUUID() })
  assert.equal(await store.activeConnection(), undefined)
  assert.ok(await store.commit(await store.selection(), 'google', code))
  assert.equal((await store.activeConnection())?.mode, 'manual')
  const previous = await store.selection()
  assert.equal(await store.commitNative(previous, 'google', 'invalid'), false)
  assert.ok(await store.commitNative(previous, 'google', revision))
  assert.deepEqual(f.session, {})
  const restored = await consentStore(f.browser.storage).activeConnection()
  assert.deepEqual(restored, { id: f.saved[choiceKey], provider: 'google', revision, mode: 'native', reuse: false })
  assert.equal(await store.activePairing(), undefined)
  assert.equal(await store.commitNative(previous, 'azure', revision), false)
  f.saved[engineKey] = 'azure'
  assert.equal(await store.activeConnection(), undefined)
  await store.useLocal()
  assert.ok(!JSON.stringify(f.saved).includes(revision))
})

function companion(f: ReturnType<typeof fixture>) {
  const state = { revision: crypto.randomUUID(), allowed: true, mac: true, started: 0, requests: [] as unknown[],
    beforeStatus: () => {} }
  const runtime = f.browser.runtime
  runtime.getPlatformInfo = async () => ({ os: state.mac ? 'mac' : 'linux' })
  f.browser.permissions.getAll = async () => ({
    data_collection: f.state.allowed ? ['websiteContent'] : [], permissions: state.allowed ? ['nativeMessaging'] : []
  })
  runtime.connectNative = name => {
    assert.equal(name, 'org.pronuntia.speech')
    state.started++
    const receive = hook<(message: unknown) => void>()
    return {
      onMessage: receive, onDisconnect: hook(), disconnect() {},
      postMessage(frame) {
        const { kind, v, id, provider, request } = structuredClone(frame) as Record<string, unknown>
        const reply = (fields: unknown) => queueMicrotask(() => receive.listener({ v, id, provider, ...fields as object }))
        if (kind === 'status') {
          state.beforeStatus()
          return reply({ kind, revision: state.revision })
        }
        state.requests.push(request)
        if ((request as { action?: string }).action === 'check') return reply({ kind: 'ready' })
        reply({ kind: 'chunk', data: 'AQIDBAUG', index: 0 })
        reply({ kind: 'end', bytes: 6 })
      }
    }
  }
  return state
}

test('native playback rechecks credentials before cache hits, consent before delivery and never falls back', async () => {
  const f = fixture()
  const native = companion(f)
  f.state.allowed = true
  const store = consentStore(f.browser.storage)
  await store.commitNative(await store.selection(), 'openai', native.revision)
  await f.browser.storage.local.set({ [reuseKey]: true })
  const play = () => f.send({ ...request, reuseAudio: true })
  assert.equal(await play(), undefined)
  assert.equal(await play(), undefined)
  assert.equal(native.started, 2)
  assert.deepEqual(native.requests, [request])
  native.revision = crypto.randomUUID()
  assert.equal(await play(), 'replaced')
  native.allowed = false
  assert.equal(await play(), 'consent')
  f.onRemoved.listener({ permissions: ['nativeMessaging'] })
  await flush()
  assert.equal(f.saved[engineKey], 'local')
  assert.equal(f.state.sockets, 0)
  assert.deepEqual(native.requests, [request])
})

test('only Mac Firefox offers a trusted native opt-in, two separate checks and a manual alternative', async t => {
  for (const browser of ['chromium', 'firefox'] as const) {
    const plain = await pairing(t, browser)
    assert.equal(plain.document.getElementById('connection-choice')!.hidden, true)
  }
  const f = await pairing(t, 'firefox', 'openai', true)
  const control = f.document.querySelector<HTMLButtonElement>('#use-mac')!
  const mode = f.document.querySelector<HTMLSelectElement>('#connection')!
  const storage = consentStore(f.browser.storage)
  const click = async (button: HTMLButtonElement) => {
    await button.onclick!.call(button, { isTrusted: true } as PointerEvent)
    await flush()
  }
  assert.equal(mode.value, 'native')
  assert.equal(f.document.getElementById('terminal')!.hidden, true)
  control.click()
  assert.equal(f.app!.started, 0)
  f.state.allowed = false
  await click(control)
  assert.equal(f.app!.started, 0)
  assert.equal(await storage.activeConnection(), undefined)
  f.state.allowed = true
  await click(control)
  assert.equal((await storage.activeConnection())?.mode, 'native')
  assert.equal(f.app!.started, 1)
  await click(f.check)
  assert.match(f.result.textContent, /companion is connected/)
  assert.deepEqual(f.app!.requests, [])
  await click(f.document.querySelector<HTMLButtonElement>('#test-provider')!)
  assert.deepEqual(f.app!.requests, [{ action: 'check', voice: 'marin' }])
  assert.match(f.result.textContent, /No audio requested/)
  mode.value = 'manual'
  mode.dispatchEvent(new f.document.defaultView!.Event('change'))
  assert.equal(f.document.getElementById('terminal')!.hidden, false)
  assert.equal((await storage.activeConnection())?.mode, 'native')
})

test('a failed cleanup cannot restore the old code or hide the new native choice', async () => {
  for (const operation of ['get', 'remove'] as const) {
    const { browser } = fixture()
    const store = consentStore(browser.storage)
    await store.commit(await store.selection(), 'google', code)
    browser.storage.session[operation] = async () => { throw Error('unavailable') }
    assert.equal(await store.commitNative(await store.selection(), 'azure', crypto.randomUUID()), true)
    assert.equal((await store.activeConnection())?.mode, 'native')
    assert.equal(await store.activePairing(), undefined)
  }
})

test('Reset and missing grants during native setup win over the delayed status reply', async t => {
  for (const change of ['reset', 'revoked', 'missed notification']) {
    const f = await pairing(t, 'firefox', 'google', true)
    const store = consentStore(f.browser.storage)
    const button = f.document.querySelector<HTMLButtonElement>('#use-mac')!
    f.app!.beforeStatus = () => {
      if (change === 'reset') void store.useLocal()
      else {
        f.app!.allowed = false
        if (change === 'revoked') f.onRemoved.listener({ permissions: ['nativeMessaging'] })
      }
    }
    await button.onclick!.call(button, { isTrusted: true } as PointerEvent)
    assert.equal(await store.activeConnection(), undefined)
    assert.deepEqual(f.app!.requests, [])
    assert.equal(f.state.sockets, 0)
    assert.equal(f.app!.started, 1)
  }
})

test('content scripts and subframes cannot request companion inspections', () => {
  const f = fixture()
  const app = companion(f)
  f.state.allowed = true
  const setup = { ...sender, url: f.browser.runtime.getURL('consent.html') }
  for (const from of [sender, { ...setup, id: 'other' }, { ...setup, frameId: 1 }]) {
    let denied = false
    f.onConnect.listener({
      name: 'pronuntia:companion', sender: from, onMessage: hook(), onDisconnect: hook(),
      postMessage() { assert.fail() }, disconnect() { denied = true }
    })
    assert.ok(denied)
  }
  assert.equal(app.started, 0)
})

test('native playback never sends a name if authorization changes during the handshake', async () => {
  for (const change of ['reset', 'permission', 'provider']) {
    const f = fixture()
    const app = companion(f)
    f.state.allowed = true
    const store = consentStore(f.browser.storage)
    await store.commitNative(await store.selection(), 'openai', app.revision)
    app.beforeStatus = () => {
      if (change === 'reset') void store.useLocal()
      if (change === 'permission') app.allowed = false
      if (change === 'provider') f.saved[engineKey] = 'azure'
    }
    assert.equal(await f.send(request), 'consent')
    assert.equal(app.started, 1)
    assert.deepEqual(app.requests, [])
  }
})

test('a stale final save can never restore cloud speech after Reset', async () => {
  for (const target of ['native', 'manual', 'remote']) {
    const f = fixture()
    const store = consentStore(f.browser.storage)
    const start = await store.selection()
    const write = f.browser.storage.local.set
    f.browser.storage.local.set = async edits => {
      if (edits[engineKey] !== 'local') await store.useLocal()
      await write(edits)
    }
    const result = target === 'native' ? await store.commitNative(start, 'openai', crypto.randomUUID()) :
      await store.commit(start, target === 'remote' ? 'remote' : 'google', code)
    assert.equal(result, false, target)
    assert.equal(await store.activeConnection(), undefined)
    assert.equal((await store.selection()).engine, 'local')
    assert.deepEqual(f.session, {})
  }
})

function failReadback(browser: ExtensionAPI) {
  const write = browser.storage.local.set
  const read = browser.storage.local.get
  browser.storage.local.set = async updates => {
    await write(updates)
    browser.storage.local.get = async () => {
      browser.storage.local.get = read
      throw Error('read interrupted')
    }
  }
}

test('a failed receipt check is distinct from a failed write', async () => {
  const { browser } = fixture()
  const store = consentStore(browser.storage)
  failReadback(browser)
  assert.equal(await store.commitNative(await store.selection(), 'google', crypto.randomUUID()), 'unverified')
  assert.equal((await store.activeConnection())?.provider, 'google')
})

test('setup reports an unverified saved choice without claiming the account is inactive', async t => {
  const f = await pairing(t, 'firefox', 'google', true)
  failReadback(f.browser)
  const button = f.document.querySelector<HTMLButtonElement>('#use-mac')!
  await button.onclick!.call(button, { isTrusted: true } as PointerEvent)
  assert.match(f.result.textContent, /saved your choice.*Reopen setup/)
  assert.equal((await consentStore(f.browser.storage).activeConnection())?.provider, 'google')
  assert.deepEqual(f.app!.requests, [])
})

test('an old gesture cannot use a new account or switch transport for the same provider', async () => {
  const f = fixture()
  const app = companion(f)
  f.state.allowed = true
  const store = consentStore(f.browser.storage)
  await store.commit(await store.selection(), 'openai', code)
  const prior = f.saved[choiceKey]
  await store.commitNative(await store.selection(), 'openai', app.revision)
  assert.equal(await f.send({ ...request, selectionId: prior }), 'consent')
  assert.equal(await f.send({ ...request, selectionId: undefined }), 'consent')
  assert.equal(app.started, 0)
  assert.deepEqual(app.requests, [])
})

test('a clip which expires during the native status check cannot be replayed', async t => {
  t.mock.timers.enable({ apis: ['Date'] })
  const f = fixture()
  const app = companion(f)
  f.state.allowed = true
  const store = consentStore(f.browser.storage)
  t.after(() => store.useLocal())
  await store.commitNative(await store.selection(), 'openai', app.revision)
  await f.browser.storage.local.set({ [reuseKey]: true })
  const play = () => f.send({ ...request, reuseAudio: true })
  await play()
  app.beforeStatus = () => t.mock.timers.tick(601_000)
  await play()
  assert.equal(app.requests.length, 2)
})

test('a failed private request cannot evict a regular clip, and reuse needs current consent', async t => {
  const f = fixture()
  const app = companion(f)
  f.state.allowed = true
  const store = consentStore(f.browser.storage)
  t.after(() => store.useLocal())
  await store.commitNative(await store.selection(), 'openai', app.revision)
  await f.browser.storage.local.set({ [reuseKey]: true })
  const play = (from = sender) => f.send({ ...request, reuseAudio: true }, from)
  await play()
  const connect = f.browser.runtime.connectNative
  f.browser.runtime.connectNative = () => { throw Error('Unavailable') }
  assert.equal(await play({ ...sender, tab: { incognito: true } }), 'companion')
  f.browser.runtime.connectNative = connect
  await play()
  assert.equal(app.requests.length, 1)
  // Simulate a delayed storage notification during the local proof.
  app.beforeStatus = () => { f.saved[reuseKey] = false }
  await play()
  assert.equal(app.requests.length, 2)
})

test('a declined prompt cancels a previous setup without revoking the existing connection', async () => {
  const f = fixture()
  const store = consentStore(f.browser.storage)
  await store.commit(await store.selection(), 'openai', code)
  const before = await store.selection()
  await store.refuse(before)
  assert.equal(await store.commitNative(before, 'google', crypto.randomUUID()), false)
  assert.equal((await store.activePairing())?.provider, 'openai')
  assert.ok(await store.commitNative(await store.selection(), 'google', crypto.randomUUID()))
  assert.equal((await store.activeConnection())?.provider, 'google')
})

test('late cleanup from a native switch cannot delete a newer pairing', async () => {
  const f = fixture()
  const store = consentStore(f.browser.storage)
  await store.commit(await store.selection(), 'openai', code)
  const remove = f.browser.storage.session.remove
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  f.browser.storage.session.remove = async key => { await pending; await remove(key) }
  const first = store.commitNative(await store.selection(), 'openai', crypto.randomUUID())
  await flush()
  f.browser.storage.session.remove = remove
  await store.commit(await store.selection(), 'google', 'new-pairing')
  release()
  await first
  assert.equal((await store.activePairing())?.code, 'new-pairing')
})

test('provider check reports the requested voice even when the preference changes', async t => {
  const f = await pairing(t, 'firefox', 'openai', true)
  const store = consentStore(f.browser.storage)
  await store.commitNative(await store.selection(), 'openai', f.app!.revision)
  const connect = f.browser.runtime.connect!
  f.browser.runtime.connect = options => {
    f.saved['pronuntia.v1.openAIVoice'] = 'cedar'
    return connect(options)
  }
  const check = f.document.querySelector<HTMLButtonElement>('#test-provider')!
  await check.onclick!.call(check, { isTrusted: true } as PointerEvent)
  assert.deepEqual(f.app!.requests, [{ action: 'check', voice: 'cedar' }])
  assert.match(f.result.textContent, /Cedar/)
})

test('a terminal provider check stops immediately when another tab selects Local', async t => {
  const f = await pairing(t, 'chromium')
  const store = consentStore(f.browser.storage)
  await store.commit(await store.selection(), 'openai', code)
  const check = f.document.querySelector<HTMLButtonElement>('#test-provider')!
  const result = check.onclick!.call(check, { isTrusted: true } as PointerEvent)
  const complete = await f.ready
  await store.useLocal()
  await flush()
  assert.match(f.result.textContent, /changed/)
  await complete()
  await result
  assert.deepEqual(f.spoken, [])
})
