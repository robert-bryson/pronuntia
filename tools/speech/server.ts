import { randomUUID, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import { WebSocketServer, WebSocket } from 'ws'
import { isProvider, proof, relayPort, validCheck, validRequest, type Provider, type Service } from '../../src/audio/cloud.ts'

export function serve(code: string, services: Partial<Record<Provider, Service>>, port = relayPort) {
  const server = new WebSocketServer({
    host: '127.0.0.1', port, path: '/speech', maxPayload: 4096, perMessageDeflate: false,
    verifyClient: ({ origin, req }: { origin: string; req: IncomingMessage }) => /^(?:chrome|moz)-extension:\/\/[a-z0-9-]+$/i.test(origin) &&
      req.headers.host === '127.0.0.1:' + req.socket.localPort && server.clients.size < 8
  })
  server.on('connection', socket => {
    const controller = new AbortController()
    const timeout = setTimeout(() => socket.terminate(), 24000)
    socket.on('error', () => socket.terminate())
    socket.on('close', () => { clearTimeout(timeout); controller.abort() })
    const nonce = randomUUID()
    socket.send(nonce)
    socket.once('message', async raw => {
      try {
        const { challenge, signature, provider } = JSON.parse(raw.toString())
        if (!isProvider(provider)) return socket.close(1008)
        const service = services[provider]
        if (typeof challenge !== 'string' || !/^[a-f0-9-]{36}$/.test(challenge) ||
          typeof signature !== 'string' || !/^[a-f0-9]{64}$/.test(signature) ||
          !service || !timingSafeEqual(Buffer.from(signature), Buffer.from(await proof(code, 'client:' + provider + ':' + nonce)))) {
          socket.close(1008)
          return
        }
        socket.once('message', async payload => {
          try {
            const input = JSON.parse(payload.toString())
            if (!validRequest(input, provider) && !validCheck(input, provider)) return socket.close(1008)
            const result = await service(input, controller.signal)
            if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(result))
            socket.close()
          } catch { socket.close(1011) }
        })
        socket.send(await proof(code, 'server:' + provider + ':' + challenge))
      } catch { socket.close(1008) }
    })
  })
  return server
}
