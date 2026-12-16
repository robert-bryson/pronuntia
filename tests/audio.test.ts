import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Controller, type State, type Callbacks, type SpeechPort } from '../src/audio/controller.ts'
import { mediaPort } from '../src/audio/media.ts'
import { speechPort, voiceId, voiceLabel } from '../src/audio/speech.ts'

test('voice identifiers use a stable local match across enumeration and handle missing URIs', () => {
  const british = { name: 'Test', lang: 'en-GB', localService: true } as SpeechSynthesisVoice
  const american = { ...british, lang: 'en-US', voiceURI: 'local:test' }
  const voices = [american, british]
  const input = Object.assign(new EventTarget(), { getVoices: () => voices.map(v => ({ ...v })) })
  const speech = speechPort({ speechSynthesis: input, SpeechSynthesisUtterance: class {} } as unknown as Window & typeof globalThis,
    () => {}, () => ({ engine: 'local', id: voiceId(british) }))
  const list = speech.voices()
  assert.equal(voiceLabel(list.selected!), 'Test (en-GB)')
  assert.equal(voiceLabel({ ...american, name: '' }), 'en-US')
  assert.equal(list.automatic?.lang, 'en-US')
  assert.equal(list.missing, false)
  voices.pop()
  assert.equal(speech.voices().missing, true)
  assert.equal(speech.voices().selected?.lang, 'en-US')
  speech.dispose()
})

function fixture() {
  const states: State[] = []
  const speech: Array<{ text: string; rate: number; events: Callbacks }> = []
  const media: typeof speech = []
  let cancelled = 0
  let paused = 0
  let availability: ReturnType<SpeechPort['availability']> = 'ready'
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

test('start delay uses the first start signal, survives completion and never carries to a new request', t => {
  const f = fixture()
  let clock = 50
  t.mock.method(performance, 'now', () => clock)
  f.controller.play({ text: 'Poppy' })
  clock = 406.8
  f.speech[0]!.events.started({ firstAudioMs: 236 })
  assert.equal(f.states.at(-1)?.startMs, 357)
  clock = 1234
  f.speech[0]!.events.started()
  f.speech[0]!.events.ended()
  assert.equal(f.states.at(-1)?.startMs, 357)
  assert.equal(f.states.at(-1)?.firstAudioMs, 236)
  f.controller.play({ text: 'Poppy' })
  f.speech[1]!.events.started({ cached: true })
  f.speech[1]!.events.ended()
  assert.equal(f.states.at(-1)?.startMs, 0)
  assert.equal(f.states.at(-1)?.cached, true)
  assert.equal(f.states.at(-1)?.firstAudioMs, undefined)
  f.controller.play({ text: 'Sage' })
  f.speech[2]!.events.ended()
  assert.equal(f.states.at(-1)?.startMs, undefined)
})

test('a missing end event enables manual Retry and never starts a second request', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const file of [undefined, 'clip.wav']) {
    const f = fixture()
    f.controller.play({ text: 'Poppy', file })
    const events = (file ? f.media : f.speech)[0]!.events
    events.started()
    t.mock.timers.tick(90000)
    const failure = f.states.at(-1)!
    assert.equal(failure.retry, 'ready')
    assert.match(failure.message, /did not finish/)
    assert.equal(f.cancelled + f.paused, 1)
    assert.equal(f.media.length + f.speech.length, 1)
    events.ended()
    assert.equal(f.states.at(-1), failure)
  }
})

test('Google and Azure use original spelling with IPA, including after recording failure', () => {
  for (const provider of ['google', 'azure', 'openai', undefined] as const) {
    const calls: unknown[] = []
    const controller = new Controller({
      provider, availability: () => 'ready', stop() {},
      start(text, rate, events, ipa) { calls.push({ text, rate, ipa }); events.ended() }
    }, {
      stop() {}, start(_text, _rate, events) { events.failed('error') }
    }, () => {})
    controller.play({ text: 'test reading', label: 'Quercus × alvordiana', ipa: 'tɛst', file: 'clip.wav' }, 0.77)
    const supported = provider === 'google' || provider === 'azure'
    assert.deepEqual(calls, [{ text: supported ? 'Quercus cross alvordiana' : 'test reading', rate: 0.77,
      ipa: supported ? 'tɛst' : undefined }])
  }
})

test('cloud playback failures identify the active service and suggest the correct credentials', () => {
  for (const provider of ['openai', 'google', 'azure'] as const) {
    const states: State[] = []
    const controller = new Controller({
      provider, availability: () => 'ready', stop() {},
      start(_text, _rate, events) { events.failed('auth') }
    }, null, state => states.push(state))
    controller.play({ text: 'Salvia' })
    assert.equal(states.at(-1)?.retry, 'ready')
    const expected = { openai: /OpenAI.*key/, google: /Google.*token/, azure: /Azure.*key.*region/ }
    assert.match(states.at(-1)!.message, expected[provider])
  }
})

