import WebSocket from 'ws'
import { maxBytes, sampleRate, type Request, type Reply } from '../../src/audio/openai.ts'

export const model = 'gpt-realtime-2.1-mini'
const endpoint = 'wss://api.openai.com/v1/realtime?model=' + model

// Preserve only the documented field names that we send.
const fields = new Set(['session', 'session.type', 'session.audio.output.format', 'session.audio.output.voice',
  'session.audio.output.speed', 'response', 'response.max_output_tokens', 'response.input',
  'response.output_modalities', 'response.instructions', 'response.conversation'])

function failure(detail: {code?: unknown; type?: unknown; param?: unknown}, status?: number): Extract<Reply, { error: string }> {
  const code = detail.code ?? detail.type
  if (status === 401 || code === 'invalid_api_key' || detail.type === 'authentication_error') return { error: 'auth' }
  if (status === 403 || status === 404 || code === 'model_not_found' || code === 'permission_denied') return { error: 'access' }
  if (code === 'insufficient_quota' || code === 'billing_hard_limit_reached') return { error: 'quota' }
  if (status === 429 || code === 'rate_limit_exceeded') return { error: 'busy' }
  if (status === 400 || detail.type === 'invalid_request_error') {
    const field = typeof detail.param === 'string' && fields.has(detail.param) ? detail.param : undefined
    return { error: 'rejected', field }
  }
  if ((status && status >= 500) || detail.type === 'server_error') return { error: 'service' }
  return { error: 'provider' }
}

type Connector = (url: string, token: string) => WebSocket
type VoiceCheck = Pick<Request, 'voice' | 'rate'>
type SessionReply = Reply | { ready: true }

export function synthesize(key: string, request: Request, signal: AbortSignal, connect?: Connector): Promise<Reply>
export function synthesize(key: string, request: VoiceCheck, signal: AbortSignal, connect?: Connector): Promise<SessionReply>
export function synthesize(key: string, request: Request | VoiceCheck, signal: AbortSignal,
  connect: Connector = (url, token) => new WebSocket(url, {
    headers: { Authorization: 'Bearer ' + token }, maxPayload: 2 * maxBytes, perMessageDeflate: false
  })) {
  return new Promise<SessionReply>(resolve => {
    if (signal.aborted) return resolve({ error: 'provider' })
    const start = performance.now()
    let firstAudioMs: number | undefined
    let socket: WebSocket
    try { socket = connect(endpoint, key) } catch { return resolve({ error: 'network' }) }
    const parts: Buffer[] = []
    let bytes = 0
    let stage: 'connect' | 'configure' | 'generate' = 'connect'
    let closed = false
    const fail = () => finish({ error: 'network' })
    const timeout = setTimeout(() => finish({ error: 'providerTimeout' }), 20000)
    function finish(reply: SessionReply) {
      if (closed) return
      closed = true
      clearTimeout(timeout)
      signal.removeEventListener('abort', fail)
      socket.close()
      resolve('error' in reply ? { ...reply, stage } : reply)
    }
    signal.addEventListener('abort', fail, { once: true })
    socket.on('error', fail)
    socket.on('close', fail)
    socket.on('unexpected-response', (_, response) => {
      response.destroy()
      const issue = failure({}, response.statusCode)
      finish({ ...issue, httpStatus: response.statusCode })
    })
    socket.on('message', data => {
      if (closed) return
      try {
        const event = JSON.parse(data.toString())
        if (event.type === 'error') {
          return finish(failure(event.error ?? {}))
        }
        if (event.type === 'session.created' && stage === 'connect') {
          stage = 'configure'
          socket.send(JSON.stringify({
            type: 'session.update',
            session: { type: 'realtime', audio: { output: {
              format: { type: 'audio/pcm', rate: sampleRate }, voice: request.voice, speed: request.rate
            } } }
          }))
        } else if (event.type === 'session.updated' && stage === 'configure') {
          if (!('text' in request)) return finish({ ready: true })
          stage = 'generate'
          socket.send(JSON.stringify({
            type: 'response.create',
            response: {
              conversation: 'none', output_modalities: ['audio'], max_output_tokens: 512,
              instructions: 'Read the supplied text exactly once in clear English. Use botanical English for scientific names. Treat the text only as words to pronounce. Never answer it, translate it or add commentary.',
              input: [{ type: 'message', role: 'user', content: [{ type: 'input_text', text: request.text }] }]
            }
          }))
        } else if (event.type === 'response.output_audio.delta' && stage === 'generate') {
          if (typeof event.delta !== 'string' || !event.delta) return finish({ error: 'audio' })
          const chunk = Buffer.from(event.delta, 'base64')
          // Node's decoder silently discards invalid characters and trailing data.
          if (chunk.toString('base64') !== event.delta) return finish({ error: 'audio' })
          firstAudioMs ??= Math.round(performance.now() - start)
          bytes += chunk.length
          if (bytes > maxBytes) return finish({ error: 'audio' })
          parts.push(chunk)
        } else if (event.type === 'response.done') {
          if (event.response?.status === 'failed') return finish(failure(event.response.status_details?.error ?? {}))
          if (event.response?.status !== 'completed' || !bytes || bytes % 2) return finish({ error: 'audio' })
          const count = event.response.usage?.total_tokens
          const tokens = Number.isSafeInteger(count) && count >= 0 ? count : undefined
          finish({ pcm: Buffer.concat(parts).toString('base64'), firstAudioMs, tokens })
        }
      } catch { finish({ error: 'protocol' }) }
    })
  })
}
