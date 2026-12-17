import assert from 'node:assert/strict'
import { test } from 'node:test'
import { maxBytes } from '../src/audio/cloud.ts'
import { cloudError } from '../src/audio/errors.ts'
import { nativeRequest, chunkBytes, type NativePort } from '../src/extension/native.ts'

const revision = crypto.randomUUID()
const request = { text: 'Eschscholzia californica', rate: 0.9, voice: 'en-US-JennyNeural' }

function mock() {
  const sent: Record<string, unknown>[] = []
  let receive!: (value: unknown) => void
  let drop!: () => void
  let closed = 0
  const port: NativePort = {
    onMessage: { addListener(listener) { receive = listener } },
    onDisconnect: { addListener(listener) { drop = listener } },
    postMessage(message) { sent.push(message as Record<string, unknown>) },
    disconnect() { closed++ }
  }
  const stop = new AbortController()
  function start(authorized = async () => true) {
    return nativeRequest(() => port, 'azure', { revision, request, signal: stop.signal, authorized })
  }
  function reply(fields: Record<string, unknown>) { receive({ ...sent[0], ...fields }) }
  function ready() { reply({ revision }) }
  return { port, start, sent, reply, ready, stop, send: (v: unknown) => receive(v), drop: () => drop(), get closed() { return closed } }
}
const tick = () => new Promise(resolve => setImmediate(resolve))

test('recovery messages identify the required action and hide arbitrary provider details', () => {
  for (const [code, text] of [
    ['consent', /permissions/], ['locked', /Unlock/], ['replaced', /Use Mac companion/],
    ['missing', /Add this provider/], ['launcher', /verify Firefox/], ['version', /matching versions/],
    ['nativeAuth', /replace the credential/], ['companion', /Connect to Firefox/]
  ] as const) {
    assert.match(cloudError('azure', code), text)
  }
  assert.doesNotMatch(cloudError('azure', 'private details'), /private details/)
})

test('two concurrent operations cannot accept each other’s replies', async () => {
  const a = mock()
  const b = mock()
  const first = a.start()
  const second = b.start()
  assert.notEqual(a.sent[0]!.id, b.sent[0]!.id)
  a.reply({ ...b.sent[0], revision })
  b.ready()
  await tick()
  b.reply({ kind: 'chunk', index: 0, data: 'AQIDBAUG' })
  b.reply({ kind: 'end', bytes: 6 })
  assert.deepEqual(await first, { error: 'protocol' })
  assert.deepEqual(await second, { pcm: 'AQIDBAUG' })
  assert.equal(a.sent.length, 1)
})

test('the full 20-second clip crosses a port in bounded, ordered chunks after authorization', async () => {
  const f = mock()
  const answer = f.start()
  assert.deepEqual(f.sent, [{ v: 1, id: f.sent[0]!.id, kind: 'status', provider: 'azure' }])
  f.ready()
  await tick()
  assert.deepEqual(f.sent[1], { ...f.sent[0], kind: 'request', request, revision })
  const audio = Buffer.alloc(maxBytes, 23)
  for (let offset = 0; offset < maxBytes; offset += chunkBytes) {
    const data = audio.subarray(offset, offset + chunkBytes).toString('base64')
    assert.ok(data.length < 1_000_000)
    f.reply({ kind: 'chunk', index: offset / chunkBytes, data })
  }
  f.reply({ kind: 'end', bytes: maxBytes, firstAudioMs: 64 })
  assert.deepEqual(await answer, { pcm: audio.toString('base64'), firstAudioMs: 64 })
  assert.equal(f.closed, 1)
})

test('a changed account, revoked permission or early disconnect prevents text delivery', async () => {
  for (const scenario of ['rotate', 'revoke', 'drop', 'abort', 'version', 'wrong-tab']) {
    const f = mock()
    const answer = f.start(async () => scenario !== 'revoke')
    if (scenario === 'drop') f.drop()
    else if (scenario === 'abort') f.stop.abort()
    else if (scenario === 'version') f.reply({ v: 2, revision })
    else if (scenario === 'wrong-tab') f.reply({ id: crypto.randomUUID(), revision })
    else f.reply({ revision: scenario === 'rotate' ? crypto.randomUUID() : revision })
    assert.ok('error' in await answer)
    assert.equal(f.sent.length, 1)
    assert.equal(f.closed, 1)
  }
})

