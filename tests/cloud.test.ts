import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { serve } from '../tools/speech/server.ts'
import { relay } from '../src/extension/relay.ts'
import { cloudVoiceLabel, providers, validCheck, type Operation } from '../src/audio/cloud.ts'
import { compile } from '../scripts/catalog.ts'
import { resolve, practiceWords } from '../src/core/resolve.ts'
import { draft, primary, secondary } from '../fixtures/catalog.ts'
import { googleSpeech, azureSpeech } from '../tools/speech/rest.ts'

const signal = new AbortController().signal
const google = { project: 'test-project', token: 'fixture' }
const azure = { region: 'westus2', key: 'azure-fixture' }
const sample = { text: 'Eschscholzia californica', rate: 0.72, voice: 'en-US-Chirp3-HD-Kore' }

test('each voice has a distinct short name in its provider menu', () => {
  assert.deepEqual(providers.google.voices.map(cloudVoiceLabel), ['Kore', 'Charon', 'Puck', 'Aoede'])
  assert.deepEqual(providers.azure.voices.map(cloudVoiceLabel), ['Jenny', 'Guy', 'Aria', 'Davis'])
  assert.equal(cloudVoiceLabel('marin'), 'Marin')
})

test('connection tests check the requested voice with no text, synthesis or fallback', async () => {
  const calls: Request[] = []
  const send = async (url: string, init: RequestInit) => {
    calls.push(new Request(url, init))
    return url.includes('googleapis') ? Response.json({ voices: [{ name: sample.voice }] }) :
      Response.json([{ ShortName: 'en-US-JennyNeural' }])
  }
  const g = googleSpeech(google, send)
  const a = azureSpeech(azure, send)
  assert.equal(validCheck(null, 'azure'), false)
  assert.equal(validCheck({ ...sample, action: 'check' }, 'google'), false)
  assert.deepEqual(await g({ action: 'check', voice: sample.voice }, signal), { ready: true })
  assert.deepEqual(await a({ action: 'check', voice: 'en-US-JennyNeural' }, signal), { ready: true })
  assert.deepEqual(await a({ action: 'check', voice: 'en-US-DavisNeural' }, signal), { error: 'voice' })
  assert.deepEqual(await g({ action: 'check', voice: 'en-US-JennyNeural' }, signal), { error: 'rejected' })
  assert.equal(calls.length, 3)
  assert.equal(calls[0]!.url, 'https://texttospeech.googleapis.com/v1/voices?languageCode=en-US')
  assert.equal(calls[1]!.url, 'https://westus2.tts.speech.microsoft.com/cognitiveservices/voices/list')
  assert.ok(calls.every(call => call.method === 'GET' && call.body === null && call.redirect === 'error'))
  assert.equal(calls[0]!.headers.get('Ocp-Apim-Subscription-Key'), null)
  assert.equal(calls[1]!.headers.get('Authorization'), null)
})
const pcm = Buffer.from([0, 0, 0, 48, 0, 24, 0, 12])

test('a helper pairs only for configured providers and keeps voice checks separate from speech', async t => {
  const sent: Operation[] = []
  const code = 'fixture-pairing-code-123'
  const server = serve(code, {
    google: async input => {
      sent.push(input)
      return 'action' in input ? { ready: true } : { pcm: pcm.toString('base64') }
    },
    azure: async input => {
      assert.ok('action' in input)
      return { error: 'auth', stage: 'sensitive details' }
    }
  }, 0)
  t.after(() => { for (const peer of server.clients) peer.terminate(); server.close() })
  await once(server, 'listening')
  const address = server.address()
  assert.ok(address && typeof address === 'object')
  const connect = () => new WebSocket('ws://127.0.0.1:' + address.port + '/speech',
    { origin: 'moz-extension://test-id' }) as unknown as globalThis.WebSocket
  const deliver = (request: Operation) => ({ request, signal, authorized: async () => true })
  assert.equal(await relay(code, 'google', null, connect), 'paired')
  assert.deepEqual(await relay(code, 'unknown' as never, null, connect), { error: 'setup' })
  assert.deepEqual(await relay(code, 'openai', null, connect), { error: 'setup' })
  assert.deepEqual(await relay(code, 'azure', deliver(sample), connect), { error: 'setup' })
  assert.deepEqual(sent, [])
  const check = { action: 'check' as const, voice: sample.voice }
  assert.deepEqual(await relay(code, 'azure', deliver({ ...check, voice: 'en-US-JennyNeural' }), connect), { error: 'auth' })
  assert.deepEqual(await relay(code, 'google', deliver(check), connect), { ready: true })
  assert.deepEqual(sent, [check])
  assert.deepEqual(await relay(code, 'google', deliver(sample), connect), { pcm: pcm.toString('base64') })
  assert.deepEqual(sent, [check, sample])
})

