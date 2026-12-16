import { validSpeechText } from '../core/resolve.ts'
import { speechRate } from './controller.ts'

// The extension can request speech only from the user's paired loopback helper.
export const relayPort = 39761
export const sampleRate = 24000
export const maxBytes = sampleRate * 2 * 20
export const openAIVoices = ['marin', 'cedar', 'alloy', 'ash', 'ballad', 'coral', 'echo', 'sage', 'shimmer', 'verse']
export type Request = { text: string; voice: string; rate: ReturnType<typeof speechRate> }
export type Reply = { pcm: string } | { error: 'setup' | 'provider' | 'quota' | 'consent' }

export function validRequest(value: unknown): value is Request {
  if (!value || typeof value !== 'object') return false
  const { text, voice, rate } = value as Partial<Request>
  return validSpeechText(text) && typeof voice === 'string' && openAIVoices.includes(voice) &&
    (rate === speechRate(false) || rate === speechRate(true))
}

// Both peers prove possession of the pairing code before the helper sees any text.
// Never put a code or an API key in a URL, a log, or a page message.
export async function proof(code: string, challenge: string) {
  const bytes = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', bytes.encode(code), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign('HMAC', key, bytes.encode(challenge))
  return Array.from(new Uint8Array(signature), b => b.toString(16).padStart(2, '0')).join('')
}
