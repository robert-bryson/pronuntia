import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter, once } from 'node:events'
import { spawnSync } from 'node:child_process'
import https, { type RequestOptions } from 'node:https'
import { buildHelper, verifyHelperImports } from '../scripts/helper.ts'
import { poppyCheck } from '../scripts/poppy-check.ts'
import { WebSocket } from 'ws'
import { serve } from '../tools/speech/server.ts'
import { synthesize } from '../tools/speech/realtime.ts'
import { maxBytes, proof, validRequest, type Request } from '../src/audio/cloud.ts'
import { decodeSpeech, cloudPort } from '../src/audio/pcm.ts'
import { relay } from '../src/extension/relay.ts'
import { speechCache } from '../src/extension/cache.ts'
import type { SpeechChannel } from '../src/extension/api.ts'

const sample: Request = { text: 'Semele decisa', rate: 0.9, voice: 'marin' }
function delivery(request: Request, signal = new AbortController().signal, authorized = async () => true) {
  return { request, signal, authorized }
}

const code = 'fixture-pairing-code-123'
const pcm = Buffer.from([0, 64, 0, 32, 0, 16]).toString('base64')

test('one live check uses the fixed poppy request, renders WAV and never retries on failure', async () => {
  const sent: Request[] = []
  const { wave, report } = await poppyCheck(async request => {
    sent.push(request)
    return { pcm, firstAudioMs: 420, tokens: 164 }
  })
  assert.deepEqual(sent, [{ text: 'Eschscholzia californica', rate: 0.9, voice: 'marin' }])
  assert.ok(wave)
  assert.equal(wave.toString('ascii', 0, 4), 'RIFF')
  assert.equal(wave.readUInt32LE(24), 24000)
  assert.equal(wave.readUInt32LE(40), 6)
  assert.ok(wave.readInt16LE(46) > 0)
  assert.equal(wave.readInt16LE(48), 0)
  assert.equal(report.firstAudioMs, 420)
  assert.equal(report.tokens, 164)
  const denied = await poppyCheck(async request => { sent.push(request); return { error: 'quota' } })
  assert.equal(sent.length, 2)
  assert.equal(denied.report.error, 'quota')
  assert.equal(denied.wave, undefined)
  assert.equal((await poppyCheck(async () => ({ pcm: 'AAAA' }))).report.error, 'audio')
})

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

test('OpenAI request accepts only short speech text, supported voices and bounded rates', () => {
  assert.ok(validRequest(sample))
  assert.ok(validRequest({ ...sample, rate: 0.62, voice: 'cedar' }))
  for (const rate of [0.5, 0.57, 1, 1.21, 1.5]) assert.ok(validRequest({ ...sample, rate }))
  for (const rate of [0.49, 1.51, 0.919, '0.90', Infinity]) assert.ok(!validRequest({ ...sample, rate }))
  for (const text of [null, '<tag>', '  ', 'a'.repeat(301), 'a\nb']) assert.ok(!validRequest({ ...sample, text }))
  for (const data of [undefined, {}, { ...sample, voice: 'custom' }, { ...sample, rate: 20 }]) assert.ok(!validRequest(data))
})

test('the packaged helper rejects unknown or repeated provider names without disclosing the argument', async () => {
  const helper = await buildHelper()
  for (const args of [['azure', 'azure'], ['google', 'secret-value']]) {
    const run = spawnSync(process.execPath, ['--input-type=module', '-', ...args], {
      env: {}, input: helper, encoding: 'utf8', timeout: 2500
    })
    assert.equal(run.status, 1)
    assert.match(run.stderr, /openai.*google.*azure/)
    assert.doesNotMatch(run.stderr, /secret-value/)
    assert.equal(run.stdout, '')
  }
})

