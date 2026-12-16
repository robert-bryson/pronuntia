import { providerError } from '../audio/errors.ts'
import { maxBytes, proof, relayPort, type Operation, type Provider, type Result } from '../audio/cloud.ts'

type Delivery = { request: Operation; signal: AbortSignal; authorized(): Promise<boolean> }

// Pairing has no payload. Sending a name requires a fresh permission check.
export function relay(code: string, provider: Provider, delivery: Delivery | null,
  connect = () => new WebSocket('ws://127.0.0.1:' + relayPort + '/speech')) {
  return new Promise<Result | 'paired'>(resolve => {
    const signal = delivery?.signal
    if (signal?.aborted) return resolve({ error: 'setup' })
    const socket = connect()
    const timeout = setTimeout(fail, delivery ? 23000 : 3500)
    let stage: 'hello' | 'checking' | 'challenge' | 'response' | 'closed' = 'hello'
    let expected = ''
    function finish(result: Result | 'paired') {
      if (stage === 'closed') return
      stage = 'closed'
      clearTimeout(timeout)
      signal?.removeEventListener('abort', fail)
      socket.close()
      resolve(result)
    }
    function fail() { finish({ error: 'setup' }) }
    socket.onerror = socket.onclose = fail
    signal?.addEventListener('abort', fail, { once: true })
    socket.onmessage = async ({ data }) => {
      try {
        if (typeof data !== 'string') return fail()
        if (stage === 'hello') {
          if (!/^[a-f0-9-]{36}$/.test(data)) return fail()
          stage = 'checking'
          const challenge = crypto.randomUUID()
          const signature = await proof(code, 'client:' + provider + ':' + data)
          expected = await proof(code, 'server:' + provider + ':' + challenge)
          if (socket.readyState !== WebSocket.OPEN) return fail()
          stage = 'challenge'
          socket.send(JSON.stringify({ challenge, signature, provider }))
        } else if (stage === 'challenge') {
          if (data !== expected) return fail()
          if (!delivery) return finish('paired')
          stage = 'checking'
          if (!await delivery.authorized()) return finish({ error: 'consent' })
          if (delivery.signal.aborted || socket.readyState !== WebSocket.OPEN) return fail()
          stage = 'response'
          socket.send(JSON.stringify(delivery.request))
        } else if (stage === 'response') {
          if (data.length > maxBytes * 2) return fail()
          const result = JSON.parse(data)
          if (delivery && 'action' in delivery.request) {
            return finish(result.ready === true ? { ready: true } : { error: providerError(result.error) })
          }
          if (typeof result.pcm !== 'string') return finish({ error: providerError(result.error) })
          const { pcm, firstAudioMs } = result
          finish(Number.isInteger(firstAudioMs) && firstAudioMs >= 0 && firstAudioMs <= 20000
            ? { pcm, firstAudioMs } : { pcm })
        }
      } catch { fail() }
    }
  })
}
