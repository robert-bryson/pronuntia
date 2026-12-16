import { providerError, providerMessages } from '../src/audio/errors.ts'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { synthesize } from '../tools/openai/realtime.ts'
import { terminalKey } from '../tools/openai/terminal.ts'
import { poppyCheck } from './poppy-check.ts'

// This is a separate, explicit, potentially billable command. Never run it in CI.
console.error('One OpenAI request · Eschscholzia californica · Marin · 0.90×. API charges apply.')
console.error('The check saves the AI-generated audio and timing report under local/.')
const key = await terminalKey()
mkdirSync('local', { recursive: true })
const folder = mkdtempSync('local/openai-check-')
const { report, wave } = await poppyCheck(request => synthesize(key, request, new AbortController().signal))
writeFileSync(folder + '/report.json', JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
console.log('Report saved in ' + folder + '/report.json')
if (wave) {
  writeFileSync(folder + '/poppy.wav', wave, { flag: 'wx', mode: 0o600 })
  console.log('Listen to ' + folder + '/poppy.wav')
} else {
  console.error(providerMessages[providerError(report.error)])
  console.error('Check failed (' + report.error + '). No automatic retry.')
  process.exitCode = 1
}
