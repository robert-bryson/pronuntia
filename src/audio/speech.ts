import type { Callbacks, SpeechPort } from './controller.ts'
import type { Engine } from '../platform/preferences.ts'

export function voiceId(voice: SpeechSynthesisVoice) {
  return voice.voiceURI || JSON.stringify([voice.name, voice.lang])
}

export function voiceLabel(voice: SpeechSynthesisVoice) {
  return voice.name ? voice.name + ' (' + voice.lang + ')' : voice.lang
}

export function englishVoices(api?: SpeechSynthesis) {
  let voices: SpeechSynthesisVoice[]
  try { voices = api?.getVoices() ?? [] } catch { voices = [] }
  const english = voices.filter(v => /^en(?:[-_]|$)/i.test(v.lang))
  return { english, empty: !voices.length, hasRemote: english.some(v => v.localService === false) }
}

type VoiceChoice = { engine: Exclude<Engine, 'openai'>; id: string }
export type VoiceList = {
  engine: VoiceChoice['engine']
  choices: SpeechSynthesisVoice[]
  hasRemote: boolean
  automatic?: SpeechSynthesisVoice
  selected?: SpeechSynthesisVoice
  missing: boolean
}

export function speechPort(win: Window & typeof globalThis, changed = () => {},
  preference: () => VoiceChoice = () => ({ engine: 'local', id: '' }),
  authorizeRemote?: () => Promise<boolean>):
  SpeechPort & { voices(): VoiceList; readonly lastVoice?: SpeechSynthesisVoice; dispose(): void } {
  const api = win.speechSynthesis
  let list: VoiceList
  let empty = true
  let active: SpeechSynthesisUtterance | undefined
  let lastVoice: SpeechSynthesisVoice | undefined
  let serial = 0

  function refresh() {
    const available = englishVoices(api)
    empty = available.empty
    const { engine, id } = preference()
    const { english, hasRemote } = available
    const choices = english.filter(v => v.localService === (engine === 'local'))
    const automatic = choices.find(v => /^en[-_]us$/i.test(v.lang)) ?? choices[0]
    const chosen = id && choices.find(v => voiceId(v) === id)
    const missing = !!id && !chosen
    // A different remote voice can use a different provider. Require a fresh choice.
    const selected = missing && engine === 'remote' ? undefined : chosen || automatic
    list = { engine, choices, hasRemote, automatic, selected, missing }
    return list
  }

  function speak(selected: SpeechSynthesisVoice, text: string, rate: number, events: Callbacks) {
    try {
      const utterance = new win.SpeechSynthesisUtterance(text)
      utterance.voice = selected
      utterance.lang = selected.lang
      utterance.rate = rate
      // Leave headroom for loud voices. Web Speech controls level for the whole utterance.
      utterance.volume = 0.8
      utterance.onstart = () => events.started()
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
      api.speak(utterance)
    } catch {
      active = undefined
      events.failed('error')
    }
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
      if (refresh().selected) return 'ready'
      if (empty) return 'waiting'
      return list.engine === 'remote' ? 'remoteMissing' : 'missing'
    },
    start(text, rate, events) {
      const request = ++serial
      const { selected, engine } = list
      if (!selected || preference().engine !== engine) return events.failed('error')
      if (engine === 'local') {
        if (selected.localService !== true) return events.failed('error')
        return speak(selected, text, rate, events)
      }
      if (engine !== 'remote' || !authorizeRemote) return events.failed('consent')
      void authorizeRemote().then(allowed => {
        if (request !== serial) return
        if (!allowed) return events.failed('consent')
        const fresh = refresh()
        if (fresh.engine !== 'remote' || fresh.selected?.localService !== false ||
          voiceId(fresh.selected) !== voiceId(selected)) return events.failed('error')
        speak(fresh.selected, text, rate, events)
      }).catch(() => { if (request === serial) events.failed('consent') })
    },
    stop() {
      serial++
      if (!active) return
      active = undefined
      api.cancel()
    },
    dispose() { serial++; api?.removeEventListener('voiceschanged', update) }
  }
}
