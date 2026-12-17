import { isProvider, providers, validRequest, type Provider, type Reply } from '../audio/cloud.ts'
import { api, consent, firefox, permission } from './api.ts'
import { authorized, exchange, inspectionPort, probe, type Inspection } from './connection.ts'
import { readPreferences } from '../platform/preferences.ts'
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
  } else if (changes.permissions?.includes('nativeMessaging')) {
    stopAll()
    cache.clear()
    void consent.selection().then(choice => choice.native && consent.useLocal()).catch(() => {})
  }
})

async function inspect(input: unknown, signal: AbortSignal): Promise<Inspection> {
  const { provider, action } = (input ?? {}) as Record<string, unknown>
  if (!isProvider(provider)) return { error: 'setup' }
  if (action === 'status') return probe(provider, signal)
  const current = await consent.activeConnection()
  const settings = await readPreferences(api.storage.local)
  if (action !== 'check' || current?.mode !== 'native' || current.provider !== provider ||
      settings?.engine !== provider || !await authorized(current)) return { error: 'consent' }
  const voice = settings[providers[provider].field]
  const result = await exchange(current, { action, voice }, signal)
  return await authorized(current) ? result : { error: 'consent' }
}

async function generate(provider: Provider, input: unknown, signal: AbortSignal, regularTab: boolean): Promise<Reply> {
  if (!validRequest(input, provider)) return { error: 'provider' }
  const generation = cache.generation
  const pairing = await consent.activeConnection()
  if (pairing?.provider !== provider) return { error: 'setup' }
  if (!await permission(pairing.mode === 'native') || signal.aborted) return { error: 'consent' }
  const { text, voice, rate, ipa } = input
  // Both the tab and storage must opt in. A concurrent edit invalidates either decision.
  const reuse = provider === 'openai' && regularTab && pairing.reuse && 'reuseAudio' in input && input.reuseAudio === true
  const key = [pairing.mode, pairing.id, pairing.mode === 'native' ? pairing.revision : ''].join('/')
  const entry = reuse && generation === cache.generation ? cache.lookup(key, input) : undefined
  const reply = await exchange(pairing, { text, voice, rate, ...(ipa && { ipa }) }, signal,
    () => entry?.cached && generation === cache.generation ? entry : undefined)
  if ('ready' in reply) return { error: 'setup' }
  if (pairing.mode === 'native') {
    if ('error' in reply) cache.clear()
    if (!await authorized(pairing)) return { error: 'consent' }
  }
  if (entry?.remember && 'pcm' in reply && !signal.aborted) entry.remember(reply.pcm)
  return reply
}

// One cancellable connection per gesture. Closing a panel also stops the helper.
runtime.onConnect.addListener(port => {
  const provider = port.name.startsWith('pronuntia:') && port.name.slice('pronuntia:'.length)
  const options = firefox && port.name === inspectionPort && port.sender?.id === runtime.id &&
    (port.sender.frameId === undefined || port.sender.frameId === 0) &&
    port.sender.url?.split('#')[0] === runtime.getURL('consent.html')
  if (!options && (!isProvider(provider) || !validSender(port.sender))) return port.disconnect()
  const stop = new AbortController()
  let connected = true
  port.onDisconnect.addListener(() => { connected = false; stop.abort() })
  let used = false
  port.onMessage.addListener(message => {
    if (used) return
    used = true
    active.add(stop)
    const work = options ? inspect(message, stop.signal) :
      generate(provider as Provider, message, stop.signal, port.sender?.tab?.incognito === false)
    void work
      .catch(() => ({ error: 'setup' }))
      .then(result => { if (connected) port.postMessage(stop.signal.aborted ? { error: 'consent' } : result) })
      .catch(() => stop.abort())
      .finally(() => active.delete(stop))
  })
})
