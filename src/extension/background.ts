import { isProvider, validRequest, type Provider, type Reply } from '../audio/cloud.ts'
import { api, consent, firefox, permission } from './api.ts'
import { relay } from './relay.ts'
import { speechCache } from './cache.ts'

const { runtime } = api
// Only messages from our own top-frame iNaturalist content script are actionable.
function validSender(sender?: { id?: string; frameId?: number; url?: string }) {
  return sender?.id === runtime.id && sender.frameId === 0 &&
    /^https:\/\/(?:www\.)?inaturalist\.org\//.test(sender.url ?? '')
}

runtime.onMessage.addListener((message, sender, respond) => {
  if (!validSender(sender)) return false
  const setup = 'pronuntia:setup:'
  const provider = typeof message === 'string' && message.startsWith(setup) && message.slice(setup.length)
  if (isProvider(provider)) {
    const url = runtime.getURL('consent.html#' + provider)
    void api.tabs.create({ url }).then(() => respond(true), () => respond(false))
  } else if (message === 'pronuntia:open-consent') {
    void runtime.openOptionsPage().then(() => respond(true), () => respond(false))
  } else if (message === 'pronuntia:check-consent') {
    void permission().then(respond, () => respond(false))
  } else return false
  return true
})

const active = new Set<AbortController>()
const cache = speechCache()
function stopAll() {
  for (const request of active) request.abort()
}
consent.onPairingChange(stopAll, cache.clear)
if (firefox) api.permissions.onRemoved.addListener(changes => {
  if (changes.data_collection?.includes('websiteContent')) {
    stopAll()
    cache.clear()
    void consent.useLocal().catch(() => {})
  }
})

async function generate(provider: Provider, input: unknown, signal: AbortSignal, regularTab: boolean): Promise<Reply> {
  if (!validRequest(input, provider)) return { error: 'provider' }
  const generation = cache.generation
  const pairing = await consent.activePairing()
  if (pairing?.provider !== provider) return { error: 'setup' }
  if (!await permission() || signal.aborted) return { error: 'consent' }
  const { text, voice, rate, ipa } = input
  // Both the tab and storage must opt in. A concurrent edit invalidates either decision.
  const reuse = provider === 'openai' && regularTab && pairing.reuse && 'reuseAudio' in input && input.reuseAudio === true
  const entry = reuse && generation === cache.generation ? cache.lookup(pairing.id, input) : undefined
  if (entry?.cached) return entry
  const reply = await relay(pairing.code, provider, {
    request: { text, voice, rate, ...(ipa && { ipa }) }, signal,
    authorized: async () => {
      const active = await consent.activePairing()
      return active?.id === pairing.id && active.provider === provider && await permission()
    }
  })
  if (reply === 'paired' || 'ready' in reply) return { error: 'setup' }
  if (entry && 'pcm' in reply && !signal.aborted) entry.remember(reply.pcm)
  return reply
}

// One cancellable connection per gesture. Closing a panel also stops the helper.
runtime.onConnect.addListener(port => {
  const provider = port.name.startsWith('pronuntia:') && port.name.slice('pronuntia:'.length)
  if (!isProvider(provider) || !validSender(port.sender)) return port.disconnect()
  const stop = new AbortController()
  let connected = true
  port.onDisconnect.addListener(() => { connected = false; stop.abort() })
  let used = false
  port.onMessage.addListener(message => {
    if (used) return
    used = true
    active.add(stop)
    void generate(provider, message, stop.signal, port.sender?.tab?.incognito === false)
      .catch(() => ({ error: 'setup' }))
      .then(result => { if (connected) port.postMessage(stop.signal.aborted ? { error: 'consent' } : result) })
      .catch(() => stop.abort())
      .finally(() => active.delete(stop))
  })
})