test('the replay cache expires audio, evicts the least recently played clip and discards invalid or late replies', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const cache = speechCache()
  const lookup = (text: string) => cache.lookup('pair', { ...sample, text })
  const add = (text: string, data = pcm) => lookup(text).remember!(data)
  for (let i = 0; i < 12; i++) add(String(i))
  assert.equal(lookup('0').cached, true)
  add('12')
  assert.ok(!lookup('1').cached)
  assert.equal(lookup('0').pcm, pcm)
  t.mock.timers.tick(599999)
  assert.equal(lookup('0').pcm, pcm)
  t.mock.timers.tick(1)
  assert.ok(!lookup('0').cached)
  add('silent', 'AAAAAA==')
  assert.ok(!lookup('silent').cached)
  const late = lookup('late')
  const generation = cache.generation
  cache.clear()
  assert.notEqual(cache.generation, generation)
  late.remember!(pcm)
  assert.ok(!lookup('late').cached)
  const first = lookup('shared')
  add('shared')
  first.remember!('invalid')
  assert.equal(lookup('shared').pcm, pcm)
  t.mock.timers.setTime(Date.now() + 601000)
  assert.ok(!lookup('shared').cached)
  const big = Buffer.alloc(maxBytes, 16).toString('base64')
  for (let i = 0; i < 4; i++) add(String(i), big)
  assert.ok(!lookup('0').cached)
  assert.ok(lookup('1').cached)
  cache.clear()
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
    const result = relay(code, 'openai', delivery(sample), () => socket as unknown as globalThis.WebSocket)
    if (failure === 'closed') socket.close()
    const data = failure === 'binary' ? new Uint8Array() : failure === 'malformed' ? 'bad' : crypto.randomUUID()
    await socket.onmessage({ data })
    if (failure === 'unverified') await socket.onmessage({ data: 'incorrect proof' })
    if (failure === 'oversize' || failure === 'invalid') {
      const { challenge } = JSON.parse(sent[0]!)
      await socket.onmessage({ data: await proof(code, 'server:openai:' + challenge) })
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
  const server = serve(code, { openai: async (input, signal) => {
    assert.ok('text' in input)
    received.push(input)
    if (input.text === 'Rosa') {
      start()
      signal.addEventListener('abort', () => cancel())
      await cancelled
    }
    if (input.text === 'Pinus') return { error: 'quota' }
    if (input.text === 'Salvia') return { pcm, firstAudioMs: 370 }
    if (input.text === 'Ribes') return { error: 'private text' } as never
    if (input.text === 'Acer') return { error: 'provider' }
    if (input.text === 'Quercus') throw Error('private provider details')
    return { pcm }
  } }, 0)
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
  assert.deepEqual(await relay(code, 'openai', blocked, connect()), { error: 'consent' })
  const controller = new AbortController()
  const cancelledCheck = delivery(sample, controller.signal, async () => {
    controller.abort()
    return true
  })
  assert.deepEqual(await relay(code, 'openai', cancelledCheck, connect()), denied)
  assert.deepEqual(await relay(code, 'openai', delivery(sample), connect('https://www.inaturalist.org')), denied)
  assert.deepEqual(await relay('incorrect', 'openai', delivery(sample), connect()), denied)
  assert.equal(await relay(code, 'openai', null, connect()), 'paired')
  assert.deepEqual(await relay(code, 'openai', delivery({ ...sample, text: '<bad>' }), connect()), denied)
  const cached = { ...delivery(sample), cached: () => ({ pcm, cached: true }) }
  assert.deepEqual(await relay('stale', 'openai', cached, connect()), denied)
  assert.deepEqual(await relay(code, 'openai', cached, connect()), { pcm, cached: true })
  assert.equal(received.length, 0)
  assert.deepEqual(await relay(code, 'openai', delivery(sample), connect('chrome-extension://test')), { pcm })
  assert.deepEqual(received, [sample])
  assert.deepEqual(await relay(code, 'openai', delivery({ ...sample, text: 'Salvia' }), connect()), { pcm, firstAudioMs: 370 })
  assert.deepEqual(await relay(code, 'openai', delivery({ ...sample, text: 'Ribes' }), connect()), { error: 'provider' })
  assert.deepEqual(await relay(code, 'openai', delivery({ ...sample, text: 'Pinus' }), connect()), { error: 'quota' })
  assert.deepEqual(await relay(code, 'openai', delivery({ ...sample, text: 'Acer' }), connect()), { error: 'provider' })
  assert.deepEqual(await relay(code, 'openai', delivery({ ...sample, text: 'Quercus' }), connect()), denied)
  const abort = new AbortController()
  const result = relay(code, 'openai', delivery({ ...sample, text: 'Rosa' }, abort.signal), connect())
  await started
  abort.abort()
  assert.deepEqual(await result, denied)
  await cancelled
  assert.deepEqual(await relay(code, 'openai', delivery(sample, abort.signal), connect()), denied)
})

