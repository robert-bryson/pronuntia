import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Controller, type State, type Callbacks } from '../src/audio/controller.ts'
import { speechPort } from '../src/audio/speech.ts'

function fixture() {
  const states: State[] = []
  const speech: Array<{ text: string; rate: number; events: Callbacks }> = []
  const media: typeof speech = []
  let cancelled = 0
  let paused = 0
  let availability: 'ready' | 'waiting' | 'missing' = 'ready'
  const controller = new Controller({
    availability: () => availability,
    start(text, rate, events) { speech.push({ text, rate, events }) },
    stop() { cancelled++ }
  }, {
    start(text, rate, events) { media.push({ text, rate, events }) },
    stop() { paused++ }
  }, s => states.push(s))
  return {
    controller, states, speech, media,
    get cancelled() { return cancelled },
    get paused() { return paused },
    setVoices(status: typeof availability) {
      availability = status
      controller.voicesChanged()
    }
  }
}

test('only the newest request owns callbacks, cancellation and timeout', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fixture()
  f.controller.stop()
  assert.equal(f.cancelled, 0)
  f.controller.play({ text: 'Quercus agrifolia' }, true)
  assert.equal(f.speech[0]?.rate, 0.62)
  f.controller.play({ text: 'Salvia apiana' })
  assert.equal(f.cancelled, 1)
  assert.equal(f.speech[1]?.rate, 0.9)
  f.speech[1]!.events.started()
  const last = f.states.at(-1)
  f.speech[0]!.events.failed('blocked')
  f.speech[0]!.events.ended()
  t.mock.timers.tick(8000)
  assert.equal(f.states.at(-1), last)
  f.speech[1]!.events.ended()
  f.controller.stop()
  assert.equal(f.cancelled, 1)
})

test('voice selection waits and never hands speech to a remote or non-English voice', () => {
  const voices: Partial<SpeechSynthesisVoice>[] = []
  const utterances: SpeechSynthesisUtterance[] = []
  class Utterance {
    text: string
    constructor(text: string) { this.text = text }
  }
  const api = Object.assign(new EventTarget(), {
    getVoices: () => [...voices],
    speak: (utterance: SpeechSynthesisUtterance) => utterances.push(utterance),
    cancel: () => {}
  })
  const s = speechPort({ speechSynthesis: api, SpeechSynthesisUtterance: Utterance } as unknown as Window & typeof globalThis)
  const events = { started() {}, ended() {}, failed() {} }
  assert.equal(s.availability(), 'waiting')
  voices.push({ lang: 'en-US', localService: false }, { lang: 'fr', localService: true })
  api.dispatchEvent(new Event('voiceschanged'))
  assert.equal(s.availability(), 'missing')
  s.start('Rosa', 0.9, events)
  assert.equal(utterances.length, 0)
  voices.push({ lang: 'en-GB', localService: true })
  api.dispatchEvent(new Event('voiceschanged'))
  s.start('Rosa', 0.9, events)
  assert.equal(utterances[0]?.voice, voices[2])
  voices.push({ lang: 'en-US', localService: true })
  api.dispatchEvent(new Event('voiceschanged'))
  s.start('Rosa', 0.62, events)
  assert.equal(utterances[1]?.voice, voices[3])
  s.dispose()
})

test('a late voice enables retry without unsolicited playback', () => {
  const f = fixture()
  f.setVoices('waiting')
  f.controller.play({ text: 'Pinus' })
  assert.equal(f.states.at(-1)?.retry, 'waiting')
  f.setVoices('missing')
  assert.match(f.states.at(-1)!.message, /local English/)
  f.setVoices('ready')
  assert.equal(f.states.at(-1)?.retry, 'ready')
  assert.equal(f.speech.length, 0)
})

for (const reason of ['timeout', 'error', 'blocked'] as const) {
  test('recording ' + reason + ' respects activation and falls back at most once', t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const f = fixture()
    f.controller.play({ text: 'Rosa', file: 'audio/rose.wav' }, true)
    const clip = f.media[0]!
    assert.equal(clip.rate, 0.75)
    if (reason === 'timeout') t.mock.timers.tick(4500)
    else clip.events.failed(reason)
    clip.events.failed('error')
    clip.events.started()
    clip.events.ended()
    assert.equal(f.paused, 1)
    if (reason === 'blocked') {
      assert.equal(f.speech.length, 0)
      assert.match(f.states.at(-1)!.message, /blocked/)
    } else {
      assert.equal(f.states.at(-1)?.source, 'speech')
      assert.equal(f.speech[0]?.rate, 0.62)
      t.mock.timers.tick(7000)
      assert.equal(f.speech.length, 1)
      assert.equal(f.cancelled, 1)
      assert.match(f.states.at(-1)!.message, /start/)
    }
    assert.equal(f.states.at(-1)?.retry, 'ready')
  })
}

test('an old recording failure cannot interrupt the next name', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fixture()
  f.controller.play({ text: 'Rosa', file: 'audio/rose.wav' })
  f.controller.play({ text: 'Salvia' })
  f.media[0]!.events.failed('error')
  f.speech[0]!.events.started()
  t.mock.timers.tick(13000)
  assert.deepEqual(f.speech.map(s => s.text), ['Salvia'])
  assert.equal(f.states.at(-1)?.message, 'Playing')
  f.controller.stop()
})
