import { cloudVoiceLabel, isProvider, providers, type Provider } from '../audio/cloud.ts'
import { cloudError } from '../audio/errors.ts'
import { englishVoices } from '../audio/speech.ts'
import { engineNames, type Engine } from '../platform/preferences.ts'
import { api, consent, firefox, permission } from './api.ts'
import { relay } from './relay.ts'
import { authorized, inspectionPort, onMac, type Inspection } from './connection.ts'

const allow = document.querySelector<HTMLButtonElement>('#allow')!
const local = document.querySelector<HTMLButtonElement>('#local')!
const pair = document.querySelector<HTMLButtonElement>('#pair')!
const check = document.querySelector<HTMLButtonElement>('#check')!
const testProvider = document.querySelector<HTMLButtonElement>('#test-provider')!
const selector = document.querySelector<HTMLSelectElement>('#provider')!
const mode = document.querySelector<HTMLSelectElement>('#connection')!
const useMac = document.querySelector<HTMLButtonElement>('#use-mac')!
let offerMac = false
const native = () => offerMac && mode.value === 'native'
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
  document.getElementById('terminal')!.hidden = native()
  document.getElementById('mac')!.hidden = !native()
  check.textContent = native() ? 'Check companion' : 'Check helper'
  document.getElementById('check-note')!.textContent = check.textContent +
    ' tests the local connection. Check provider contacts the service. Neither sends a name or requests audio.'
  if (native()) {
    document.getElementById('disclosure')!.textContent = 'Allow Firefox to communicate with the app and send the text you play to ' +
      providers[provider].name + '. A permanent installation remembers your choice. Firefox removes temporary extensions on restart. Charges may apply.'
    return status('Select Use Mac companion to confirm this provider. You can check an existing connection below.')
  }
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
  mode.disabled = useMac.disabled = pair.disabled || !offerMac
  check.disabled = testProvider.disabled = selector.disabled = pair.disabled
  updateVoices()
  local.disabled = working
}

async function setup() {
  for (const [id, provider] of Object.entries(providers)) selector.add(new Option(provider.name, id))
  try {
    const target = location.hash.slice(1)
    const previous = await consent.selection()
    offerMac = await onMac()
    document.getElementById('connection-choice')!.hidden = !offerMac
    mode.value = offerMac && (previous.native || !isProvider(previous.engine)) ? 'native' : 'manual'
    select(isProvider(target) ? target : isProvider(previous.engine) ? previous.engine : 'openai')
    if (firefox && !(await api.permissions.getAll()).data_collection) {
      status('Remote speech needs Firefox 140 or later on desktop. Local speech is available.', true)
      return
    }
    supported = true
    busy(false)
    if (previous.engine === selected) status(providers[selected].name + ' is selected. ' + check.textContent + ' to verify the connection.')
  } catch {
    status('Could not check settings or permissions. Remote speech is unavailable.', true)
  }
}

function inspect(provider: Provider, action: 'status' | 'check', selectionId?: string): Promise<Inspection> {
  return new Promise(resolve => {
    const port = api.runtime.connect!({ name: inspectionPort })
    port.onDisconnect.addListener(() => resolve({ error: 'companion' }))
    port.onMessage.addListener(message => {
      resolve(message as Inspection)
      port.disconnect()
    })
    port.postMessage({ action, provider, selectionId })
  })
}

async function choose(engine: Engine, mac = false) {
  if (engine === 'remote' && (!firefox || !englishVoices(window.speechSynthesis).hasRemote)) return updateVoices()
  if (isProvider(engine) && !mac && !code.reportValidity()) return
  const token = isProvider(engine) && !mac ? code.value : undefined
  code.value = ''
  busy(true)
  try {
    if (engine === 'local') {
      await consent.useLocal()
    } else {
      // Start the permission request within the native click, before any await.
      const [previous, granted] = await Promise.all([
        consent.selection(), !firefox || api.permissions.request({
          data_collection: ['websiteContent'], ...(mac && { permissions: ['nativeMessaging'] })
        })
      ])
      if (!granted) {
        await consent.refuse(previous)
        return status('Permission denied. Your engine selection did not change.', true)
      }
      let revision: string | undefined
      if (mac && isProvider(engine)) {
        if (!await permission(true)) return status('Allow native messaging and Website content in Firefox.', true)
        status('Checking the Mac companion…')
        const reply = await inspect(engine, 'status')
        if (!('revision' in reply)) return status(cloudError(engine, 'error' in reply ? reply.error : 'protocol'), true)
        revision = reply.revision
      } else if (token && isProvider(engine)) {
        status('Checking the local helper…')
        if (await relay(token, engine, null) !== 'paired') {
          return status('Could not pair. Start the terminal helper with ' + engine + ' enabled and copy its current code.', true)
        }
      }
      const saved = await permission(mac) && (revision && isProvider(engine)
        ? await consent.commitNative(previous, engine, revision) : await consent.commit(previous, engine, token))
      if (saved === 'unverified') {
        return status('The browser saved your choice. Reopen setup to verify which engine is active.', true)
      }
      if (!saved) {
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
    const active = await consent.activeConnection()
    const mac = native()
    if (active?.provider !== provider || active.mode !== mode.value) {
      return status(mac ? 'Select Use Mac companion for this provider first.' : 'Pair the helper first. Enter its current code above.', true)
    }
    if (!await permission(mac)) return status('Check the Firefox permissions and confirm your choice again.', true)
    const name = providers[provider].name
    status(online ? 'Checking ' + name + '…' : 'Checking the local connection…')
    const reply = online ? await inspect(provider, 'check', active.id) :
      active.mode === 'native' ? await inspect(provider, 'status') : await relay(active.code, provider, null)
    if (!await authorized(active)) return status('The pairing or permission changed. Check your engine selection.', true)
    if (reply === 'paired') return status('The helper is connected. Use Check provider to test your account.')
    if ('revision' in reply) {
      if (active.mode !== 'native' || reply.revision !== active.revision) return status(cloudError(provider, 'replaced'), true)
      return status('The Mac companion is connected. Use Check provider to test your account.')
    }
    if ('ready' in reply && 'voice' in reply && typeof reply.voice === 'string') {
      return status(name + ' accepted the check for ' + cloudVoiceLabel(reply.voice) + '. No audio requested.')
    }
    status(cloudError(provider, 'error' in reply ? reply.error : 'protocol'), true)
  } catch {
    status('Could not check this pairing. Check your extension permissions.', true)
  } finally { busy(false) }
}

selector.onchange = () => { if (isProvider(selector.value)) select(selector.value) }
mode.onchange = () => select(selected)
useMac.onclick = event => { if (event.isTrusted && native()) return choose(selected, true) }
check.onclick = event => { if (event.isTrusted) return verify(selected, false) }
testProvider.onclick = event => { if (event.isTrusted) return verify(selected, true) }
pair.onclick = event => { if (event.isTrusted && !native()) void choose(selected) }
allow.onclick = event => { if (event.isTrusted) void choose('remote') }
local.onclick = event => { if (event.isTrusted) void choose('local') }
void setup()
