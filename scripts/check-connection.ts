import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { cloudError } from '../src/audio/errors.ts'
import { providers } from '../src/audio/cloud.ts'
import { model } from '../tools/speech/realtime.ts'
import { configure, requestedProviders } from '../tools/speech/terminal.ts'

const [provider, extra] = requestedProviders(process.argv.slice(2))
if (!provider || extra) {
  console.error('Check one provider at a time.')
  process.exit(1)
}
const { name, voices } = providers[provider]
const voice = voices[0]
console.error(name + ' connection check · ' + voice + '. No name or audio generation request.')
const service = await configure(provider)
const start = performance.now()
const reply = await service({ action: 'check', voice }, new AbortController().signal)
const elapsedMs = Math.round(performance.now() - start)
const details = { provider, voice, model: provider === 'openai' ? model : undefined, elapsedMs }
const report = 'ready' in reply ? { ...details, ready: true } :
  { ...details, ...('error' in reply ? reply : { error: 'protocol' }) }
mkdirSync('local', { recursive: true })
const folder = mkdtempSync('local/connection-check-')
writeFileSync(folder + '/report.json', JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
console.log('Report saved in ' + folder + '/report.json')
if ('error' in report) {
  console.error(cloudError(provider, report.error))
  process.exitCode = 1
} else console.log(name + ' connection succeeded. No speech requested.')
