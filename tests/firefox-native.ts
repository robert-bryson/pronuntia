// This entry point belongs only to the disposable Firefox test extension.
import { testIdentity } from '../src/extension/identity.ts'
import { nativeRequest, type NativePort } from '../src/extension/native.ts'
import { maxBytes, providers } from '../src/audio/cloud.ts'

declare const browser: { runtime: { connectNative(name: string): NativePort } }
declare const RESULT_URL: string

async function testHost() {
  const connect = (name: string) => browser.runtime.connectNative(name)
  const status = await nativeRequest(connect, 'azure', null, testIdentity.host)
  if (!('revision' in status)) return 'error' in status ? status.error : 'invalid-status'
  const result = await nativeRequest(connect, 'azure', {
    revision: status.revision, signal: new AbortController().signal, authorized: async () => true,
    request: { text: 'Eschscholzia californica', rate: 0.9, voice: providers.azure.voices[0] }
  }, testIdentity.host)
  if (!('pcm' in result)) return 'error' in result ? result.error : 'invalid-result'
  return atob(result.pcm) === String.fromCharCode(4).repeat(maxBytes) ? 'passed' : 'invalid-clip'
}
void testHost().catch(() => 'exception').then(value => fetch(RESULT_URL + value))
