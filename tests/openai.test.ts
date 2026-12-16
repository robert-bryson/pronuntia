import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter, once } from 'node:events'
import { spawnSync } from 'node:child_process'
import https, { type RequestOptions } from 'node:https'
import { buildHelper, verifyHelperImports } from '../scripts/helper.ts'
import { WebSocket } from 'ws'
import { serve } from '../tools/openai/server.ts'
import { synthesize } from '../tools/openai/realtime.ts'
import { maxBytes, proof, validRequest, type Request } from '../src/audio/openai.ts'
import { decodeSpeech, openAIPort } from '../src/audio/pcm.ts'
import { relay } from '../src/extension/relay.ts'
import type { SpeechChannel } from '../src/extension/api.ts'

const sample: Request = { text: 'Semele decisa', rate: 0.9, voice: 'marin' }
function delivery(request: Request, signal = new AbortController().signal, authorized = async () => true) {
  return { request, signal, authorized }
}

const code = 'fixture-pairing-code-123'
const pcm = Buffer.from([0, 64, 0, 32, 0, 0]).toString('base64')

test('the release helper may depend only on built-in Node modules', () => {
  verifyHelperImports([{ path: 'node:crypto' }, { path: 'stream' }])
  for (const path of ['ws', './secret.js']) {
    assert.throws(() => verifyHelperImports([{ path: 'node:crypto' }, { path }]), /Unexpected runtime dependency/)
  }
})

