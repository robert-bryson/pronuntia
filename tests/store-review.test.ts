import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { test } from 'node:test'
import { WebSocket } from 'ws'
import { providers, sampleRate, type Operation, type Provider } from '../src/audio/cloud.ts'
import { relay } from '../src/extension/relay.ts'
import { reviewServer } from '../tools/store/review-voices.ts'

test('reviewers can pair, check and hear distinct test tones without provider credentials', async t => {
  const code = randomBytes(18).toString('base64url')
  const server = reviewServer(code, 0)
  t.after(() => { for (const client of server.clients) client.terminate(); server.close() })
  await once(server, 'listening')
  const address = server.address()
  assert.ok(address && typeof address === 'object' && address.address === '127.0.0.1')
  const audio = new Set<string>()
  for (const origin of ['moz-extension://review', 'chrome-extension://review']) {
    const connect = () => new WebSocket('ws://127.0.0.1:' + address.port + '/speech', { origin }) as unknown as globalThis.WebSocket
    const deliver = (request: Operation) => ({ request, signal: new AbortController().signal, authorized: async () => true })
    assert.deepEqual(await relay('wrong', 'openai', null, connect), { error: 'setup' })
    for (const id of Object.keys(providers) as Provider[]) {
      const voice = providers[id].voices[0]
      assert.equal(await relay(code, id, null, connect), 'paired')
      assert.deepEqual(await relay(code, id, deliver({ action: 'check', voice }), connect), { ready: true })
      const result = await relay(code, id, deliver({ text: 'Salvia apiana', rate: 0.9, voice }), connect)
      assert.ok(result !== 'paired' && 'pcm' in result)
      const bytes = Buffer.from(result.pcm, 'base64')
      assert.equal(bytes.length, sampleRate)
      assert.equal(bytes.readInt16LE(), 0)
      assert.ok(bytes.some(byte => byte !== 0))
      assert.equal(bytes.readInt16LE(bytes.length - 2), 0)
      audio.add(result.pcm)
    }
  }
  assert.equal(audio.size, 3)
})
