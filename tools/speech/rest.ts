import { maxBytes, sampleRate, validCheck, validRequest, type Provider, type Request, type Service } from '../../src/audio/cloud.ts'
import { decodeSpeech } from '../../src/audio/pcm.ts'
import type { ProviderError } from '../../src/audio/errors.ts'

type Fetch = (url: string, init: RequestInit) => Promise<Response>
type Adapter = {
  id: Exclude<Provider, 'openai'>
  auth: Record<string, string>
  voicesURL: string
  speechURL: string
  body(input: Request): { headers: Record<string, string>; body: string }
  audio(bytes: Buffer): Buffer
}

function httpError(status: number): ProviderError {
  if (status === 401) return 'auth'
  if (status === 403 || status === 404) return 'access'
  if (status === 429) return 'busy'
  if (status === 400) return 'rejected'
  return status >= 500 ? 'service' : 'provider'
}

// Bound the decoded body even on compressed and chunked responses.
async function readBody(response: Response, limit: number) {
  const reader = response.body?.getReader()
  if (!reader) throw Error('Missing body')
  const chunks: Uint8Array[] = []
  let bytes = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return Buffer.concat(chunks, bytes)
    bytes += value.byteLength
    if (bytes > limit) {
      void reader.cancel().catch(() => {})
      throw Error('Oversized body')
    }
    chunks.push(value)
  }
}

function restService(api: Adapter, send: Fetch): Service {
  return async (input, cancellation) => {
    const check = validCheck(input, api.id)
    if (!check && !validRequest(input, api.id)) return { error: 'rejected' }
    const signal = AbortSignal.any([cancellation, AbortSignal.timeout(20000)])
    const request = check ? undefined : api.body(input)
    let failure: ProviderError = 'network'
    try {
      signal.throwIfAborted()
      const response = await send(check ? api.voicesURL : api.speechURL, {
        method: check ? 'GET' : 'POST', body: request?.body, headers: { ...api.auth, ...request?.headers },
        signal, redirect: 'error'
      })
      const type = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()
      const rawAudio = type === 'audio/pcm' || type === 'application/octet-stream'
      if (!response.ok || (!check && api.id === 'azure' && !rawAudio)) {
        void response.body?.cancel().catch(() => {})
        return { error: response.ok ? 'audio' : httpError(response.status) }
      }
      if (check) {
        failure = 'protocol'
        const data = JSON.parse((await readBody(response, 4 * 1024 * 1024)).toString())
        const voices: unknown = api.id === 'google' ? data.voices : data
        if (!Array.isArray(voices)) return { error: 'protocol' }
        const field = api.id === 'google' ? 'name' : 'ShortName'
        return voices.some(v => v?.[field] === input.voice) ? { ready: true } : { error: 'voice' }
      }
      failure = 'audio'
      const bytes = await readBody(response, api.id === 'azure' ? maxBytes : 4 * maxBytes / 3 + 16384)
      const pcm = api.audio(bytes).toString('base64')
      decodeSpeech(pcm)
      return { pcm }
    } catch {
      if (signal.aborted) return { error: signal.reason?.name === 'TimeoutError' ? 'providerTimeout' : 'network' }
      return { error: failure }
    }
  }
}

export function azureSpeech({ region, key }: { region: string; key: string }, send: Fetch = fetch): Service {
  if (!/^[a-z][a-z0-9]{1,39}$/.test(region)) throw Error('Use the Azure region ID, such as westus2.')
  const base = 'https://' + region + '.tts.speech.microsoft.com/cognitiveservices'
  return restService({
    id: 'azure', auth: { 'Ocp-Apim-Subscription-Key': key, 'User-Agent': 'Pronuntia' },
    speechURL: base + '/v1', voicesURL: base + '/voices/list',
    body(input) {
      // validRequest rejects markup and accepts only known voice IDs and numeric rates.
      const text = input.text.replaceAll('&', '&amp;')
      const reading = input.ipa ? '<phoneme alphabet="ipa" ph="' + input.ipa + '">' + text + '</phoneme>' : text
      return {
        headers: { 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'raw-24khz-16bit-mono-pcm' },
        body: '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US">' +
          '<voice name="' + input.voice + '"><prosody rate="' + input.rate + '">' + reading + '</prosody></voice></speak>'
      }
    },
    audio(bytes) {
      // Azure was asked for headerless PCM. Playing a WAV header would produce noise.
      if (bytes.toString('latin1', 0, 4) === 'RIFF') throw Error('Unexpected WAV')
      return bytes
    }
  }, send)
}

// Google LINEAR16 includes a RIFF header. Skip optional chunks, never play them.
function googlePCM(body: Buffer) {
  const encoded = JSON.parse(body.toString()).audioContent
  if (typeof encoded !== 'string') throw Error('Missing audio')
  const wave = Buffer.from(encoded, 'base64')
  if (wave.toString('base64') !== encoded || wave.toString('latin1', 0, 4) !== 'RIFF' ||
      wave.readUInt32LE(4) !== wave.length - 8 || wave.toString('latin1', 8, 12) !== 'WAVE') throw Error('Invalid WAV')
  let format = false
  for (let pos = 12; pos + 8 <= wave.length;) {
    const id = wave.toString('latin1', pos, pos + 4)
    const size = wave.readUInt32LE(pos + 4)
    const start = pos + 8
    if (start + size > wave.length) break
    if (id === 'fmt ') {
      format = size >= 16 && wave.readUInt16LE(start) === 1 && wave.readUInt16LE(start + 2) === 1 &&
        wave.readUInt32LE(start + 4) === sampleRate && wave.readUInt32LE(start + 8) === sampleRate * 2 &&
        wave.readUInt16LE(start + 12) === 2 && wave.readUInt16LE(start + 14) === 16
    }
    if (id === 'data' && format) return wave.subarray(start, start + size)
    pos = start + size + size % 2
  }
  throw Error('Unsupported WAV')
}

export function googleSpeech({ project, token }: { project: string; token: string }, send: Fetch = fetch): Service {
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project)) throw Error('Use your Google Cloud project ID.')
  const base = 'https://texttospeech.googleapis.com/v1'
  return restService({
    id: 'google', auth: { Authorization: 'Bearer ' + token, 'x-goog-user-project': project },
    speechURL: base + '/text:synthesize', voicesURL: base + '/voices?languageCode=en-US',
    body: input => ({
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: { text: input.text, customPronunciations: input.ipa ? { pronunciations: [{
          phrase: input.text, phoneticEncoding: 'PHONETIC_ENCODING_IPA', pronunciation: input.ipa
        }] } : undefined },
        voice: { languageCode: 'en-US', name: input.voice },
        audioConfig: { audioEncoding: 'LINEAR16', speakingRate: input.rate, sampleRateHertz: sampleRate }
      })
    }),
    audio: googlePCM
  }, send)
}
