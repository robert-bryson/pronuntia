import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { isProvider, type Provider, type Service } from '../../src/audio/cloud.ts'
import { azureSpeech, googleSpeech } from './rest.ts'
import { synthesize } from './realtime.ts'

export function requestedProviders(args: string[]): Provider[] {
  if (args.length === 0) return ['openai']
  if (args.every(isProvider) && new Set(args).size === args.length) return args
  console.error('Choose each provider at most once. Valid names are openai, google and azure.')
  process.exit(1)
}

async function readValue(name: string, label: string, hidden: boolean) {
  if (process.env[name]) return process.env[name].trim()
  if (!process.stdin.isTTY) return ''
  const terminal = createInterface({
    input: process.stdin, terminal: true,
    output: hidden ? new Writable({ write(_chunk, _encoding, done) { done() } }) : process.stdout
  })
  try {
    if (hidden) process.stdout.write(label + ' (hidden): ')
    return (await terminal.question(hidden ? '' : label + ': ')).trim()
  } finally {
    terminal.close()
    if (hidden) process.stdout.write('\n')
  }
}

async function setting(name: string, label: string, hidden = true) {
  if (!process.stdout.isTTY) {
    console.error('Run the speech helper in an interactive terminal with no output redirection.')
    process.exit(1)
  }
  const value = await readValue(name, label, hidden)
  if (!value || /\s/.test(value)) {
    console.error('Enter your ' + label + ' or set ' + name + '.')
    process.exit(1)
  }
  return value
}

export const terminalKey = () => setting('OPENAI_API_KEY', 'OpenAI API key')

export async function configure(provider: Provider): Promise<Service> {
  switch (provider) {
    case 'openai': {
      const key = await terminalKey()
      return (input, signal) => 'action' in input
        ? synthesize(key, { voice: input.voice, rate: 0.9 }, signal)
        : synthesize(key, input, signal)
    }
    case 'google': {
      const project = await setting('GOOGLE_CLOUD_PROJECT', 'Google Cloud project ID', false)
      const token = await setting('GOOGLE_ACCESS_TOKEN', 'Google OAuth access token')
      return googleSpeech({ project, token })
    }
    case 'azure': {
      const region = await setting('AZURE_SPEECH_REGION', 'Azure Speech region ID', false)
      const key = await setting('AZURE_SPEECH_KEY', 'Azure Speech resource key')
      return azureSpeech({ region, key })
    }
  }
}