test('cloud errors are bounded, cancellable and never include provider details', async () => {
  const input = { ...sample, voice: 'en-US-GuyNeural' }
  for (const [status, error] of [[400, 'rejected'], [401, 'auth'], [403, 'access'], [404, 'access'],
    [429, 'busy'], [503, 'service'], [418, 'provider']] as const) {
    const send = async () => new Response('private token', { status })
    assert.deepEqual(await googleSpeech(google, send)(sample, signal), { error })
    assert.deepEqual(await azureSpeech(azure, send)({ action: 'check', voice: input.voice }, signal), { error })
  }
  const cancelled = AbortSignal.abort()
  assert.deepEqual(await azureSpeech(azure, async () => assert.fail())(input, cancelled), { error: 'network' })
  const service = googleSpeech(google, async () => { throw Error('private token') })
  assert.deepEqual(await service(sample, signal), { error: 'network' })
  assert.deepEqual(await service(sample, AbortSignal.abort(new DOMException('', 'TimeoutError'))), { error: 'providerTimeout' })
  for (const data of [null, Buffer.alloc(1), Buffer.alloc(960002, 1), Buffer.alloc(8), wave]) {
    const send = async () => new Response(data, { headers: { 'content-type': 'application/octet-stream' } })
    assert.deepEqual(await azureSpeech(azure, send)(input, signal), { error: 'audio' })
  }
  const invalid = async () => Response.json({ secret: 'private' })
  assert.deepEqual(await azureSpeech(azure, invalid)(input, signal), { error: 'audio' })
  assert.deepEqual(await googleSpeech(google, invalid)(sample, signal), { error: 'audio' })
  assert.deepEqual(await googleSpeech(google, invalid)({ action: 'check', voice: sample.voice }, signal), { error: 'protocol' })
  assert.throws(() => googleSpeech({ ...google, project: 'test\nsecret' }))
})

test('Azure Speech uses a fixed regional host, escapes SSML and requests raw PCM at the selected speed', async () => {
  const calls: Request[] = []
  const service = azureSpeech(azure, async (url, init) => {
    calls.push(new Request(url, init))
    return new Response(pcm, { headers: { 'content-type': 'audio/pcm' } })
  })
  const input = { text: 'A & B', rate: 1.17, voice: 'en-US-GuyNeural' }
  assert.deepEqual(await service(input, signal), { pcm: pcm.toString('base64') })
  assert.equal(calls.length, 1)
  const req = calls[0]!
  assert.equal(req.url, 'https://westus2.tts.speech.microsoft.com/cognitiveservices/v1')
  assert.equal(req.method, 'POST')
  assert.equal(req.redirect, 'error')
  assert.equal(req.headers.get('Ocp-Apim-Subscription-Key'), 'azure-fixture')
  assert.equal(req.headers.get('X-Microsoft-OutputFormat'), 'raw-24khz-16bit-mono-pcm')
  assert.equal(req.headers.get('Content-Type'), 'application/ssml+xml')
  assert.equal(await req.text(), '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US">' +
    '<voice name="en-US-GuyNeural"><prosody rate="1.17">A &amp; B</prosody></voice></speak>')
  assert.deepEqual(await service({ ...input, text: '<audio src="bad" />' }, signal), { error: 'rejected' })
  assert.throws(() => azureSpeech({ ...azure, region: 'evil.example/path' }))
})
// 24 kHz, mono PCM16 with four samples.
const wave = Buffer.concat([Buffer.from(
  '524946462c00000057415645666d74201000000001000100c05d000080bb0000020010006461746108000000', 'hex'), pcm])

test('Google rejects corrupt WAVs and skips padded metadata before the samples', async () => {
  const synthesize = (buffer: Buffer) =>
    googleSpeech(google, async () => Response.json({ audioContent: buffer.toString('base64') }))(sample, signal)
  for (const offset of [0, 4, 8, 16, 20, 22, 24, 28, 32, 34, 40]) {
    const corrupt = Buffer.from(wave)
    corrupt[offset] = corrupt[offset]! + 1
    assert.deepEqual(await synthesize(corrupt), { error: 'audio' }, 'corrupt field at byte ' + offset)
  }
  const extra = Buffer.concat([wave.subarray(0, 36), Buffer.from('JUNK\x01\0\0\0x\0'), wave.subarray(36)])
  extra.writeUInt32LE(extra.length - 8, 4)
  assert.deepEqual(await synthesize(extra), { pcm: pcm.toString('base64') })
})

