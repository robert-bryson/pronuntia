import { randomBytes } from 'node:crypto'
import { providers, type Provider, type Service } from '../../src/audio/cloud.ts'
import { configure, requestedProviders } from './terminal.ts'
import { serve } from './server.ts'

const selected = requestedProviders(process.argv.slice(2))
const services: Partial<Record<Provider, Service>> = {}
for (const provider of selected) services[provider] = await configure(provider)
const code = randomBytes(18).toString('base64url')
const server = serve(code, services)
server.on('error', () => {
  console.error('Could not start the local speech helper. Check for another running copy.')
  process.exitCode = 1
})
server.on('listening', () => {
  console.log('Pronuntia · ' + selected.map(id => providers[id].name).join(' · ') + '\nPairing code: ' + code)
  console.log('Pair each provider in Pronuntia settings. Keep this terminal open. Press Ctrl+C to disconnect.')
})
