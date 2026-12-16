import { cloudVoiceLabel, isProvider, providers, type Provider } from '../audio/cloud.ts'
import { cloudError } from '../audio/errors.ts'
import { englishVoices } from '../audio/speech.ts'
import { engineNames, readPreferences, type Engine } from '../platform/preferences.ts'
import { api, consent, firefox, permission } from './api.ts'
import { relay } from './relay.ts'

const allow = document.querySelector<HTMLButtonElement>('#allow')!
const local = document.querySelector<HTMLButtonElement>('#local')!
const pair = document.querySelector<HTMLButtonElement>('#pair')!
const check = document.querySelector<HTMLButtonElement>('#check')!
const testProvider = document.querySelector<HTMLButtonElement>('#test-provider')!
const selector = document.querySelector<HTMLSelectElement>('#provider')!
const code = document.querySelector<HTMLInputElement>('#code')!
const result = document.getElementById('result')!
document.getElementById('browser-remote')!.hidden = !firefox
document.getElementById('firefox')!.hidden = !firefox
let supported = false
let selected: Provider = 'openai'

function status(text: string, error = false) {
  result.toggleAttribute('data-error', error)
  result.textContent = text
}

function select(provider: Provider) {
  selected = provider
  selector.value = provider
  code.value = ''
  const credentials = {
    openai: 'Enter your OpenAI API key at the hidden prompt.',
    google: 'Enter your Google Cloud project ID and OAuth access token. Restart the helper with a new token when it expires.',
    azure: 'Enter your Azure Speech region ID (for example, westus2) and the key for that resource.'
  }
  document.getElementById('command')!.textContent = 'node pronuntia-speech.mjs ' + provider
  document.getElementById('source')!.textContent = 'From the source folder, run npm run speech -- ' + provider + '.'
  document.getElementById('credentials')!.textContent = credentials[provider] +
    ' Keep credentials in the terminal. Paste only the temporary pairing code below.'
  pair.textContent = 'Pair and use ' + providers[provider].name
  status('Pair the helper to switch engines. You can check an existing connection below.')
}

function updateVoices() {
  if (!firefox) return
  const { hasRemote } = englishVoices(window.speechSynthesis)
  document.getElementById('missing')!.hidden = hasRemote
  allow.disabled = pair.disabled || !hasRemote
}

if (firefox) window.speechSynthesis?.addEventListener('voiceschanged', updateVoices)

function busy(working: boolean) {
  pair.disabled = working || !supported
  check.disabled = testProvider.disabled = selector.disabled = pair.disabled
  updateVoices()
  local.disabled = working
}

async function setup() {
  for (const [id, provider] of Object.entries(providers)) selector.add(new Option(provider.name, id))
  try {
    const target = location.hash.slice(1)
    const previous = await consent.selection()
    select(isProvider(target) ? target : isProvider(previous.engine) ? previous.engine : 'openai')
    if (firefox && !(await api.permissions.getAll()).data_collection) {
      status('Remote speech needs Firefox 140 or later on desktop. Local speech is available.', true)
      return
    }
    supported = true
    busy(false)
    if (previous.engine === selected) status(providers[selected].name + ' is selected. Check the helper to verify pairing.')
  } catch {
    status('Could not check settings or permissions. Remote speech is unavailable.', true)
  }
}

async function choose(engine: Engine) {
  if (engine === 'remote' && (!firefox || !englishVoices(window.speechSynthesis).hasRemote)) return updateVoices()
  if (isProvider(engine) && !code.reportValidity()) return
  const token = isProvider(engine) ? code.value : undefined
  code.value = ''
  busy(true)
  try {
    if (engine === 'local') {
      await consent.useLocal()
    } else {
      // Start the permission request within the native click, before any await.
      const [previous, granted] = await Promise.all([
        consent.selection(), !firefox || api.permissions.request({ data_collection: ['websiteContent'] })
      ])
      if (!granted) return status('Permission denied. Your engine selection did not change.', true)
      if (token && isProvider(engine)) {
        status('Checking the local helper…')
        if (await relay(token, engine, null) !== 'paired') {
          return status('Could not pair. Start the 0.7 helper with ' + engine + ' enabled and copy its current code.', true)
        }
      }
      if (!await permission() || !await consent.commit(previous, engine, token)) {
        return status('Settings or permissions changed during setup. Check your selection and try again.', true)
      }
    }
    status(engineNames[engine] + ' selected. Return to iNaturalist and choose Replay.')
  } catch {
    status('Could not save your choice. Check extension permissions and try again.', true)
  } finally { busy(false) }
}

async function verify(provider: Provider, online: boolean) {
  busy(true)
  try {
    const active = await consent.activePairing()
    if (active?.provider !== provider) return status('Pair the helper first. Enter its current code above.', true)
    if (!await permission()) return status('Website content permission is off. Pair again to request it.', true)
    const current = async () => (await consent.activePairing())?.id === active.id && await permission()
    const name = providers[provider].name
    const settings = await readPreferences(api.storage.local)
    if (settings?.engine !== provider) return status('Check the saved engine and try again.', true)
    const voice = settings[providers[provider].field]
    status(online ? 'Checking ' + name + '…' : 'Checking the local helper…')
    const reply = await relay(active.code, provider, online ? {
      request: { action: 'check', voice }, signal: new AbortController().signal, authorized: current
    } : null)
    if (!await current()) return status('The pairing or permission changed. Check your engine selection.', true)
    if (reply === 'paired') return status('The helper is connected. Use Check provider to test your account.')
    if ('ready' in reply) return status(name + ' accepted the check for ' + cloudVoiceLabel(voice) + '. No audio requested.')
    status(cloudError(provider, 'error' in reply ? reply.error : 'protocol'), true)
  } catch {
    status('Could not check this pairing. Check your extension permissions.', true)
  } finally { busy(false) }
}

selector.onchange = () => { if (isProvider(selector.value)) select(selector.value) }
check.onclick = event => { if (event.isTrusted) return verify(selected, false) }
testProvider.onclick = event => { if (event.isTrusted) return verify(selected, true) }
pair.onclick = event => { if (event.isTrusted) void choose(selected) }
allow.onclick = event => { if (event.isTrusted) void choose('remote') }
local.onclick = event => { if (event.isTrusted) void choose('local') }
void setup()
