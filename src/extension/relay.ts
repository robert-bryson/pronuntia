import { maxBytes, proof, relayPort, type Request, type Reply } from '../audio/openai.ts'

export function relay(code: string, request: Request | null, signal?: AbortSignal,
  connect = () => new WebSocket('ws://127.0.0.1:' + relayPort + '/speech')) {
  return new Promise<Reply | 'paired'>(resolve => {
    const socket = connect()
    const timeout = setTimeout(fail, request ? 23000 : 3500)
    let stage: 'hello' | 'challenge' | 'response' | 'closed' = 'hello'
    let expected = ''
    function finish(result: Reply | 'paired') {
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
    if (signal?.aborted) return fail()
    socket.onmessage = async ({ data }) => {
      try {
        if (typeof data !== 'string') return fail()
        if (stage === 'hello') {
          if (!/^[a-f0-9-]{36}$/.test(data)) return fail()
          const challenge = crypto.randomUUID()
          const signature = await proof(code, 'client:' + data)
          expected = await proof(code, 'server:' + challenge)
          if (socket.readyState !== WebSocket.OPEN) return fail()
          stage = 'challenge'
          socket.send(JSON.stringify({ challenge, signature }))
        } else if (stage === 'challenge') {
          if (data !== expected) return fail()
          if (!request) return finish('paired')
          stage = 'response'
          socket.send(JSON.stringify(request))
        } else if (stage === 'response') {
          if (data.length > maxBytes * 2) return fail()
          const result = JSON.parse(data)
          if (typeof result.pcm === 'string') finish({ pcm: result.pcm })
          else finish({ error: result.error === 'quota' ? 'quota' : 'provider' })
        }
      } catch { fail() }
    }
  })
}
