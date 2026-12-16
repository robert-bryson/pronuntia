import { providers, type Provider } from './cloud.ts'

// The helper and UI never forward raw provider messages. They can contain secrets.
const messages = {
  auth: 'Authentication failed.',
  access: 'Check account permissions, the service location and access to this voice.',
  voice: 'The selected voice is unavailable. Choose another voice for this provider.',
  quota: 'Check your balance and project spending limit.',
  busy: 'Rate limit reached. Wait before trying again.',
  network: 'Check the helper computer’s internet connection.',
  rejected: 'Check the speech settings, including voice and speed.',
  audio: 'Incomplete or unusable audio. Try a shorter sample.',
  providerTimeout: 'The request did not finish within 20 seconds. Check the connection before retrying.',
  service: 'The service returned a server error. Try again later.',
  protocol: 'The helper could not read the response. Update the helper and check your connection.',
  provider: 'Speech failed. Check the helper and API service status.'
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
  if (reason === 'setup') return name + ' is disconnected. Start the helper and pair it under Voice and speed.'
  const code = providerError(reason)
  return name + ' · ' + messages[code] + (code === 'auth' ? ' ' + auth[provider] : '')
}