test('the built-in relay endpoint is loopback-only and malformed handshakes close cleanly', async t => {
  const server = serve(code, { openai: async () => assert.fail('Unexpected synthesis') }, 0)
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
  assert.equal(await relay(code, 'openai', null), 'paired')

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

test('a connection-only check configures the voice and never sends text or creates a response', async () => {
  const frames: string[] = []
  const socket = Object.assign(new EventEmitter(), { close() {}, send: (value: string) => frames.push(value) })
  const result = synthesize('fixture', { rate: 0.9, voice: 'marin' }, new AbortController().signal,
    () => socket as unknown as WebSocket)
  const send = (type: string) => socket.emit('message', JSON.stringify({ type }))
  send('session.updated')
  send('session.created')
  send('session.created')
  send('session.updated')
  send('session.updated')
  assert.deepEqual(await result, { ready: true })
  assert.equal(frames.length, 1)
  assert.equal(JSON.parse(frames[0]!).type, 'session.update')
  assert.doesNotMatch(frames[0]!, /fixture|response.create|input_text|Eschscholzia/)
})

test('the helper sends its bearer header only to the fixed provider and hides startup errors', async t => {
  let sent: RequestOptions | undefined
  // Stop the real ws client at the HTTP boundary before it can open a connection.
  t.mock.method(https, 'request', (options: RequestOptions) => {
    sent = options
    throw Error('Simulated connection failure with private details')
  })
  const result = await synthesize('fixture', sample, new AbortController().signal)
  assert.deepEqual(result, { error: 'network' })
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
  p.send('response.done', { response: { status: 'completed', usage: { total_tokens: 164, private: 'secret' } } })
  const result = await p.answer
  assert.ok('pcm' in result)
  assert.ok(Number.isFinite(result.firstAudioMs) && result.firstAudioMs! >= 0)
  assert.deepEqual(result, { pcm: 'AQIDBA==', firstAudioMs: result.firstAudioMs, tokens: 164 })
})

test('provider diagnostics distinguish rejected credentials, access, connection and request failures without raw messages', async () => {
  for (const [code, expected] of [['invalid_api_key', 'auth'], ['model_not_found', 'access'],
    ['insufficient_quota', 'quota'], ['rate_limit_exceeded', 'busy'], ['invalid_value', 'rejected']]) {
    const p = provider()
    p.send('error', { error: { type: 'invalid_request_error', code, param: 'response.input', message: 'private text' } })
    const result = await p.answer
    assert.ok('error' in result)
    assert.equal(result.error, expected)
    assert.doesNotMatch(JSON.stringify(result), /private text/)
  }
  const p = provider()
  p.send('response.done', { response: { status: 'failed', status_details: { error: { code: 'insufficient_quota' } } } })
  assert.deepEqual(await p.answer, { error: 'quota', stage: 'generate' })
})

test('provider timeout and missing fields never disclose arbitrary data or start a second turn', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const stalled = provider()
  t.mock.timers.tick(20000)
  assert.deepEqual(await stalled.answer, { error: 'providerTimeout', stage: 'generate' })
  assert.equal(stalled.requests.length, 2)
  const invalid = provider()
  invalid.send('error', { error: { type: 'invalid_request_error', param: 'private text' } })
  assert.deepEqual(await invalid.answer, { error: 'rejected', field: undefined, stage: 'generate' })
  const missing = provider()
  missing.send('error')
  assert.deepEqual(await missing.answer, { error: 'provider', stage: 'generate' })
  const failed = provider()
  failed.send('response.done', { response: { status: 'failed' } })
  assert.deepEqual(await failed.answer, { error: 'provider', stage: 'generate' })
  const noUsage = provider()
  noUsage.send('response.output_audio.delta', { delta: pcm })
  noUsage.send('response.done', { response: { status: 'completed' } })
  const answer = await noUsage.answer
  assert.ok('pcm' in answer && answer.tokens === undefined)
})

test('cancellation, incomplete audio, bounded responses and provider failures never report success', async () => {
  const cancelled = await synthesize('fixture', sample, AbortSignal.abort(), () => assert.fail('Unexpected connection'))
  assert.deepEqual(cancelled, { error: 'provider' })
  for (const [statusCode, expected] of [[401, 'auth'], [403, 'access'], [429, 'busy'], [503, 'service']] as const) {
    const p = provider()
    let destroyed = false
    p.socket.emit('unexpected-response', {}, { statusCode, destroy() { destroyed = true } })
    p.send('session.created')
    assert.ok(destroyed)
    assert.equal(p.requests.length, 2)
    assert.deepEqual(await p.answer, { error: expected, stage: 'generate', httpStatus: statusCode })
  }
  const cases: [string, (p: ReturnType<typeof provider>) => void][] = [
    ['network', p => p.stop.abort()],
    ['network', p => p.socket.emit('error', Error('secret'))],
    ['protocol', p => p.socket.emit('message', 'bad JSON')],
    ['audio', p => p.send('response.output_audio.delta', { delta: 'AQI=trailing' })],
    ['audio', p => p.send('response.output_audio.delta', { delta: [] })],
    ['audio', p => p.send('response.done', { response: { status: 'incomplete' } })],
    ['audio', p => p.send('response.output_audio.delta', { delta: Buffer.alloc(maxBytes + 1).toString('base64') })]
  ]
  for (const [error, trigger] of cases) {
    const p = provider()
    trigger(p)
    assert.deepEqual(await p.answer, { error, stage: 'generate' })
  }
})

test('PCM softens abrupt starts and finishes the fade before the silent tail', () => {
  const samples = Buffer.alloc(2 * 1600)
  for (let i = 0; i < 1200; i++) samples.writeInt16LE(i === 0 ? -32768 : 16384, i * 2)
  const decoded = decodeSpeech(samples.toString('base64'))
  assert.equal(decoded.length, 1600)
  assert.equal(Math.abs(decoded[0]!), 0)
  assert.ok(decoded[20]! > 0 && decoded[20]! < 0.1)
  assert.ok(Math.abs(decoded[120]! - 0.4) < 0.0001)
  assert.ok(Math.abs(decoded[599]! - 0.4) < 0.0001)
  assert.ok(Math.abs(decoded[899]! - 0.2) < 0.0001)
  assert.ok(decoded[1198]! < 0.00001)
  assert.equal(decoded[1199], 0)
  assert.ok(decoded.slice(1200).every(n => n === 0))
  for (const invalid of ['', 'AA==', 'AQI=', 'AQIDBA==', 'AAAAAA==', 'A'.repeat(maxBytes * 2)]) {
    assert.throws(() => decodeSpeech(invalid))
  }
})

test('cloud playback closes the channel, stops audio and rejects stale or failed replies', async t => {
  const calls: string[] = []
  const source = { connect() {}, disconnect() {}, start() { calls.push('play') }, stop() {}, onended: null as (() => void) | null }
  class Context {
    async resume() {}
    async close() { calls.push('close') }
    createBuffer(_channels: number, length: number) {
      assert.equal(length, 3 + 960, '40 ms for the output device to drain before context closure')
      return { copyToChannel() {} }
    }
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
    postMessage(message) { assert.deepEqual(message, { ...sample, reuseAudio: false, selectionId: 'choice' }) }
  }
  const port = cloudPort('openai', () => channel, () => ({ voice: 'marin', reuseAudio: false, selectionId: 'choice' }))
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
  for (const [reply, expected] of [[{ pcm: 'A' }, 'audio'], [{ error: 'quota' }, 'quota'], [null, 'setup']] as const) {
    begin()
    await Promise.resolve()
    if (reply) receive(reply)
    else disconnected()
    assert.equal(calls.at(-1), expected)
  }
  const voice = 'en-US-Chirp3-HD-Kore'
  const sent: unknown[] = []
  let selectionId = 'choice'
  const google = cloudPort('google', () => ({ ...channel, postMessage: request => sent.push(request) }),
    () => ({ voice, reuseAudio: false, selectionId }))
  google.start(sample.text, sample.rate, {
    started() {}, ended() {}, failed(error) { calls.push(error) }
  }, 'tɛst')
  selectionId = 'changed-while-resuming'
  await Promise.resolve()
  assert.deepEqual(sent, [{ ...sample, voice, ipa: 'tɛst', reuseAudio: false, selectionId: 'choice' }])
  receive({ error: 'auth' })
  assert.equal(calls.at(-1), 'auth')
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
