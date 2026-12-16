import { maxBytes, sampleRate, type Reply } from './openai.ts'
import type { SpeechChannel } from '../extension/api.ts'
import type { Callbacks, SpeechPort } from './controller.ts'

// Decode 24 kHz mono signed little-endian PCM. Fade the last audible samples,
// even if the provider has appended silence.
export function decodeSpeech(pcm: string) {
  if (!pcm || pcm.length > Math.ceil(maxBytes / 3) * 4) throw Error('Invalid audio size')
  const raw = atob(pcm)
  if (raw.length % 2 || !raw.length) throw Error('Incomplete audio')
  const samples = new Float32Array(raw.length / 2)
  let end = 0
  for (let i = 0; i < samples.length; i++) {
    const word = raw.charCodeAt(i * 2) | raw.charCodeAt(i * 2 + 1) << 8
    const value = (word >= 32768 ? word - 65536 : word) / 32768
    samples[i] = value * 0.8
    if (Math.abs(value) > 0.001) end = i + 1
  }
  if (!end) throw Error('Silent audio')
  const fade = Math.min(end, sampleRate * 0.025)
  for (let i = 0; i < fade; i++) samples[end - 1 - i] = samples[end - 1 - i]! * i / fade
  samples.fill(0, end)
  return samples
}

export function openAIPort(connect: () => SpeechChannel, voice: () => string): SpeechPort {
  let cancel: (() => void) | undefined
  return {
    availability: () => 'ready',
    startTimeout: 25000,
    start(text, rate, events) {
      const context = new AudioContext()
      let channel: SpeechChannel | undefined
      let source: AudioBufferSourceNode | undefined
      function cleanup() {
        cancel = undefined
        if (source) {
          source.onended = null
          // A failed start leaves a source that cannot be stopped.
          try { source.stop() } catch { /* Already inactive. */ }
          source.disconnect()
        }
        channel?.disconnect()
        void context.close().catch(() => {})
      }
      function failed(reason: Parameters<Callbacks['failed']>[0]) {
        if (cancel !== cleanup) return
        cleanup()
        events.failed(reason)
      }
      cancel = cleanup
      const selected = voice()
      // Resume while the click still grants audio activation.
      void context.resume().then(() => {
        if (cancel !== cleanup) return
        channel = connect()
        channel.onDisconnect.addListener(() => { if (!source) failed('setup') })
        channel.onMessage.addListener(message => {
          if (cancel !== cleanup || source) return
          if (!message || typeof message !== 'object') return failed('provider')
          const reply = message as Reply
          if ('error' in reply) return failed(reply.error)
          try {
            const samples = decodeSpeech(reply.pcm)
            const buffer = context.createBuffer(1, samples.length, sampleRate)
            buffer.copyToChannel(samples, 0)
            source = context.createBufferSource()
            source.buffer = buffer
            source.connect(context.destination)
            source.onended = () => {
              if (cancel !== cleanup) return
              cleanup()
              events.ended()
            }
            source.start()
            channel?.disconnect()
            channel = undefined
            events.started()
          } catch { failed('provider') }
        })
        channel.postMessage({ text, rate, voice: selected })
      }).catch(() => failed('blocked'))
    },
    stop() { cancel?.() }
  }
}
