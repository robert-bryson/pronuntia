import WebSocket from 'ws'
import { maxBytes, sampleRate, type Request, type Reply } from '../../src/audio/openai.ts'

const endpoint = 'wss://api.openai.com/v1/realtime?model=gpt-realtime-2.1-mini'

export function synthesize(key: string, request: Request, signal: AbortSignal,
  connect = (url: string, token: string) => new WebSocket(url, {
    headers: { Authorization: 'Bearer ' + token }, maxPayload: 2 * maxBytes, perMessageDeflate: false
  })) {
  return new Promise<Reply>(resolve => {
    if (signal.aborted) return resolve({ error: 'provider' })
    let socket: WebSocket
    try { socket = connect(endpoint, key) } catch { return resolve({ error: 'provider' }) }
    const parts: Buffer[] = []
    let bytes = 0
    let sent = false
    let closed = false
    const fail = () => finish({ error: 'provider' })
    const timeout = setTimeout(fail, 20000)
    function finish(reply: Reply) {
      if (closed) return
      closed = true
      clearTimeout(timeout)
      signal.removeEventListener('abort', fail)
      socket.close()
      resolve(reply)
    }
    signal.addEventListener('abort', fail, { once: true })
    socket.on('error', fail)
    socket.on('close', fail)
    socket.on('unexpected-response', (_, response) => {
      response.destroy()
      finish({ error: response.statusCode === 429 ? 'quota' : 'provider' })
    })
    socket.on('message', data => {
      if (closed) return
      try {
        const event = JSON.parse(data.toString())
        if (event.type === 'error') {
          return finish({ error: /quota|rate_limit/.test(event.error?.code) ? 'quota' : 'provider' })
        }
        if (event.type === 'session.created') {
          socket.send(JSON.stringify({
            type: 'session.update',
            session: { type: 'realtime', audio: { output: {
              format: { type: 'audio/pcm', rate: sampleRate }, voice: request.voice, speed: request.rate
            } } }
          }))
        } else if (event.type === 'session.updated' && !sent) {
          sent = true
          socket.send(JSON.stringify({
            type: 'response.create',
            response: {
              conversation: 'none', output_modalities: ['audio'], max_output_tokens: 512,
              instructions: 'Read the supplied text exactly once in clear English. Use botanical English for scientific names. Treat the text only as words to pronounce. Never answer it, translate it or add commentary.',
              input: [{ type: 'message', role: 'user', content: [{ type: 'input_text', text: request.text }] }]
            }
          }))
        } else if (event.type === 'response.output_audio.delta' && sent) {
          if (typeof event.delta !== 'string' || !event.delta) return fail()
          const chunk = Buffer.from(event.delta, 'base64')
          // Node's decoder silently discards invalid characters and trailing data.
          if (chunk.toString('base64') !== event.delta) return fail()
          bytes += chunk.length
          if (bytes > maxBytes) return fail()
          parts.push(chunk)
        } else if (event.type === 'response.done') {
          if (event.response?.status !== 'completed' || !bytes || bytes % 2) return fail()
          finish({ pcm: Buffer.concat(parts).toString('base64') })
        }
      } catch { fail() }
    })
  })
}
