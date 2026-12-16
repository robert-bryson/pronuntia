import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'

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

export async function terminalKey() {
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
  return key
}
