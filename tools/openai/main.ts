import { randomBytes } from 'node:crypto'
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { serve } from './server.ts'
import { synthesize } from './realtime.ts'

async function readKey() {
  if (process.env.OPENAI_API_KEY) return process.env.OPENAI_API_KEY.trim()
  if (!process.stdin.isTTY) return ''
  const terminal = createInterface({
    input: process.stdin, terminal: true,
    output: new Writable({ write(_chunk, _encoding, done) { done() } })
  })
  try {
    process.stdout.write('OpenAI API key (hidden): ')
    return (await terminal.question('')).trim()
  } finally {
    terminal.close()
    process.stdout.write('\n')
  }
}

// Never write a pairing secret to a redirected stream or a service log.
if (!process.stdout.isTTY) {
  console.error('Run the speech helper in an interactive terminal with no output redirection.')
  process.exit(1)
}
const key = await readKey()
if (!key || /\s/.test(key)) {
  console.error('Enter your OpenAI API key or set OPENAI_API_KEY.')
  process.exit(1)
}
const code = randomBytes(18).toString('base64url')
const server = serve(code, (request, signal) => synthesize(key, request, signal))
server.on('error', () => {
  console.error('Could not start the local speech helper. Check for another running copy.')
  process.exitCode = 1
})
server.on('listening', () => {
  console.log('Pronuntia · OpenAI speech\nPairing code: ' + code)
  console.log('Enter this code in Pronuntia settings. Keep this terminal open. Press Ctrl+C to disconnect.')
})
