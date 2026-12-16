import { englishVoices } from '../audio/speech.ts'
import { engineKey, type Engine } from '../platform/preferences.ts'
import { api, firefox, pairingKey } from './api.ts'
import { relay } from './relay.ts'

const allow = document.querySelector<HTMLButtonElement>('#allow')!
const local = document.querySelector<HTMLButtonElement>('#local')!
const pair = document.querySelector<HTMLButtonElement>('#pair')!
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
  busy(true)
  try {
    // Firefox requires a native request directly from an extension page click.
    if (firefox && engine !== 'local' && !await api.permissions.request({ data_collection: ['websiteContent'] })) {
      result.textContent = 'Permission denied. Your engine selection did not change.'
      return
    }
    if (engine === 'openai') {
      const token = code.value.trim()
      code.value = ''
      result.textContent = 'Checking the local helper…'
      if (await relay(token, null) !== 'paired') {
        result.textContent = 'Could not pair. Check that the helper is running and copy its current pairing code.'
        return
      }
      await api.storage.session.set({ [pairingKey]: token })
    } else {
      await api.storage.session?.remove(pairingKey)
    }
    await api.storage.local.set({ [engineKey]: engine })
    const name = { local: 'Local', remote: 'Remote', openai: 'OpenAI' }[engine]
    result.textContent = name + ' speech selected. Return to iNaturalist and choose Replay.'
  } catch {
    result.textContent = 'Could not save your choice. Check extension permissions and try again.'
  } finally { busy(false) }
}

pair.onclick = event => { if (event.isTrusted) void choose('openai') }
allow.onclick = event => { if (event.isTrusted) void choose('remote') }
local.onclick = event => { if (event.isTrusted) void choose('local') }
void setup()
