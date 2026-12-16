import { providerMessages, type ProviderError } from './errors.ts'
import { presets, speechRate, type Speed } from './rate.ts'

type Timing = { cached?: boolean; firstAudioMs?: number; startMs?: number }

export type Callbacks = {
  started(info?: Pick<Timing, 'cached' | 'firstAudioMs'>): void
  ended(): void
  failed(reason: 'blocked' | 'error' | 'timeout' | 'stalled' | 'consent' | 'setup' | ProviderError): void
}
export type Port = {
  start(input: string, rate: number, events: Callbacks): void
  stop(): void
}
export type SpeechPort = Port & {
  availability(): 'ready' | 'missing' | 'remoteMissing' | 'waiting' | 'unsupported'
  readonly startTimeout?: number
}
export type State = Timing & {
  source: 'recording' | 'speech'
  message: string
  retry: 'none' | 'ready' | 'waiting'
  completed?: true
}

const speechTimeout = 7000
const recordingTimeout = 4500
const completionTimeout = 90000
const unavailable = {
  waiting: 'Waiting for voices',
  missing: 'Install a local English voice to play this name.',
  remoteMissing: 'Remote voice unavailable. Choose another voice or switch to Local.',
  unsupported: 'Speech is unavailable in this browser.'
}

export class Controller {
  private serial = 0
  private timer?: ReturnType<typeof setTimeout>
  private active?: Port
  private speech: SpeechPort
  private media: Port | null
  private report: (state: State) => void
  private waiting = false

  constructor(speech: SpeechPort, media: Port | null, report: (state: State) => void) {
    this.speech = speech
    this.media = media
    this.report = report
  }

  stop() {
    // Invalidate first. Some engines call onerror synchronously during cancel().
    this.serial++
    clearTimeout(this.timer)
    this.waiting = false
    const port = this.active
    this.active = undefined
    port?.stop()
  }

  voicesChanged() {
    if (!this.waiting) return
    const voices = this.speech.availability()
    if (voices === 'waiting') return
    clearTimeout(this.timer)
    this.waiting = voices === 'missing' || voices === 'remoteMissing'
    const message = voices === 'ready' ? 'Voice ready.' : unavailable[voices]
    this.report({ source: 'speech', message, retry: 'ready' })
  }

  play(item: { text: string; file?: string }, speed: Speed = 'normal', requested = performance.now()) {
    this.stop()
    const id = this.serial
    const clip = item.file && this.media ? this.media : null
    const source = clip ? 'recording' : 'speech'
    let timing: Timing = {}
    const status = (message: string, retry: State['retry'] = 'none') => this.report({ source, message, retry, ...timing })
    if (!clip) {
      const availability = this.speech.availability()
      if (availability !== 'ready') {
        this.waiting = availability !== 'unsupported'
        if (availability === 'waiting') {
          // Some browsers never fire voiceschanged. Retry still needs a user gesture.
          this.timer = setTimeout(() => {
            if (this.serial === id && this.waiting) status('No voices loaded. Check the voices in your browser.', 'ready')
          }, speechTimeout)
        }
        return status(unavailable[availability], availability === 'waiting' ? 'waiting' : 'ready')
      }
    }
    const port = clip ?? this.speech
    this.active = port
    const events: Callbacks = {
      started: info => {
        if (this.serial !== id || timing.startMs !== undefined) return
        clearTimeout(this.timer)
        // Some engines omit the end event. Never auto-replay a clip that started.
        this.timer = setTimeout(() => events.failed('stalled'), completionTimeout)
        timing = { ...info, startMs: Math.round(performance.now() - requested) }
        status(speechRate(speed) < presets.normal ? 'Playing slowly' : 'Playing')
      },
      ended: () => {
        if (this.serial !== id) return
        this.active = undefined
        this.stop()
        this.report({ source, message: 'Finished', retry: 'none', completed: true, ...timing })
      },
      failed: reason => {
        if (this.serial !== id) return
        this.stop()
        if (clip && reason !== 'blocked' && reason !== 'stalled') return this.play({ text: item.text }, speed, requested)
        status({
          blocked: 'Playback was blocked.',
          consent: 'Remote speech is off. Check Voice and speed or switch to Local.',
          setup: 'OpenAI is disconnected. Start the helper and pair it under Voice and speed.',
          ...providerMessages,
          timeout: 'Speech did not start.',
          stalled: 'Playback did not finish.',
          error: 'Speech failed.'
        }[reason], 'ready')
      }
    }
    status('Starting…')
    this.timer = setTimeout(() => events.failed('timeout'), clip ? recordingTimeout : this.speech.startTimeout ?? speechTimeout)
    try {
      if (clip) clip.start(item.file!, speed === 'slow' ? 0.75 : speed === 'normal' ? 1 : speed, events)
      else port.start(item.text, speechRate(speed), events)
    } catch { events.failed('error') }
  }
}
