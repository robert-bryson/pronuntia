import { voiceId, type VoiceList } from '../audio/speech.ts'
import { defaults, type Preferences, type PreferenceStore } from '../platform/preferences.ts'
import { button, element } from './controls.ts'
import { renderVoices } from './voices.ts'

export type Settings = {
  store: PreferenceStore
  voices(): VoiceList
  recordings: boolean
}

export function createSettings({ store, voices, recordings }: Settings, preview: () => void) {
  const details = element('details')
  const notice = element('div', '', 'voice-notice')
  const message = element('div', '', 'settings-message')
  message.setAttribute('role', 'status')
  details.append(element('summary', 'Voice and speed'))

  function save(event: Event, changes: Partial<Preferences>) {
    // The host page can dispatch synthetic events into the open shadow root.
    if (store.persistent && !event.isTrusted) return render()
    store.save({ ...store.value, ...changes })
  }

  function field(title: string, options: Record<string, string> = {}) {
    const label = element('label', title)
    const select = element('select')
    select.setAttribute('aria-label', title)
    for (const [value, text] of Object.entries(options)) {
      const option = element('option', text)
      option.value = value
      select.append(option)
    }
    label.append(select)
    details.append(label)
    return select
  }

  const voice = field('Local English voice')
  voice.onchange = event => {
    if (voice.value && !voices().local.some(v => voiceId(v) === voice.value)) return render()
    save(event, { voice: voice.value })
  }
  const speed = field('Default speed', { normal: 'Normal', slow: 'Slow' })
  speed.onchange = event => save(event, { speed: speed.value === 'slow' ? 'slow' : 'normal' })
  const playback = recordings ? field('Playback', { recording: 'Prefer recording', speech: 'Speech only' }) : null
  if (playback) playback.onchange = event => save(event, { playback: playback.value === 'speech' ? 'speech' : 'recording' })
  const row = element('div', '', 'row')
  row.append(button('Preview voice', preview), button('Reset', event => save(event, defaults)))
  details.append(row, message)

  function render() {
    const list = voices()
    const { voice: id, playback: mode, speed: rate } = store.value
    renderVoices(voice, list, id)
    speed.value = rate
    if (playback) playback.value = mode
    notice.hidden = !list.missing
    notice.textContent = list.missing && list.automatic
      ? 'Saved voice unavailable. Using Automatic.'
      : 'Saved voice unavailable. Check your local English voices.'
    message.textContent = store.message
  }
  details.ontoggle = () => { if (details.open) render() }
  return { details, notice, render }
}
