import { maxBytes, sampleRate, type Provider, type Reply } from './cloud.ts'
import type { SpeechChannel } from '../extension/api.ts'
import type { Callbacks, SpeechPort } from './controller.ts'

// A half cosine has a flat slope at both ends of a fade.
const gain = (fraction: number) => (1 - Math.cos(Math.PI * fraction)) / 2

// Decode mono signed little-endian PCM. Locate the audible edges before
// fading so that provider padding cannot move the fade into silence.
export function decodeSpeech(pcm: string) {
  if (!pcm || pcm.length > Math.ceil(maxBytes / 3) * 4) throw Error('Invalid audio size')
  const raw = atob(pcm)
  if (raw.length % 2 || !raw.length) throw Error('Incomplete audio')
  const samples = new Float32Array(raw.length / 2)
  let first = samples.length
  let end = 0
  for (let i = 0; i < samples.length; i++) {
    const word = raw.charCodeAt(i * 2) | raw.charCodeAt(i * 2 + 1) << 8
    const value = (word >= 32768 ? word - 65536 : word) / 32768
    samples[i] = value * 0.8
    if (Math.abs(value) > 0.001) {
      first = Math.min(first, i)
      end = i + 1
    }
  }
  if (end - first < 3) throw Error('Silent or incomplete audio')
  const attack = Math.min(Math.floor((end - first) / 2), sampleRate * 0.005)
  const release = Math.min(end - first - attack, sampleRate * 0.025)
  samples.fill(0, 0, first)
  for (let i = 0; i < attack; i++) samples[first + i] = samples[first + i]! * gain(i / attack)
  for (let i = 0; i < release; i++) samples[end - 1 - i] = samples[end - 1 - i]! * gain(i / release)
  samples.fill(0, end)
  return samples
}

export function cloudPort(provider: Provider, connect: () => SpeechChannel,
  preferences: () => { voice: string; reuseAudio: boolean; selectionId: string | undefined }): SpeechPort {
  let cancel: (() => void) | undefined
  return {
    provider,
    availability: () => 'ready',
    startTimeout: 25000,
    start(text, rate, events, ipa) {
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
      const { voice, reuseAudio, selectionId } = preferences()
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
          let samples: Float32Array<ArrayBuffer>
          try { samples = decodeSpeech(reply.pcm) } catch { return failed('audio') }
          try {
            // Let output drain before onended closes the context.
            const buffer = context.createBuffer(1, samples.length + sampleRate * 0.04, sampleRate)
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
            events.started({ cached: reply.cached, firstAudioMs: reply.firstAudioMs })
          } catch { failed('provider') }
        })
        channel.postMessage({ text, rate, voice, reuseAudio, selectionId, ...(ipa && { ipa }) })
      }).catch(() => failed('blocked'))
    },
    stop() { cancel?.() }
  }
}
