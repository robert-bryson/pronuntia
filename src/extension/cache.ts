import type { Request } from '../audio/openai.ts'
import { decodeSpeech } from '../audio/pcm.ts'

// A background worker can shut down before the expiry time. No disk fallback.
const lifetime = 10 * 60 * 1000
const maxEntries = 12
const maxEncodedBytes = 4 * 1024 * 1024

export function speechCache() {
  const clips = new Map<string, { pcm: string; expires: number; timer: ReturnType<typeof setTimeout> }>()
  let bytes = 0
  let generation = 0

  function remove(key: string) {
    const entry = clips.get(key)!
    clearTimeout(entry.timer)
    bytes -= entry.pcm.length
    clips.delete(key)
  }

  function clear() {
    generation++
    for (const key of clips.keys()) remove(key)
  }

  function lookup(id: string, { text, voice, rate }: Request) {
    const key = JSON.stringify([id, text, voice, rate])
    const epoch = generation
    const entry = clips.get(key)
    if (entry && entry.expires > Date.now()) {
      // Refresh the eviction order without extending the lifetime.
      clips.delete(key)
      clips.set(key, entry)
      return { pcm: entry.pcm, cached: true } as const
    }
    if (entry) remove(key)
    return {
      remember(pcm: string) {
        if (generation !== epoch || clips.has(key)) return
        try { decodeSpeech(pcm) } catch { return } // Never keep unusable audio.
        while (clips.size >= maxEntries || bytes + pcm.length > maxEncodedBytes) {
          remove(clips.keys().next().value!)
        }
        clips.set(key, { pcm, expires: Date.now() + lifetime, timer: setTimeout(() => remove(key), lifetime) })
        bytes += pcm.length
      }
    }
  }
  return { lookup, clear, get generation() { return generation } }
}
