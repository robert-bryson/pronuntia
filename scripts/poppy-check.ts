import { sampleRate, type Reply, type Request } from '../src/audio/openai.ts'
import { decodeSpeech } from '../src/audio/pcm.ts'
import { model } from '../tools/openai/realtime.ts'
import { sampleNames } from '../src/core/samples.ts'

type Report = {
  model: string; elapsedMs: number; error?: string; field?: string; stage?: string; httpStatus?: number
  firstAudioMs?: number; durationMs?: number; tokens?: number
}

// Render the same samples as extension playback, with the gain and fade applied.
function wav(samples: Float32Array) {
  const size = samples.length * 2
  const data = Buffer.alloc(44 + size)
  data.write('RIFF')
  data.writeUInt32LE(36 + size, 4)
  data.write('WAVEfmt ', 8)
  data.writeUInt32LE(16, 16)
  data.writeUInt16LE(1, 20)
  data.writeUInt16LE(1, 22)
  data.writeUInt32LE(sampleRate, 24)
  data.writeUInt32LE(sampleRate * 2, 28)
  data.writeUInt16LE(2, 32)
  data.writeUInt16LE(16, 34)
  data.write('data', 36)
  data.writeUInt32LE(size, 40)
  samples.forEach((value, i) => data.writeInt16LE(Math.round(value * 32767), 44 + i * 2))
  return data
}

export async function poppyCheck(generate: (request: Request) => Promise<Reply>):
  Promise<{ report: Report; wave?: Buffer }> {
  const start = performance.now()
  const result = await generate({ text: sampleNames[0], voice: 'marin', rate: 0.9 })
  const report: Report = { model, elapsedMs: Math.round(performance.now() - start) }
  if ('error' in result) return { report: { ...report, error: result.error, field: result.field, stage: result.stage, httpStatus: result.httpStatus } }
  report.firstAudioMs = result.firstAudioMs
  report.tokens = result.tokens
  try {
    const samples = decodeSpeech(result.pcm)
    report.durationMs = Math.round(samples.length * 1000 / sampleRate)
    return { report, wave: wav(samples) }
  } catch { return { report: { ...report, error: 'audio' } } }
}
