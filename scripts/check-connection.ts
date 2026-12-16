import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { providerError, providerMessages } from '../src/audio/errors.ts'
import { model, synthesize } from '../tools/openai/realtime.ts'
import { terminalKey } from '../tools/openai/terminal.ts'

console.error('OpenAI session check · Marin · 0.90×. No name or audio generation request.')
const key = await terminalKey()
const start = performance.now()
const reply = await synthesize(key, { voice: 'marin', rate: 0.9 }, new AbortController().signal)
const elapsedMs = Math.round(performance.now() - start)
const report = 'error' in reply ? { model, elapsedMs, ...reply } : { model, elapsedMs, ready: true }
mkdirSync('local', { recursive: true })
const folder = mkdtempSync('local/connection-check-')
writeFileSync(folder + '/report.json', JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
console.log('Report saved in ' + folder + '/report.json')
if ('error' in reply) {
  console.error(providerMessages[providerError(reply.error)])
  process.exitCode = 1
} else console.log('OpenAI accepted the session settings. No speech requested.')
