import { providers, type Provider } from './cloud.ts'

// The helper and UI never forward raw provider messages. They can contain secrets.
const messages = {
  companion: 'Open Pronuntia Companion and select Connect to Firefox. Then check the companion again.',
  interrupted: 'The Mac companion disconnected. Check it before retrying.',
  version: 'Update Pronuntia and the Mac companion to matching versions.',
  locked: 'Unlock your default keychain and allow Pronuntia Companion to use the saved item.',
  missing: 'Add this provider in Pronuntia Companion first.',
  replaced: 'The account or Mac connection changed. Select Use Mac companion in setup to confirm it.',
  nativeAuth: 'Open Pronuntia Companion and replace the credential or sign in again.',
  launcher: 'The companion could not verify Firefox. Check the installation and reconnect.',
  auth: 'Authentication failed.',
  access: 'Check account permissions, the service location and access to this voice.',
  voice: 'The selected voice is unavailable. Choose another voice for this provider.',
  quota: 'Check your balance and project spending limit.',
  busy: 'Rate limit reached. Wait before trying again.',
  network: 'Check your internet connection.',
  rejected: 'Check the speech settings, including voice and speed.',
  audio: 'Incomplete or unusable audio. Try a shorter sample.',
  providerTimeout: 'The request did not finish within 20 seconds. Check the connection before retrying.',
  service: 'The service returned a server error. Try again later.',
  protocol: 'Unexpected response. Check your connection and update both parts of Pronuntia.',
  provider: 'Speech failed. Check the connection and API service status.'
}
export type ProviderError = keyof typeof messages
export function providerError(reason: unknown): ProviderError {
  return typeof reason === 'string' && Object.hasOwn(messages, reason) ? reason as ProviderError : 'provider'
}
const auth = {
  openai: 'Check the API key and restart the helper.',
  google: 'Refresh the OAuth access token and restart the helper.',
  azure: 'Check the Speech resource key and region, then restart the helper.'
}
export function cloudError(provider: Provider, reason: unknown) {
  const name = providers[provider].name
  if (reason === 'setup') return name + ' is disconnected. Open setup under Voice and speed and check the connection.'
  if (reason === 'consent') return name + ' · Check the selected engine and permissions before trying again.'
  const code = providerError(reason)
  return name + ' · ' + messages[code] + (code === 'auth' ? ' ' + auth[provider] : '')
}
