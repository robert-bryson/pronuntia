import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { JSDOM } from 'jsdom'
import { artifacts } from '../scripts/artifacts.ts'
import { compile } from '../scripts/catalog.ts'
import { installSpeech } from '../fixtures/speech.ts'
import type { ExtensionAPI, SpeechChannel } from '../src/extension/api.ts'
import { engineKey } from '../src/platform/preferences.ts'

const files = await artifacts(compile([]))
const read = (file: string) => files.get('firefox/' + file)!.toString()
const flush = () => new Promise<void>(resolve => setImmediate(resolve))
const sender = { id: 'test', frameId: 0, url: 'https://www.inaturalist.org/taxa/48225' }
const request = { text: 'Semele decisa', rate: 0.9, voice: 'marin' }

function hook<T>() {
  let listener: T
  return { addListener(fn: T) { listener = fn }, get listener() { return listener } }
}

function fixture() {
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
  runInNewContext(read('background.js'), { browser, AbortController, WebSocket: UnexpectedSocket })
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
  return { browser, state, session, saved, send, onMessage, onRemoved }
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
  session['pronuntia.pairing'] = 'fixture'
  state.allowed = true
  saved[engineKey] = 'local'
  assert.equal(await send(request), 'consent')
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