test('a failed cleanup cannot replace the original error or leak provider details', async () => {
  for (const status of [200, 403]) {
    const send = async () => new Response(new ReadableStream({
      start(controller) { controller.enqueue(new Uint8Array(1_400_000)) },
      cancel() { throw Error('secret') }
    }), { status })
    assert.deepEqual(await googleSpeech(google, send)(sample, signal), { error: status === 200 ? 'audio' : 'access' })
  }
})

test('Azure cancels an unexpected response stream without reading it as audio', async () => {
  let cancelled = false
  const send = async () => new Response(new ReadableStream({
    cancel() { cancelled = true }
  }), { headers: { 'Content-Type': 'text/html' } })
  const reply = await azureSpeech(azure, send)({ ...sample, voice: 'en-US-JennyNeural' }, signal)
  assert.deepEqual(reply, { error: 'audio' })
  assert.equal(cancelled, true)
})

test('only reviewed IPA guides reach provider requests and markup cannot be injected', async () => {
  const reviewed = { ...secondary, primary: true, ipa: 'ˈtɛst', words: [{ ...secondary.words[0], ipa: 'wɜːd' }] }
  const entry = { ...draft, variants: [{ ...draft.variants[0], ipa: 'dræft' }, reviewed] }
  const { catalog } = compile([entry])
  assert.doesNotMatch(JSON.stringify(catalog), /dræft/)
  const plan = resolve(catalog, { name: draft.name, rank: 'species', taxonId: draft.taxonId }, false)
  assert.equal(plan.ipa, 'ˈtɛst')
  assert.equal(plan.text, 'test full name')
  assert.equal(practiceWords(plan)[1]!.ipa, 'wɜːd')
  const calls: Request[] = []
  const send = async (url: string, init: RequestInit) => {
    calls.push(new Request(url, init))
    return url.includes('googleapis') ? Response.json({ audioContent: wave.toString('base64') }) :
      new Response(pcm, { headers: { 'content-type': 'application/octet-stream' } })
  }
  const g = googleSpeech(google, send)
  const a = azureSpeech(azure, send)
  await g({ ...sample, ipa: plan.ipa }, signal)
  await a({ ...sample, ipa: plan.ipa, voice: 'en-US-AriaNeural' }, signal)
  assert.deepEqual((await calls[0]!.json()).input.customPronunciations.pronunciations,
    [{ phrase: draft.name, phoneticEncoding: 'PHONETIC_ENCODING_IPA', pronunciation: 'ˈtɛst' }])
  assert.match(await calls[1]!.text(), /<phoneme alphabet="ipa" ph="ˈtɛst">Eschscholzia californica<\/phoneme>/)
  for (const ipa of ['   ', 'x" onerror="x', 'x<break/>', 'a'.repeat(301)]) {
    assert.throws(() => compile([{ ...draft, variants: [{ ...primary, ipa }] }]))
    assert.deepEqual(await a({ ...sample, voice: 'en-US-GuyNeural', ipa }, signal), { error: 'rejected' })
  }
  assert.equal(calls.length, 2)
})

test('Google Cloud sends only the selected name and settings and returns headerless PCM', async () => {
  const calls: Request[] = []
  const service = googleSpeech(google, async (url, init) => {
    calls.push(new Request(url, init))
    return Response.json({ audioContent: wave.toString('base64') })
  })
  assert.deepEqual(await service(sample, signal), { pcm: pcm.toString('base64') })
  assert.equal(calls.length, 1)
  const req = calls[0]!
  assert.equal(req.url, 'https://texttospeech.googleapis.com/v1/text:synthesize')
  assert.equal(req.method, 'POST')
  assert.equal(req.redirect, 'error')
  assert.equal(req.headers.get('Authorization'), 'Bearer fixture')
  assert.equal(req.headers.get('x-goog-user-project'), 'test-project')
  assert.deepEqual(await req.json(), {
    input: { text: 'Eschscholzia californica' },
    voice: { languageCode: 'en-US', name: 'en-US-Chirp3-HD-Kore' },
    audioConfig: { audioEncoding: 'LINEAR16', speakingRate: 0.72, sampleRateHertz: 24000 }
  })
})
