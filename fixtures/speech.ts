import type { JSDOM } from 'jsdom'

type Voice = Pick<SpeechSynthesisVoice, 'lang' | 'localService'> & Partial<Pick<SpeechSynthesisVoice, 'voiceURI' | 'name'>>

// Leave completion under test control so tests can deliver late events.
export function installSpeech(win: JSDOM['window'], voices: Voice[], autoStart = false) {
  const plays: SpeechSynthesisUtterance[] = []
  let cancelled = 0
  const api = Object.assign(new win.EventTarget(), {
    getVoices: () => voices,
    speak(item: SpeechSynthesisUtterance) {
      plays.push(item)
      if (autoStart) item.onstart?.(new win.Event('start') as SpeechSynthesisEvent)
    },
    cancel() { cancelled++ }
  })
  Object.assign(win, {
    speechSynthesis: api,
    SpeechSynthesisUtterance: class {
      text: string
      volume = 1
      constructor(text: string) { this.text = text }
    }
  })
  return { api, voices, plays, get cancelled() { return cancelled } }
}
