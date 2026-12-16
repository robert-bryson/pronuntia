import { validRequest, type Reply } from '../audio/openai.ts'
import { engineKey } from '../platform/preferences.ts'
import { api, firefox, pairingKey, permission } from './api.ts'
import { relay } from './relay.ts'

const { runtime, storage } = api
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

if (firefox) api.permissions.onRemoved.addListener(changes => {
  if (changes.data_collection?.includes('websiteContent')) {
    // Recheck the native grant before each request even if saving fails.
    void storage.local.set({ [engineKey]: 'local' }).catch(() => {})
  }
})

async function generate(input: unknown, signal: AbortSignal): Promise<Reply> {
  if (!validRequest(input)) return { error: 'provider' }
  const code = (await storage.session.get([pairingKey]))[pairingKey]
  if (typeof code !== 'string') return { error: 'setup' }
  if (!await permission() || (await storage.local.get([engineKey]))[engineKey] !== 'openai') return { error: 'consent' }
  if (signal.aborted) return { error: 'setup' }
  const { text, voice, rate } = input
  const reply = await relay(code, { text, voice, rate }, signal)
  return reply === 'paired' ? { error: 'setup' } : reply
}

// One cancellable connection per gesture. Closing a panel also stops the helper.
runtime.onConnect.addListener(port => {
  if (port.name !== 'pronuntia:openai' || !validSender(port.sender)) return port.disconnect()
  const stop = new AbortController()
  port.onDisconnect.addListener(() => stop.abort())
  let used = false
  port.onMessage.addListener(message => {
    if (used) return
    used = true
    void generate(message, stop.signal)
      .catch(() => ({ error: 'setup' }))
      .then(result => { if (!stop.signal.aborted) port.postMessage(result) })
      .catch(() => stop.abort())
  })
})

storage.local.onChanged?.addListener(changes => {
  const change = changes[engineKey] as { newValue?: unknown } | undefined
  if (change && change.newValue !== 'openai') void storage.session.remove(pairingKey).catch(() => {})
})
