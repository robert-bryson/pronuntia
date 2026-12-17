import { validIPA, validSpeechText } from '../core/resolve.ts'
import type { ProviderError } from './errors.ts'
import { validRate } from './rate.ts'

// The manual connection uses the paired loopback helper. Native messaging uses no relay port.
export const relayPort = 39761
export const sampleRate = 24000
export const maxBytes = sampleRate * 2 * 20
export const providers = {
  openai: {
    name: 'OpenAI', field: 'openAIVoice',
    voices: ['marin', 'cedar', 'alloy', 'ash', 'ballad', 'coral', 'echo', 'sage', 'shimmer', 'verse']
  },
  google: {
    name: 'Google Cloud TTS', field: 'googleVoice',
    voices: ['en-US-Chirp3-HD-Kore', 'en-US-Chirp3-HD-Charon', 'en-US-Chirp3-HD-Puck', 'en-US-Chirp3-HD-Aoede']
  },
  azure: {
    name: 'Microsoft Azure Speech', field: 'azureVoice',
    voices: ['en-US-JennyNeural', 'en-US-GuyNeural', 'en-US-AriaNeural', 'en-US-DavisNeural']
  }
} as const
export type Provider = keyof typeof providers
export function isProvider(value: unknown): value is Provider {
  return typeof value === 'string' && Object.hasOwn(providers, value)
}
export function validVoice(provider: Provider, voice: unknown): voice is string {
  return typeof voice === 'string' && providers[provider].voices.some(id => id === voice)
}
export function cloudVoiceLabel(voice: string) {
  const name = voice.replace(/^en-US-(Chirp3-HD-)?/, '').replace(/Neural$/, '')
  return name.charAt(0).toUpperCase() + name.slice(1)
}
export type Request = { text: string; voice: string; rate: number; ipa?: string }
export type Check = { action: 'check'; voice: string }
export type Operation = Request | Check
export type Reply = { pcm: string; firstAudioMs?: number; tokens?: number; cached?: boolean } |
  { error: 'setup' | 'consent' | ProviderError; field?: string; stage?: string; httpStatus?: number }
export type Result = Reply | { ready: true }
export type Delivery = {
  request: Operation
  signal: AbortSignal
  authorized(): Promise<boolean>
  cached?: () => Reply | undefined
}
export type Service = (input: Operation, signal: AbortSignal) => Promise<Result>

export function validCheck(value: unknown, provider: Provider): value is Check {
  if (!value || typeof value !== 'object') return false
  const { action, voice } = value as Partial<Check>
  return action === 'check' && validVoice(provider, voice) && Object.keys(value).length === 2
}

export function validRequest(value: unknown, provider: Provider = 'openai'): value is Request {
  if (!value || typeof value !== 'object' || 'action' in value) return false
  const { text, voice, rate, ipa } = value as Partial<Request>
  return validSpeechText(text) && validVoice(provider, voice) && validRate(rate) &&
    (ipa === undefined || (provider !== 'openai' && validIPA(ipa)))
}

// Both peers prove possession of the pairing code before the helper sees any text.
// Never put a code or an API key in a URL, a log, or a page message.
export async function proof(code: string, challenge: string) {
  const bytes = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', bytes.encode(code), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign('HMAC', key, bytes.encode(challenge))
  return Array.from(new Uint8Array(signature), b => b.toString(16).padStart(2, '0')).join('')
}
