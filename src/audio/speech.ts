import type { SpeechPort } from './controller.ts'

export function voiceId(voice: SpeechSynthesisVoice) {
  return voice.voiceURI || JSON.stringify([voice.name, voice.lang])
}

export function voiceLabel(voice: SpeechSynthesisVoice) {
  return voice.name ? voice.name + ' (' + voice.lang + ')' : voice.lang
}

export type VoiceList = {
  local: SpeechSynthesisVoice[]
  automatic?: SpeechSynthesisVoice
  selected?: SpeechSynthesisVoice
  missing: boolean
}

export function speechPort(win: Window & typeof globalThis, changed = () => {}, preference = () => ''):
  SpeechPort & { voices(): VoiceList; readonly lastVoice?: SpeechSynthesisVoice; dispose(): void } {
  const api = win.speechSynthesis
  let list: VoiceList
  let empty = true
  let active: SpeechSynthesisUtterance | undefined
  let lastVoice: SpeechSynthesisVoice | undefined

  function refresh() {
    let voices: SpeechSynthesisVoice[]
    try { voices = api?.getVoices() ?? [] } catch { voices = [] }
    empty = !voices.length
    const local = voices.filter(v => v.localService === true && /^en(?:[-_]|$)/i.test(v.lang))
    const automatic = local.find(v => /^en[-_]us$/i.test(v.lang)) ?? local[0]
    const id = preference()
    const chosen = id && local.find(v => voiceId(v) === id)
    list = { local, automatic, selected: chosen || automatic, missing: !!id && !chosen }
    return list
  }

  const update = () => { refresh(); changed() }
  refresh()
  api?.addEventListener('voiceschanged', update)
  return {
    voices: refresh,
    get lastVoice() { return lastVoice },
    availability() {
      if (!api || !win.SpeechSynthesisUtterance) return 'unsupported'
      // Revalidate at the playback boundary even when voiceschanged was missed.
      return refresh().selected ? 'ready' : empty ? 'waiting' : 'missing'
    },
    start(text, rate, events) {
      const { selected } = list
      if (!selected?.localService) return events.failed('error')
      const utterance = new win.SpeechSynthesisUtterance(text)
      utterance.voice = selected
      utterance.lang = selected.lang
      utterance.rate = rate
      // Leave headroom for loud voices. Web Speech controls level for the whole utterance.
      utterance.volume = 0.8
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
      lastVoice = selected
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
