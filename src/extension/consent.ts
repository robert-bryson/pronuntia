import { englishVoices } from '../audio/speech.ts'
import { engineNames, type Engine } from '../platform/preferences.ts'
import { api, consent, firefox, permission } from './api.ts'
import { relay } from './relay.ts'

const allow = document.querySelector<HTMLButtonElement>('#allow')!
const local = document.querySelector<HTMLButtonElement>('#local')!
const pair = document.querySelector<HTMLButtonElement>('#pair')!
const check = document.querySelector<HTMLButtonElement>('#check')!
const code = document.querySelector<HTMLInputElement>('#code')!
const result = document.getElementById('result')!
const remote = document.getElementById('browser-remote')!
remote.hidden = !firefox
document.getElementById('firefox')!.hidden = !firefox
let supported = false

function updateVoices() {
  if (!firefox) return
  const { hasRemote } = englishVoices(window.speechSynthesis)
  document.getElementById('missing')!.hidden = hasRemote
  allow.disabled = pair.disabled || !hasRemote
}

if (firefox) window.speechSynthesis?.addEventListener('voiceschanged', updateVoices)

function busy(working: boolean) {
  pair.disabled = working || !supported
  check.disabled = pair.disabled
  updateVoices()
  local.disabled = working
}

async function setup() {
  try {
    if (firefox && !(await api.permissions.getAll()).data_collection) {
      result.textContent = 'Remote speech needs Firefox 140 or later on desktop. Local speech is available.'
      return
    }
    supported = true
    busy(false)
    result.textContent = 'Select an engine, then return to iNaturalist.'
  } catch {
    result.textContent = 'Could not check permissions. Remote speech is unavailable.'
  }
}

async function choose(engine: Engine) {
  if (engine === 'remote' && (!firefox || !englishVoices(window.speechSynthesis).hasRemote)) return updateVoices()
  if (engine === 'openai' && !code.reportValidity()) return
  const token = engine === 'openai' ? code.value : undefined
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
      if (!granted) {
        result.textContent = 'Permission denied. Your engine selection did not change.'
        return
      }
      if (token) {
        result.textContent = 'Checking the local helper…'
        if (await relay(token, null) !== 'paired') {
          result.textContent = 'Could not pair. Check that the helper is running and copy its current pairing code.'
          return
        }
      }
      if (!await permission() || !await consent.commit(previous, engine, token)) {
        result.textContent = 'Settings or permissions changed during setup. Check your selection and try again.'
        return
      }
    }
    result.textContent = engineNames[engine] + ' speech selected. Return to iNaturalist and choose Replay.'
  } catch {
    result.textContent = 'Could not save your choice. Check extension permissions and try again.'
  } finally { busy(false) }
}

check.onclick = async event => {
  if (!event.isTrusted) return
  busy(true)
  try {
    const active = await consent.activePairing()
    if (!active) result.textContent = 'Pair the helper first. Enter its current code above.'
    else if (!await permission()) result.textContent = 'Website content permission is off. Pair again to request it.'
    else {
      result.textContent = 'Checking the local helper…'
      const connected = await relay(active.code, null) === 'paired'
      if ((await consent.activePairing())?.id !== active.id || !await permission()) {
        result.textContent = 'The pairing or permission changed. Check your engine selection.'
        return
      }
      result.textContent = connected
        ? 'The helper is connected. This check does not test your OpenAI account.'
        : 'Could not verify the helper. Start it and pair again with the current code.'
    }
  } catch {
    result.textContent = 'Could not check this pairing. Check your extension permissions.'
  } finally { busy(false) }
}

pair.onclick = event => { if (event.isTrusted) void choose('openai') }
allow.onclick = event => { if (event.isTrusted) void choose('remote') }
local.onclick = event => { if (event.isTrusted) void choose('local') }
void setup()