test('setup errors name only the selected service and cannot mislabel browser failures', () => {
  for (const provider of ['azure', undefined] as const) {
    const states: State[] = []
    const controller = new Controller({
      provider, availability: () => 'ready', stop() {},
      start(_text, _rate, events) { events.failed('setup') }
    }, null, state => states.push(state))
    controller.play({ text: 'Salvia' })
    assert.match(states.at(-1)!.message, provider ? /Azure Speech is disconnected/ : /^Speech failed/)
  }
  const states: State[] = []
  const controller = new Controller({
    provider: 'google', availability: () => 'ready', stop() {},
    start(_text, _rate, events) { events.failed('busy') }
  }, null, state => states.push(state))
  controller.play({ text: 'Salvia' })
  assert.match(states.at(-1)!.message, /Google Cloud TTS.*Rate limit/)
})

test('only the newest request owns callbacks, cancellation and timeout', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fixture()
  f.controller.stop()
  assert.equal(f.cancelled, 0)
  f.controller.play({ text: 'Quercus agrifolia' }, 'slow')
  assert.equal(f.speech[0]?.rate, 0.62)
  f.speech[0]!.events.started()
  assert.equal(f.states.at(-1)?.message, 'Playing slowly')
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
  // A system voice can disappear between clicks without a voiceschanged event.
  voices.splice(2)
  assert.equal(s.availability(), 'missing')
  s.start('Rosa', 0.9, events)
  assert.equal(utterances.length, 2)
  s.dispose()
})

test('a custom rate survives a recording fallback and the start measurement includes the first attempt', t => {
  let time = 0
  t.mock.method(performance, 'now', () => time)
  const f = fixture()
  f.controller.play({ text: 'Rosa', file: 'rosa.wav' }, 1.17)
  assert.equal(f.media[0]!.rate, 1.17)
  time = 250
  f.media[0]!.events.failed('error')
  assert.equal(f.speech[0]!.rate, 1.17)
  time = 268
  f.speech[0]!.events.started()
  f.speech[0]!.events.ended()
  assert.equal(f.states.at(-1)?.startMs, 268)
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

test('a synchronous speech failure permits a second attempt and cancels the timer', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const states: State[] = []
  const controller = new Controller({
    availability: () => 'ready',
    start() { throw Error('utterance construction failed') },
    stop() {}
  }, null, state => states.push(state))
  controller.play({ text: 'Pinus' })
  assert.equal(states.at(-1)?.retry, 'ready')
  assert.equal(states.at(-1)?.message, 'Speech failed.')
  t.mock.timers.tick(8000)
  assert.equal(states.length, 2)
})

test('no local voice at the first click still allows manual retry', () => {
  const f = fixture()
  f.setVoices('missing')
  f.controller.play({ text: 'Pinus' })
  assert.equal(f.states.at(-1)?.retry, 'ready')
  assert.match(f.states.at(-1)!.message, /local English/)
  f.setVoices('ready')
  assert.equal(f.speech.length, 0)
  f.controller.play({ text: 'Pinus' })
  assert.equal(f.speech.length, 1)
  f.controller.stop()
})

test('loss of speech support while waiting cannot leave Retry disabled', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fixture()
  f.setVoices('waiting')
  f.controller.play({ text: 'Pinus' })
  f.setVoices('waiting')
  assert.equal(f.states.length, 1)
  f.setVoices('unsupported')
  t.mock.timers.tick(8000)
  assert.equal(f.states.at(-1)?.retry, 'ready')
  assert.match(f.states.at(-1)!.message, /unavailable/)
  assert.equal(f.speech.length, 0)
})

test('a missing speech API or a failed voice query cannot start playback', () => {
  const unsupported = speechPort({} as Window & typeof globalThis)
  assert.equal(unsupported.availability(), 'unsupported')
  unsupported.dispose()
  const speech = speechPort({
    speechSynthesis: Object.assign(new EventTarget(), {
      getVoices() { throw Error('Voice service unavailable') }
    }),
    SpeechSynthesisUtterance: class {}
  } as unknown as Window & typeof globalThis)
  assert.equal(speech.availability(), 'waiting')
  speech.dispose()
})

