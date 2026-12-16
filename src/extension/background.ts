import { validRequest, type Reply } from '../audio/openai.ts'
import { api, consent, firefox, permission } from './api.ts'
import { relay } from './relay.ts'

const { runtime } = api
// Only messages from our own top-frame iNaturalist content script are actionable.
function validSender(sender?: { id?: string; frameId?: number; url?: string }) {
  return sender?.id === runtime.id && sender.frameId === 0 &&
    /^https:\/\/(?:www\.)?inaturalist\.org\//.test(sender.url ?? '')
}

runtime.onMessage.addListener((message, sender, respond) => {
  if (!validSender(sender)) return false
  if (message === 'pronuntia:open-consent') {
    void runtime.openOptionsPage().then(() => respond(true), () => respond(false))
  } else if (message === 'pronuntia:check-consent') {
    void permission().then(respond, () => respond(false))
  } else return false
  return true
})

const active = new Set<AbortController>()
function stopAll() {
  for (const request of active) request.abort()
}
consent.onLeaveOpenAI(stopAll)
if (firefox) api.permissions.onRemoved.addListener(changes => {
  if (changes.data_collection?.includes('websiteContent')) {
    stopAll()
    void consent.useLocal().catch(() => {})
  }
})

async function generate(input: unknown, signal: AbortSignal): Promise<Reply> {
  if (!validRequest(input)) return { error: 'provider' }
  const pairing = await consent.activePairing()
  if (!pairing) return { error: 'setup' }
  if (!await permission() || signal.aborted) return { error: 'consent' }
  const { text, voice, rate } = input
  const reply = await relay(pairing.code, {
    request: { text, voice, rate }, signal,
    authorized: async () => (await consent.activePairing())?.id === pairing.id && await permission()
  })
  return reply === 'paired' ? { error: 'setup' } : reply
}

// One cancellable connection per gesture. Closing a panel also stops the helper.
runtime.onConnect.addListener(port => {
  if (port.name !== 'pronuntia:openai' || !validSender(port.sender)) return port.disconnect()
  const stop = new AbortController()
  let connected = true
  port.onDisconnect.addListener(() => { connected = false; stop.abort() })
  let used = false
  port.onMessage.addListener(message => {
    if (used) return
    used = true
    active.add(stop)
    void generate(message, stop.signal)
      .catch(() => ({ error: 'setup' }))
      .then(result => { if (connected) port.postMessage(stop.signal.aborted ? { error: 'consent' } : result) })
      .catch(() => stop.abort())
      .finally(() => active.delete(stop))
  })
})
