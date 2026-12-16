import { randomBytes } from 'node:crypto'
import { terminalKey } from './terminal.ts'
import { serve } from './server.ts'
import { synthesize } from './realtime.ts'

const key = await terminalKey()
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
