import { maxBytes, type Provider, type Result, type Reply, type Delivery } from '../audio/cloud.ts'
import { providerError } from '../audio/errors.ts'
import { decodeSpeech } from '../audio/pcm.ts'
import { identity } from './identity.ts'
import { validRevision } from '../platform/consent.ts'

export type NativePort = {
  onMessage: { addListener(receive: (message: unknown) => void): void }
  onDisconnect: { addListener(stop: () => void): void }
  postMessage(frame: unknown): void
  disconnect(): void
}

export const chunkBytes = 192 * 1024
export type NativeStatus = { revision: string }
type NativeDelivery = Delivery & { revision: string }

// Each port owns its partial clip. Only the last chunk may be short, so the
// concatenated base64 has no internal padding. No partial output escapes.
function clipAssembler() {
  const chunks: string[] = []
  let bytes = 0
  return (m: Record<string, unknown>): Reply | undefined => {
    if (m.kind === 'chunk') {
      if (m.index !== chunks.length || typeof m.data !== 'string' || !m.data ||
          m.data.length > chunkBytes / 3 * 4 || bytes !== chunks.length * chunkBytes) return { error: 'protocol' }
      const data = atob(m.data)
      if (btoa(data) !== m.data || !data.length || data.length % 2 || bytes + data.length > maxBytes) return { error: 'protocol' }
      bytes += data.length
      chunks.push(m.data)
      return
    }
    if (m.kind !== 'end' || !bytes || m.bytes !== bytes) return { error: 'protocol' }
    const pcm = chunks.join('')
    try { decodeSpeech(pcm) } catch { return { error: 'audio' } }
    const ms = m.firstAudioMs
    return typeof ms === 'number' && Number.isInteger(ms) && ms >= 0 && ms <= 20000
      ? { pcm, firstAudioMs: ms } : { pcm }
  }
}

export function nativeRequest(connect: (name: string) => NativePort, provider: Provider, delivery: NativeDelivery | null,
  host = identity.host, statusSignal?: AbortSignal): Promise<Result | NativeStatus> {
  return new Promise(resolve => {
    const signal = delivery?.signal ?? statusSignal
    if (signal?.aborted) return resolve({ error: 'consent' })
    const header = { v: 1, id: crypto.randomUUID(), provider }
    let port: NativePort
    let stage: 'status' | 'authorizing' | 'result' | 'closed' = 'status'
    const append = clipAssembler()
    const timeout = setTimeout(() => finish({ error: 'providerTimeout' }), delivery ? 23000 : 4500)
    function finish(reply: Result | NativeStatus) {
      if (stage === 'closed') return
      stage = 'closed'
      clearTimeout(timeout)
      signal?.removeEventListener('abort', cancel)
      try { port?.disconnect() } catch { /* Already disconnected. */ }
      resolve(reply)
    }
    function cancel() { finish({ error: 'consent' }) }
    function invalid() { finish({ error: 'protocol' }) }
    function disconnected() { finish({ error: stage === 'status' ? 'companion' : 'interrupted' }) }

    async function receive(value: unknown) {
      if (stage === 'closed') return
      try {
        if (!value || typeof value !== 'object') return invalid()
        const m = value as Record<string, unknown>
        if (m.v !== header.v) return finish({ error: 'version' })
        if (m.id !== header.id || m.provider !== provider) return invalid()
        if (m.kind === 'error') {
          const error = providerError(m.error)
          return finish({ error: error === 'auth' ? 'nativeAuth' : error })
        }
        if (stage === 'status') {
          if (m.kind !== 'status' || !validRevision(m.revision)) return invalid()
          if (!delivery) return finish({ revision: m.revision })
          if (delivery.revision !== m.revision) return finish({ error: 'replaced' })
          stage = 'authorizing'
          if (!await delivery.authorized() || signal?.aborted) return cancel()
          if (stageClosed()) return
          const hit = delivery.cached?.()
          if (hit) return finish(hit)
          stage = 'result'
          port.postMessage({ ...header, kind: 'request', revision: m.revision, request: delivery.request })
          return
        }
        if (!delivery || stage !== 'result') return invalid()
        if ('action' in delivery.request) {
          return m.kind === 'ready' ? finish({ ready: true }) : invalid()
        }
        const reply = append(m)
        if (reply) finish(reply)
      } catch { invalid() }
    }
    // Other port events can close the request during the permission check.
    function stageClosed() { return stage === 'closed' }
    try {
      port = connect(host)
      port.onDisconnect.addListener(disconnected)
      port.onMessage.addListener(receive)
      signal?.addEventListener('abort', cancel, { once: true })
      port.postMessage({ ...header, kind: 'status' })
    } catch { disconnected() }
  })
}
