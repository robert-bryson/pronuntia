export type Callbacks = {
  started(): void
  ended(): void
  failed(reason: 'blocked' | 'error' | 'timeout'): void
}
export type Port = {
  start(input: string, rate: number, events: Callbacks): void
  stop(): void
}
export type SpeechPort = Port & { availability(): 'ready' | 'missing' | 'waiting' | 'unsupported' }
export type State = {
  source: 'recording' | 'speech'
  message: string
  retry: 'none' | 'ready' | 'waiting'
  completed?: true
}

export const speechRate = (slow: boolean) => slow ? 0.62 : 0.9

const speechTimeout = 7000
const recordingTimeout = 4500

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
    if (voices !== 'waiting') clearTimeout(this.timer)
    if (voices === 'missing') {
      this.report({ source: 'speech', message: 'Install a local English voice to play this name.', retry: 'ready' })
    } else if (voices === 'ready') {
      this.waiting = false
      this.report({ source: 'speech', message: 'Voice ready. Choose Retry.', retry: 'ready' })
    }
  }

  play(item: { text: string; file?: string }, slow = false) {
    this.stop()
    const id = this.serial
    const clip = item.file && this.media ? this.media : null
    const source = clip ? 'recording' : 'speech'
    const status = (message: string, retry: State['retry'] = 'none') => this.report({ source, message, retry })
    if (!clip) {
      const availability = this.speech.availability()
      if (availability !== 'ready') {
        this.waiting = availability !== 'unsupported'
        if (availability === 'waiting') {
          // Some browsers never fire voiceschanged. Retry still needs a user gesture.
          this.timer = setTimeout(() => {
            if (this.serial === id && this.waiting) status('No voices loaded. Check your local English voices.', 'ready')
          }, speechTimeout)
        }
        return status({
          waiting: 'Waiting for voices',
          missing: 'Install a local English voice to play this name.',
          unsupported: 'Speech is unavailable in this browser.'
        }[availability], availability === 'waiting' ? 'waiting' : 'ready')
      }
    }
    const port = clip ?? this.speech
    this.active = port
    const events: Callbacks = {
      started: () => {
        if (this.serial !== id) return
        clearTimeout(this.timer)
        status(slow ? 'Playing slowly' : 'Playing')
      },
      ended: () => {
        if (this.serial !== id) return
        this.active = undefined
        this.stop()
        this.report({ source, message: 'Finished', retry: 'none', completed: true })
      },
      failed: reason => {
        if (this.serial !== id) return
        this.stop()
        if (clip && reason !== 'blocked') return this.play({ text: item.text }, slow)
        status({
          blocked: 'Playback was blocked. Choose Retry.',
          timeout: 'Speech did not start. Choose Retry.',
          error: 'Speech failed. Choose Retry.'
        }[reason], 'ready')
      }
    }
    status('Starting…')
    this.timer = setTimeout(() => events.failed('timeout'), clip ? recordingTimeout : speechTimeout)
    try {
      if (clip) clip.start(item.file!, slow ? 0.75 : 1, events)
      else port.start(item.text, speechRate(slow), events)
    } catch { events.failed('error') }
  }
}
