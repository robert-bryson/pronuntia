// A provider error can contain credentials, request text or other private data.
// Send only these categories through the relay and display our own messages.
export const providerMessages = {
  auth: 'OpenAI rejected the API key. Check the key and restart the helper.',
  access: 'Check that your OpenAI project has access to the Realtime model.',
  quota: 'Check your OpenAI balance and project spending limit.',
  busy: 'OpenAI rate limit reached. Wait before trying again.',
  network: 'Could not reach OpenAI. Check the helper computer’s internet connection.',
  rejected: 'OpenAI rejected the speech settings. Check the model, voice and speed.',
  audio: 'OpenAI returned incomplete or unusable audio. Try a shorter sample.',
  providerTimeout: 'OpenAI did not finish within 20 seconds. Check the connection before retrying.',
  service: 'The OpenAI service returned a server error. Try again later.',
  protocol: 'The helper could not read the OpenAI response. Update the helper and check your connection.',
  provider: 'OpenAI speech failed. Check the helper and API service status.'
}
export type ProviderError = keyof typeof providerMessages
export function providerError(reason: unknown): ProviderError {
  return typeof reason === 'string' && Object.hasOwn(providerMessages, reason) ? reason as ProviderError : 'provider'
}