test('speech callbacks only release the current utterance and surface browser failures', () => {
  const output: SpeechSynthesisUtterance[] = []
  const outcomes: string[] = []
  let cancellations = 0
  let changes = 0
  let fail = false
  const api = Object.assign(new EventTarget(), {
    getVoices: () => [{ localService: true, lang: 'en-US' }],
    speak(utterance: SpeechSynthesisUtterance) {
      if (fail) throw Error('Voice unavailable')
      output.push(utterance)
    },
    cancel() { cancellations++ }
  })
  const speech = speechPort({
    speechSynthesis: api,
    SpeechSynthesisUtterance: class {}
  } as unknown as Window & typeof globalThis, () => changes++)
  const controller = new Controller(speech, null, state => outcomes.push(state.message))
  controller.play({ text: 'Rosa' })
  controller.play({ text: 'Salvia' })
  assert.equal(cancellations, 1)
  output[0]!.onend!(new Event('end') as SpeechSynthesisEvent)
  assert.equal(speech.lastVoice, output[1]!.voice)
  controller.stop()
  assert.equal(cancellations, 2)
  controller.play({ text: 'Acer' })
  output[2]!.onerror!({ error: 'not-allowed' } as SpeechSynthesisErrorEvent)
  assert.match(outcomes.at(-1)!, /blocked/)
  controller.play({ text: 'Pinus' })
  output[3]!.onerror!({ error: 'synthesis-failed' } as SpeechSynthesisErrorEvent)
  assert.match(outcomes.at(-1)!, /failed/)
  controller.play({ text: 'Lupinus' })
  output[4]!.onend!(new Event('end') as SpeechSynthesisEvent)
  assert.equal(outcomes.at(-1), 'Finished')
  fail = true
  controller.play({ text: 'Quercus' })
  assert.match(outcomes.at(-1)!, /failed/)
  assert.equal(cancellations, 2)
  api.dispatchEvent(new Event('voiceschanged'))
  speech.dispose()
  api.dispatchEvent(new Event('voiceschanged'))
  assert.equal(changes, 1)
})

test('an empty voice list cannot disable Retry forever or restart playback', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fixture()
  f.setVoices('waiting')
  f.controller.play({ text: 'Pinus' })
  t.mock.timers.tick(7000)
  assert.equal(f.states.at(-1)?.retry, 'ready')
  assert.match(f.states.at(-1)!.message, /voice/i)
  assert.equal(f.speech.length, 0)
  f.setVoices('ready')
  f.controller.play({ text: 'Pinus' })
  assert.equal(f.speech.length, 1)
  f.controller.stop()
})

test('voice timers are cancelled when the name changes or the panel closes', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fixture()
  f.setVoices('waiting')
  f.controller.play({ text: 'Rosa' })
  t.mock.timers.tick(3000)
  f.controller.play({ text: 'Quercus' })
  t.mock.timers.tick(4000)
  assert.equal(f.states.at(-1)?.retry, 'waiting')
  f.setVoices('ready')
  const last = f.states.at(-1)
  t.mock.timers.tick(8000)
  assert.equal(f.states.at(-1), last)
  f.setVoices('waiting')
  f.controller.play({ text: 'Salvia' })
  f.controller.stop()
  const count = f.states.length
  t.mock.timers.tick(8000)
  f.setVoices('ready')
  assert.equal(f.states.length, count)
})