test('discard a truncated, duplicated, out-of-order or malformed clip', async () => {
  const chunk = { kind: 'chunk', index: 0, data: 'AQIDBAUG' }
  for (const event of [chunk, { ...chunk, index: 3 }, { ...chunk, index: 1, data: '!!' },
    { kind: 'end', bytes: 2 }, { kind: 'ready' }, { kind: 'unknown' }, { kind: 'end', bytes: maxBytes + 2 }]) {
    const f = mock()
    const answer = f.start()
    f.ready()
    await tick()
    f.reply(chunk)
    f.reply(event)
    assert.ok('error' in await answer)
  }
})

test('status is local, times out, hides provider details and rejects unrelated messages', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  assert.deepEqual(await nativeRequest(() => { throw Error('unavailable') }, 'azure', null), { error: 'companion' })
  for (const [event, expected] of [
    [{ revision }, { revision }],
    [{ revision: 88 }, { error: 'protocol' }],
    [{ kind: 'ready' }, { error: 'protocol' }],
    [{ provider: 'openai' }, { error: 'protocol' }],
    [{ kind: 'error', error: 'locked' }, { error: 'locked' }],
    [{ kind: 'error', error: 'auth' }, { error: 'nativeAuth' }],
    [{ kind: 'error', error: 'private details' }, { error: 'provider' }],
    ['malformed', { error: 'protocol' }], ['timeout', { error: 'providerTimeout' }]
  ] as const) {
    const f = mock()
    const answer = nativeRequest(() => f.port, 'azure', null)
    if (event === 'timeout') t.mock.timers.tick(4500)
    else if (event === 'malformed') f.send(null)
    else f.reply(event)
    assert.deepEqual(await answer, expected)
    f.ready()
    f.drop()
    assert.equal(f.sent.length, 1)
    assert.equal(f.closed, 1)
  }
})

test('no request follows a late authorization, disconnect or cache hit', async () => {
  const cancelled = mock()
  cancelled.stop.abort()
  assert.deepEqual(await cancelled.start(), { error: 'consent' })
  assert.deepEqual(cancelled.sent, [])
  for (const change of ['ignored', 'dropped', 'aborted', 'cached']) {
    const f = mock()
    const answer = nativeRequest(() => f.port, 'azure', {
      signal: f.stop.signal, revision, request, authorized: async () => true,
      cached: () => ({ cached: true, pcm: 'AQIDBAUG' })
    })
    f.ready()
    if (change === 'ignored') f.ready()
    if (change === 'dropped') f.drop()
    if (change === 'aborted') f.stop.abort()
    await tick()
    assert.deepEqual(await answer, change === 'cached' ? { cached: true, pcm: 'AQIDBAUG' } :
      { error: change === 'ignored' ? 'protocol' : change === 'dropped' ? 'interrupted' : 'consent' })
    assert.equal(f.sent.length, 1)
    assert.equal(f.closed, 1)
  }
})

test('a voice check accepts only confirmation and sends no speech', async () => {
  for (const kind of ['ready', 'chunk']) {
    const f = mock()
    const check = { action: 'check', voice: request.voice } as const
    const answer = nativeRequest(() => f.port, 'azure', {
      signal: f.stop.signal, revision, request: check, authorized: async () => true
    })
    f.ready()
    await tick()
    assert.deepEqual(f.sent[1]?.request, check)
    f.reply({ kind })
    assert.deepEqual(await answer, kind === 'ready' ? { ready: true } : { error: 'protocol' })
  }
})

test('reject empty, malformed, noncanonical, odd, oversized and silent chunks', async () => {
  const chunk = Buffer.alloc(chunkBytes, 5).toString('base64')
  for (const data of [null, '', '!', 'AQ==', 'AP9=', 'AAAA   ', chunk + 'AAAA', 'AAAAAAAA', chunk]) {
    const f = mock()
    const answer = f.start()
    f.ready()
    await tick()
    for (let index = 0; index < (data === chunk ? 5 : 1); index++) f.reply({ kind: 'chunk', index, data })
    f.reply({ kind: 'end', bytes: 6 })
    assert.deepEqual(await answer, { error: data === 'AAAAAAAA' ? 'audio' : 'protocol' })
  }
})

test('a clip needs a final count but no timing, even if the port goes away during cleanup', async () => {
  const f = mock()
  f.port.disconnect = () => { throw Error('disconnected') }
  const answer = f.start()
  f.ready()
  await tick()
  f.reply({ kind: 'chunk', index: 0, data: 'AQIDBAUG' })
  f.reply({ kind: 'end', bytes: 6 })
  assert.deepEqual(await answer, { pcm: 'AQIDBAUG' })
})
