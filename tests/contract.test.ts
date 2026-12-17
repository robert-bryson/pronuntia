import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EventEmitter } from 'node:events'
import type WebSocket from 'ws'
import { googleSpeech, azureSpeech } from '../tools/speech/rest.ts'
import { synthesize } from '../tools/speech/realtime.ts'
import fixture from '../fixtures/provider-contract.json' with { type: 'json' }

test('the terminal adapters honor the same provider contract as the Swift companion', async () => {
  const signal = new AbortController().signal
  const google = googleSpeech({ project: 'fixture-project', token: 'fixture' }, async (url, options) => {
    assert.equal(url, fixture.google.endpoint)
    const body = JSON.parse(String(options.body))
    assert.equal(body.input.text, fixture.google.request.text)
    assert.equal(body.audioConfig.speakingRate, fixture.google.request.rate)
    return Response.json(fixture.google.response)
  })
  const azure = azureSpeech({ region: 'westus2', key: 'fixture' }, async (url, options) => {
    assert.equal(url, fixture.azure.endpoint)
    assert.ok(String(options.body).includes(fixture.azure.request.text))
    return new Response(Buffer.from(fixture.azure.response, 'base64'), { headers: { 'Content-Type': 'audio/pcm' } })
  })
  assert.deepEqual(await google(fixture.google.request, signal), { pcm: fixture.pcm })
  assert.deepEqual(await azure(fixture.azure.request, signal), { pcm: fixture.pcm })
  for (const { status, expected } of fixture.errors) {
    const mock = async () => new Response(null, { status })
    assert.deepEqual(await azureSpeech({ region: 'westus2', key: 'fixture' }, mock)(fixture.azure.request, signal),
      { error: expected })
  }
  const sent: string[] = []
  const socket = Object.assign(new EventEmitter(), { send(frame: string) { sent.push(frame) }, close() {} })
  const reply = synthesize('fixture', fixture.openai.request, signal, url => {
    assert.equal(url, fixture.openai.endpoint)
    return socket as unknown as WebSocket
  })
  for (const frame of fixture.openai.response) socket.emit('message', JSON.stringify(frame))
  assert.equal(sent.length, 2)
  assert.ok(sent[1]!.includes(fixture.openai.request.text))
  assert.equal((await reply as { pcm: string }).pcm, fixture.pcm)
})

test('the two OpenAI implementations classify absent and unfamiliar error codes consistently', async () => {
  for (const { detail, expected } of fixture.openai.failures) {
    const socket = Object.assign(new EventEmitter(), { send() { assert.fail() }, close() {} })
    const reply = synthesize('fixture', fixture.openai.request, new AbortController().signal,
      () => socket as unknown as WebSocket)
    socket.emit('message', JSON.stringify({ type: 'error', error: detail }))
    assert.deepEqual(await reply, { error: expected, stage: 'connect' })
  }
})