for (const reason of ['timeout', 'error', 'blocked'] as const) {
  test('recording ' + reason + ' respects activation and falls back at most once', t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const f = fixture()
    f.controller.play({ text: 'Rosa', file: 'audio/rose.wav' }, 'slow')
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

test('the audio adapter releases stopped clips and distinguishes blocked play from a decode error', async t => {
  const clips: AudioStub[] = []
  class AudioStub {
    url: string
    playbackRate = 0
    onplaying?: () => void
    onended?: () => void
    onerror?: () => void
    cleanup: string[] = []
    reject!: (err: Error) => void
    constructor(url: string) { this.url = url; clips.push(this) }
    play() { return new Promise<void>((_, reject) => { this.reject = reject }) }
    pause() { this.cleanup.push('pause') }
    removeAttribute(attr: string) { this.cleanup.push(attr) }
    load() { this.cleanup.push('load') }
  }
  Object.defineProperty(globalThis, 'Audio', { value: AudioStub, configurable: true })
  t.after(() => { Reflect.deleteProperty(globalThis, 'Audio') })
  const media = mediaPort(file => 'moz-extension://id/' + file)
  const log: string[] = []
  const events: Callbacks = {
    started: () => log.push('started'), ended: () => log.push('ended'), failed: reason => log.push(reason)
  }
  media.start('audio/rose.wav', 0.75, events)
  const first = clips[0]!
  assert.equal(first.url, 'moz-extension://id/audio/rose.wav')
  assert.equal(first.playbackRate, 0.75)
  first.onplaying!()
  first.onended!()
  media.stop()
  assert.deepEqual(first.cleanup, [])
  media.start('audio/ash.wav', 1, events)
  const stopped = clips[1]!
  stopped.onerror!()
  media.stop()
  media.stop()
  assert.deepEqual(stopped.cleanup, ['pause', 'src', 'load'])
  assert.equal(stopped.onplaying, null)
  assert.equal(stopped.onended, null)
  assert.equal(stopped.onerror, null)
  for (const name of ['NotAllowedError', 'NotSupportedError']) {
    media.start('audio/elm.wav', 1, events)
    clips.at(-1)!.reject(Object.assign(Error(), { name }))
    await Promise.resolve()
    media.stop()
  }
  assert.deepEqual(log, ['started', 'ended', 'error', 'blocked', 'error'])
})

function remoteSpeech(authorize?: () => Promise<boolean>) {
  const local = { name: 'Local', lang: 'en-US', localService: true, voiceURI: 'shared' }
  const chosen = { name: 'Remote', lang: 'en-GB', localService: false, voiceURI: 'shared' }
  const other = { name: 'Other', lang: 'en-US', localService: false, voiceURI: 'other' }
  const voices = [
    local, chosen, other,
    { name: 'Foreign', lang: 'de', localService: false, voiceURI: 'foreign' },
    { name: 'Unspecified', lang: 'en', voiceURI: 'unknown' }
  ]
  const plays: SpeechSynthesisUtterance[] = []
  const states: State[] = []
  const choice: { engine: 'local' | 'remote'; id: string } = { engine: 'remote', id: 'shared' }
  const api = Object.assign(new EventTarget(), {
    getVoices: () => voices,
    speak(value: SpeechSynthesisUtterance) { plays.push(value); value.onstart?.({} as SpeechSynthesisEvent) },
    cancel() {}
  })
  const speech = speechPort({ speechSynthesis: api, SpeechSynthesisUtterance: class {
    text: string
    constructor(text: string) { this.text = text }
  } } as unknown as Window & typeof globalThis, () => controller.voicesChanged(), () => choice, authorize)
  const controller = new Controller(speech, null, status => states.push(status))
  const removeChosen = () => voices.splice(voices.indexOf(chosen), 1)
  return { speech, controller, choice, api, voices, plays, states, local, chosen, other, removeChosen }
}

test('browser engines separate shared IDs, filter unknown flags, and recheck permission for each remote play', async () => {
  let authorized = true
  const f = remoteSpeech(async () => authorized)
  assert.deepEqual(f.speech.voices().choices, [f.chosen, f.other])
  assert.equal(f.speech.voices().automatic, f.other)
  f.controller.play({ text: 'Semele decisa' }, 'slow')
  await Promise.resolve()
  assert.equal(f.plays[0]?.voice, f.chosen)
  assert.equal(f.plays[0]?.text, 'Semele decisa')
  assert.equal(f.plays[0]?.rate, 0.62)
  authorized = false
  f.controller.play({ text: 'decisa' })
  await Promise.resolve()
  assert.match(f.states.at(-1)!.message, /Remote speech is off/)
  assert.equal(f.plays.length, 1)
  f.choice.engine = 'local'
  f.controller.play({ text: 'Semele' })
  assert.equal(f.plays.at(-1)?.voice, f.local)
  f.controller.stop()
})

test('lost remote voice never switches provider and a newly available voice requires manual Retry', async () => {
  const f = remoteSpeech(async () => true)
  f.removeChosen()
  f.controller.play({ text: 'Rosa' })
  assert.match(f.states.at(-1)!.message, /Remote voice unavailable/)
  assert.equal(f.speech.voices().selected, undefined)
  f.api.dispatchEvent(new Event('voiceschanged'))
  f.voices.push(f.chosen)
  f.api.dispatchEvent(new Event('voiceschanged'))
  assert.equal(f.states.at(-1)!.message, 'Voice ready.')
  await Promise.resolve()
  assert.equal(f.plays.length, 0)
})

test('missing permission callback, rejected check, changed voice and cancellation fail closed', async () => {
  const noAccess = remoteSpeech()
  noAccess.controller.play({ text: 'Rosa' })
  assert.equal(noAccess.states.at(-1)?.retry, 'ready')
  for (const change of ['stop', 'reject', 'local', 'voice', 'remove', 'dispose', 'stale rejection']) {
    const f = remoteSpeech(async () => {
      if (change.includes('reject')) throw Error('denied')
      return true
    })
    f.controller.play({ text: 'Rosa' })
    if (change === 'stop' || change === 'stale rejection') f.controller.stop()
    if (change === 'local') f.choice.engine = 'local'
    if (change === 'voice') f.choice.id = 'other'
    if (change === 'remove') f.removeChosen()
    if (change === 'dispose') f.speech.dispose()
    await new Promise<void>(resolve => setImmediate(resolve))
    assert.equal(f.plays.length, 0, change)
    f.controller.stop()
  }
  const f = remoteSpeech(async () => true)
  f.choice.engine = 'local'
  f.speech.availability()
  f.local.localService = false
  f.speech.start('Salvia', 0.9, { started() {}, ended() {}, failed() {} })
  assert.equal(f.plays.length, 0)
})