test('the standalone helper builds reproducibly and refuses redirected output with or without a key', async () => {
  const helper = await buildHelper()
  assert.deepEqual(await buildHelper(), helper)
  assert.match(helper.toString(), /Permission is hereby granted/)
  const result = spawnSync(process.execPath, ['--input-type=module'], {
    env: { OPENAI_API_KEY: '' }, input: helper, encoding: 'utf8'
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /interactive terminal/)
  assert.equal(result.stdout, '')
  const redirected = spawnSync(process.execPath, ['--input-type=module'], {
    env: { OPENAI_API_KEY: 'fixture' }, input: helper, encoding: 'utf8', timeout: 1500
  })
  assert.equal(redirected.stdout, '')
  assert.equal(redirected.status, 1)
  assert.match(redirected.stderr, /interactive terminal/)
})

test('OpenAI request accepts only short speech text, supported voices and preset rates', () => {
  assert.ok(validRequest(sample))
  assert.ok(validRequest({ ...sample, rate: 0.62, voice: 'cedar' }))
  for (const text of [null, '<tag>', '  ', 'a'.repeat(301), 'a\nb']) assert.ok(!validRequest({ ...sample, text }))
  for (const data of [undefined, {}, { ...sample, voice: 'custom' }, { ...sample, rate: 20 }]) assert.ok(!validRequest(data))
})

test('an unverified helper never receives the code or the selected speech text', async () => {
  for (const failure of ['binary', 'malformed', 'unverified', 'closed', 'oversize', 'invalid']) {
    const sent: string[] = []
    const socket = {
      readyState: WebSocket.OPEN as number,
      onmessage: async (_event: { data: unknown }) => {},
      send(value: string) { sent.push(value) },
      close() { this.readyState = WebSocket.CLOSED }
    }
    const result = relay(code, delivery(sample), () => socket as unknown as globalThis.WebSocket)
    if (failure === 'closed') socket.close()
    const data = failure === 'binary' ? new Uint8Array() : failure === 'malformed' ? 'bad' : crypto.randomUUID()
    await socket.onmessage({ data })
    if (failure === 'unverified') await socket.onmessage({ data: 'incorrect proof' })
    if (failure === 'oversize' || failure === 'invalid') {
      const { challenge } = JSON.parse(sent[0]!)
      await socket.onmessage({ data: await proof(code, 'server:' + challenge) })
      assert.deepEqual(JSON.parse(sent[1]!), sample)
      await socket.onmessage({ data: failure === 'invalid' ? 'invalid json' : 'x'.repeat(maxBytes * 2 + 1) })
    } else {
      assert.ok(sent.every(value => !value.includes(sample.text)))
    }
    assert.deepEqual(await result, { error: 'setup' })
    assert.ok(sent.every(value => !value.includes(code)))
  }
})

test('the real helper only accepts authenticated extension connections and cancels unfinished work', async t => {
  const received: Request[] = []
  let start!: () => void
  const started = new Promise<void>(resolve => { start = resolve })
  let cancel!: () => void
  const cancelled = new Promise<void>(resolve => { cancel = resolve })
  const server = serve(code, async (input, signal) => {
    received.push(input)
    if (input.text === 'Rosa') {
      start()
      signal.addEventListener('abort', () => cancel())
      await cancelled
    }
    if (input.text === 'Pinus') return { error: 'quota' }
    if (input.text === 'Acer') return { error: 'provider' }
    if (input.text === 'Quercus') throw Error('private provider details')
    return { pcm }
  }, 0)
  t.after(() => { for (const peer of server.clients) peer.terminate(); server.close() })
  await once(server, 'listening')
  const address = server.address()
  assert.ok(address && typeof address === 'object')
  assert.equal(address.address, '127.0.0.1')
  const connect = (origin = 'moz-extension://test-id') => () => new WebSocket(
    'ws://127.0.0.1:' + address.port + '/speech', { origin }
  ) as unknown as globalThis.WebSocket
  const denied = { error: 'setup' }
  const blocked = delivery(sample, undefined, async () => false)
  assert.deepEqual(await relay(code, blocked, connect()), { error: 'consent' })
  const controller = new AbortController()
  const cancelledCheck = delivery(sample, controller.signal, async () => {
    controller.abort()
    return true
  })
  assert.deepEqual(await relay(code, cancelledCheck, connect()), denied)
  assert.deepEqual(await relay(code, delivery(sample), connect('https://www.inaturalist.org')), denied)
  assert.deepEqual(await relay('incorrect', delivery(sample), connect()), denied)
  assert.equal(await relay(code, null, connect()), 'paired')
  assert.deepEqual(await relay(code, delivery({ ...sample, text: '<bad>' }), connect()), denied)
  assert.equal(received.length, 0)
  assert.deepEqual(await relay(code, delivery(sample), connect('chrome-extension://test')), { pcm })
  assert.deepEqual(received, [sample])
  assert.deepEqual(await relay(code, delivery({ ...sample, text: 'Pinus' }), connect()), { error: 'quota' })
  assert.deepEqual(await relay(code, delivery({ ...sample, text: 'Acer' }), connect()), { error: 'provider' })
  assert.deepEqual(await relay(code, delivery({ ...sample, text: 'Quercus' }), connect()), denied)
  const abort = new AbortController()
  const result = relay(code, delivery({ ...sample, text: 'Rosa' }, abort.signal), connect())
  await started
  abort.abort()
  assert.deepEqual(await result, denied)
  await cancelled
  assert.deepEqual(await relay(code, delivery(sample, abort.signal), connect()), denied)
})

test('the built-in relay endpoint is loopback-only and malformed handshakes close cleanly', async t => {
  const server = serve(code, async () => assert.fail('Unexpected synthesis'), 0)
  t.after(() => { for (const peer of server.clients) peer.terminate(); server.close() })
  await once(server, 'listening')
  const address = server.address()
  assert.ok(address && typeof address === 'object')
  const endpoint = 'ws://127.0.0.1:' + address.port + '/speech'
  const options = { origin: 'moz-extension://test' }
  class TestSocket extends WebSocket {
    constructor(url: string) {
      assert.equal(url, 'ws://127.0.0.1:39761/speech')
      super(endpoint, options)
    }
  }
  const original = globalThis.WebSocket
  Object.defineProperty(globalThis, 'WebSocket', { configurable: true, writable: true, value: TestSocket })
  t.after(() => { globalThis.WebSocket = original })
  assert.equal(await relay(code, null), 'paired')

  const invalid = new WebSocket(endpoint, options)
  await once(invalid, 'message')
  invalid.send('invalid JSON')
  assert.equal((await once(invalid, 'close'))[0], 1008)

  const oversized = new WebSocket(endpoint, options)
  await once(oversized, 'message')
  oversized.send('x'.repeat(4097))
  await once(oversized, 'close')

  t.mock.timers.enable({ apis: ['setTimeout'] })
  const idle = new WebSocket(endpoint, options)
  await once(idle, 'message')
  const closed = once(idle, 'close')
  t.mock.timers.tick(24000)
  await closed
})

function provider() {
  const requests: object[] = []
  const socket = Object.assign(new EventEmitter(), {
    close() { socket.emit('close') },
    send(value: string) { requests.push(JSON.parse(value)) }
  })
  const stop = new AbortController()
  const answer = synthesize('fixture', sample, stop.signal, (url, token) => {
    assert.equal(url, 'wss://api.openai.com/v1/realtime?model=gpt-realtime-2.1-mini')
    assert.equal(token, 'fixture')
    return socket as unknown as WebSocket
  })
  function send(type: string, payload = {}) { socket.emit('message', JSON.stringify({ type, ...payload })) }
  send('session.created')
  send('session.updated')
  send('session.updated')
  return { requests, send, answer, socket, stop }
}

test('the helper sends its bearer header only to the fixed provider and hides startup errors', async t => {
  let sent: RequestOptions | undefined
  // Stop the real ws client at the HTTP boundary before it can open a connection.
  t.mock.method(https, 'request', (options: RequestOptions) => {
    sent = options
    throw Error('Simulated connection failure with private details')
  })
  const result = await synthesize('fixture', sample, new AbortController().signal)
  assert.deepEqual(result, { error: 'provider' })
  assert.equal(sent?.host, 'api.openai.com')
  assert.equal(sent?.path, '/v1/realtime?model=gpt-realtime-2.1-mini')
  const headers = sent?.headers as Record<string, unknown>
  assert.equal(headers.Authorization, 'Bearer fixture')
  assert.doesNotMatch(JSON.stringify(headers), /Semele|inaturalist/)
})

test('one Realtime turn specifies only the selected speech text and audio settings and joins PCM chunks', async () => {
  const p = provider()
  assert.equal(p.requests.length, 2)
  const [update, create] = JSON.parse(JSON.stringify(p.requests))
  assert.equal(update.type, 'session.update')
  assert.deepEqual(update.session.audio.output, { format: { type: 'audio/pcm', rate: 24000 }, voice: 'marin', speed: 0.9 })
  assert.equal(create.type, 'response.create')
  assert.equal(create.response.conversation, 'none')
  assert.deepEqual(create.response.input, [{ type: 'message', role: 'user', content: [{ type: 'input_text', text: sample.text }] }])
  assert.doesNotMatch(JSON.stringify(p.requests), /fixture|inaturalist|http|api.key/i)
  p.send('response.output_audio.delta', { delta: 'AQI=' })
  p.send('response.output_audio.delta', { delta: 'AwQ=' })
  p.send('response.done', { response: { status: 'completed' } })
  assert.deepEqual(await p.answer, { pcm: 'AQIDBA==' })
})

test('cancellation, incomplete audio, bounded responses and provider failures never report success', async () => {
  const cancelled = await synthesize('fixture', sample, AbortSignal.abort(), () => assert.fail('Unexpected connection'))
  assert.deepEqual(cancelled, { error: 'provider' })
  for (const statusCode of [401, 429]) {
    const p = provider()
    let destroyed = false
    p.socket.emit('unexpected-response', {}, { statusCode, destroy() { destroyed = true } })
    p.send('session.created')
    assert.ok(destroyed)
    assert.equal(p.requests.length, 2)
    assert.deepEqual(await p.answer, { error: statusCode === 429 ? 'quota' : 'provider' })
  }
  for (const trigger of [
    (p: ReturnType<typeof provider>) => p.stop.abort(),
    (p: ReturnType<typeof provider>) => p.socket.emit('error', Error('secret')),
    (p: ReturnType<typeof provider>) => p.socket.emit('message', 'bad JSON'),
    (p: ReturnType<typeof provider>) => p.send('response.output_audio.delta', { delta: 'AQI=trailing' }),
    (p: ReturnType<typeof provider>) => p.send('response.output_audio.delta', { delta: [] }),
    (p: ReturnType<typeof provider>) => p.send('response.done', { response: { status: 'incomplete' } }),
    (p: ReturnType<typeof provider>) => p.send('response.output_audio.delta', { delta: Buffer.alloc(maxBytes + 1).toString('base64') }),
    (p: ReturnType<typeof provider>) => p.send('error', { error: { code: 'invalid_api_key', message: 'secret' } })
  ]) {
    const p = provider()
    trigger(p)
    assert.deepEqual(await p.answer, { error: 'provider' })
  }
  const p = provider()
  p.send('error', { error: { code: 'rate_limit_exceeded' } })
  assert.deepEqual(await p.answer, { error: 'quota' })
})

test('PCM gain and fade reach zero before trailing silence without affecting earlier speech', () => {
  const samples = Buffer.alloc(2 * 1600)
  for (let i = 0; i < 1200; i++) samples.writeInt16LE(i === 0 ? -32768 : 16384, i * 2)
  const decoded = decodeSpeech(samples.toString('base64'))
  assert.equal(decoded.length, 1600)
  assert.ok(Math.abs(decoded[0]! + 0.8) < 0.0001)
  assert.ok(Math.abs(decoded[599]! - 0.4) < 0.0001)
  assert.ok(Math.abs(decoded[899]! - 0.2) < 0.0001)
  assert.equal(decoded[1199], 0)
  assert.ok(decoded.slice(1200).every(n => n === 0))
  for (const invalid of ['', 'AA==', 'AAAAAA==', 'A'.repeat(maxBytes * 2)]) assert.throws(() => decodeSpeech(invalid))
})

test('OpenAI playback closes the channel, stops audio and rejects stale or failed replies', async t => {
  const calls: string[] = []
  const source = { connect() {}, disconnect() {}, start() { calls.push('play') }, stop() {}, onended: null as (() => void) | null }
  class Context {
    async resume() {}
    async close() { calls.push('close') }
    createBuffer() { return { copyToChannel() {} } }
    createBufferSource() { return source }
  }
  Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: Context })
  t.after(() => { Reflect.deleteProperty(globalThis, 'AudioContext') })
  let receive!: (reply: unknown) => void
  let disconnected!: () => void
  const channel: SpeechChannel = {
    name: 'fixture', disconnect() {},
    onMessage: { addListener(listener) { receive = listener } },
    onDisconnect: { addListener(listener) { disconnected = listener } },
    postMessage(message) { assert.deepEqual(message, sample) }
  }
  const port = openAIPort(() => channel, () => 'marin')
  assert.equal(port.availability(), 'ready')
  const begin = () => port.start(sample.text, sample.rate, {
    started() { calls.push('started') }, ended() { calls.push('ended') }, failed(error) { calls.push(error) }
  })
  begin()
  port.stop()
  await Promise.resolve()
  begin()
  await Promise.resolve()
  const late = receive
  port.stop()
  late({ pcm })
  disconnected()
  begin()
  await Promise.resolve()
  receive({ pcm })
  disconnected()
  receive({ pcm })
  const ended = source.onended!
  ended()
  ended()
  assert.deepEqual(calls, ['close', 'close', 'play', 'started', 'close', 'ended'])
  begin()
  await Promise.resolve()
  receive(undefined)
  assert.equal(calls.at(-1), 'provider')
  for (const [reply, expected] of [[{ pcm: 'A' }, 'provider'], [{ error: 'quota' }, 'quota'], [null, 'setup']] as const) {
    begin()
    await Promise.resolve()
    if (reply) receive(reply)
    else disconnected()
    assert.equal(calls.at(-1), expected)
  }
  source.start = () => { throw Error('Cannot start') }
  source.stop = () => { throw Error('Not started') }
  Context.prototype.close = async () => { throw Error('Already closed') }
  begin()
  await Promise.resolve()
  receive({ pcm })
  assert.equal(calls.at(-1), 'provider')
  Context.prototype.resume = async () => { throw Error('Blocked by user preferences') }
  begin()
  await new Promise<void>(resolve => setImmediate(resolve))
  assert.equal(calls.at(-1), 'blocked')
})
