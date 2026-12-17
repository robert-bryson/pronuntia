import { maxBytes, type Provider, type Result, type Reply, type Operation } from '../audio/cloud.ts'
import { providerError } from '../audio/errors.ts'
import { decodeSpeech } from '../audio/pcm.ts'
import { identity } from './identity.ts'

export type NativePort = {
  onMessage: { addListener(receive: (message: unknown) => void): void }
  onDisconnect: { addListener(stop: () => void): void }
  postMessage(frame: unknown): void
  disconnect(): void
}

export const chunkBytes = 192 * 1024
export function validRevision(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value)
}
export type NativeStatus = { revision: string }
type Delivery = {
  signal: AbortSignal
  revision: string
  request: Operation
  authorized(): Promise<boolean>
  cached?: () => Reply | undefined
}

export function nativeRequest(connect: (name: string) => NativePort, provider: Provider, delivery: Delivery | null,
  host = identity.host, statusSignal?: AbortSignal): Promise<Result | NativeStatus> {
  return new Promise(resolve => {
    const signal = delivery?.signal ?? statusSignal
    if (signal?.aborted) return resolve({ error: 'consent' })
    const header = { v: 1, id: crypto.randomUUID(), provider }
    let port: NativePort
    let stage: 'status' | 'authorizing' | 'result' | 'closed' = 'status'
    const chunks: string[] = []
    let bytes = 0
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
        if (m.kind === 'chunk') {
          if (m.index !== chunks.length || typeof m.data !== 'string' || !m.data ||
              m.data.length > chunkBytes / 3 * 4 || bytes !== chunks.length * chunkBytes) return invalid()
          const data = atob(m.data)
          if (btoa(data) !== m.data || !data.length || data.length % 2 || bytes + data.length > maxBytes) return invalid()
          bytes += data.length
          chunks.push(m.data)
          return
        }
        if (m.kind !== 'end' || !bytes || m.bytes !== bytes) return invalid()
        const pcm = chunks.join('')
        try { decodeSpeech(pcm) } catch { return finish({ error: 'audio' }) }
        const ms = m.firstAudioMs
        finish(typeof ms === 'number' && Number.isInteger(ms) && ms >= 0 && ms <= 20000
          ? { pcm, firstAudioMs: ms } : { pcm })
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
