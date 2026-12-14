import type { SpeechPort } from './controller.ts'

export function speechPort(win: Window & typeof globalThis, changed = () => {}): SpeechPort & { dispose(): void } {
  const api = win.speechSynthesis
  let voices: SpeechSynthesisVoice[] = []
  let selected: SpeechSynthesisVoice | undefined
  let active: SpeechSynthesisUtterance | undefined

  function refresh() {
    try { voices = api?.getVoices() ?? [] } catch { voices = [] }
    const local = voices.filter(v => v.localService === true && /^en(?:[-_]|$)/i.test(v.lang))
    selected = local.find(v => /^en[-_]us$/i.test(v.lang)) ?? local[0]
  }

  const update = () => { refresh(); changed() }
  refresh()
  api?.addEventListener('voiceschanged', update)
  return {
    availability() {
      if (!api || !win.SpeechSynthesisUtterance) return 'unsupported'
      // Revalidate at the playback boundary even when voiceschanged was missed.
      refresh()
      return selected ? 'ready' : voices.length ? 'missing' : 'waiting'
    },
    start(text, rate, events) {
      if (!selected?.localService) return events.failed('error')
      const utterance = new win.SpeechSynthesisUtterance(text)
      utterance.voice = selected
      utterance.lang = selected.lang
      utterance.rate = rate
      utterance.onstart = events.started
      utterance.onend = () => {
        if (active === utterance) active = undefined
        events.ended()
      }
      utterance.onerror = e => {
        if (active === utterance) active = undefined
        events.failed(e.error === 'not-allowed' ? 'blocked' : 'error')
      }
      active = utterance
      try { api.speak(utterance) } catch {
        active = undefined
        events.failed('error')
      }
    },
    stop() {
      if (!active) return
      active = undefined
      api.cancel()
    },
    dispose() { api?.removeEventListener('voiceschanged', update) }
  }
}
