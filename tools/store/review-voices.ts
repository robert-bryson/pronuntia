// Optional review fixture. Use the production pairing protocol, with no provider clients.
import { randomBytes } from 'node:crypto'
import { sampleRate, type Service } from '../../src/audio/cloud.ts'
import { serve } from '../speech/server.ts'

function tone(hertz: number): Service {
  const samples = sampleRate / 2
  const data = Buffer.alloc(2 * samples)
  for (let i = 0; i < samples; i++) {
    const envelope = Math.sin(Math.PI * i / (samples - 1))
    data.writeInt16LE(Math.round(3500 * envelope * Math.sin(2 * Math.PI * hertz * i / sampleRate)), 2 * i)
  }
  const pcm = data.toString('base64')
  return async input => 'action' in input ? { ready: true } : { pcm }
}

export function reviewServer(code: string, port?: number) {
  return serve(code, { openai: tone(330), google: tone(440), azure: tone(550) }, port)
}

if (import.meta.main) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw Error('Use an interactive terminal without redirection.')
  const code = randomBytes(18).toString('base64url')
  const server = reviewServer(code)
  server.on('error', () => {
    console.error('Could not start the review fixture. Stop other Pronuntia helpers first.')
    process.exitCode = 1
  })
  server.on('listening', () => {
    console.log('Pronuntia review only · simulated checks and tones · no online speech')
    console.log('Temporary pairing code: ' + code)
    console.log('Select Local before you finish. Press Ctrl+C to stop this test.')
  })
}
