import { cloudVoiceLabel, isProvider, providers, type Provider } from '../audio/cloud.ts'
import { rateRange, speechRate } from '../audio/rate.ts'
import { voiceId, type VoiceList } from '../audio/speech.ts'
import { defaults, engineNames, type Engine, type Preferences, type PreferenceStore } from '../platform/preferences.ts'
import { button, element } from './controls.ts'
import { renderVoices } from './voices.ts'
import { createComparison } from './comparison.ts'
import type { Playback } from '../core/resolve.ts'

export type Settings = {
  store: PreferenceStore
  voices(): VoiceList
  recordings: boolean
  remoteAccess?: { firefox: boolean; open(provider?: Provider): Promise<void> }
}

export function createSettings(settings: Settings, preview: (event: MouseEvent) => void,
  compare: (item: Playback, event: MouseEvent) => void) {
  const { store, voices, recordings, remoteAccess } = settings
  const comparison = createComparison(settings, compare)
  const details = element('details')
  const notice = element('div', '', 'voice-notice')
  const message = element('div', '', 'settings-message')
  message.setAttribute('role', 'status')
  details.append(element('summary', 'Voice and speed'))
  let pending: Exclude<Engine, 'local'> | undefined
  let feedback = ''
  let previous = store.value.engine

  function save(event: Event, changes: Partial<Preferences>) {
    // A synthetic event from the page cannot grant consent or edit stored choices.
    if (!event.isTrusted && (store.persistent || changes.engine === 'remote' || store.value.engine !== 'local')) return render()
    feedback = ''
    pending = undefined
    store.save(changes)
    return true
  }

  function field(title: string, options: Record<string, string> = {}) {
    const label = element('label')
    const caption = document.createTextNode(title)
    const select = element('select')
    select.setAttribute('aria-label', title)
    for (const [value, text] of Object.entries(options)) {
      const option = element('option', text)
      option.value = value
      select.append(option)
    }
    label.append(caption, select)
    details.append(label)
    return { label, select, caption }
  }

  const { select: engine } = field('Speech engine', {
    local: 'Local · on this device', remote: 'Remote · browser voices',
    ...(remoteAccess ? { openai: 'OpenAI · your API key', google: providers.google.name, azure: providers.azure.name } : {})
  })
  const consent = element('div', '', 'consent')
  const explanation = element('div')
  explanation.id = 'remote-explanation'
  const allow = button('', async event => {
    if (!event.isTrusted) return
    const target = pending ?? store.value.engine
    if (pending === 'remote') {
      if (!voices().hasRemote) return render()
      if (!remoteAccess?.firefox) return save(event, { engine: 'remote' })
    } else if (!isProvider(target)) return
    if (!remoteAccess) return
    feedback = 'Finish setup in the extension tab, then return here.'
    render()
    try { await remoteAccess.open(isProvider(target) ? target : undefined) } catch {
      feedback = 'Could not open the extension settings. Try reloading the page.'
      render()
    }
  })
  allow.setAttribute('aria-describedby', explanation.id)
  const cancel = button('Cancel', () => { pending = undefined; feedback = ''; render(); engine.focus() })
  const actions = element('div', '', 'row')
  actions.append(allow, cancel)
  consent.append(explanation, actions)
  details.append(consent)
  engine.onchange = event => {
    if (!event.isTrusted) return render()
    if (engine.value === 'local') return save(event, { engine: 'local' })
    pending = engine.value === store.value.engine ? undefined : isProvider(engine.value) ? engine.value : 'remote'
    feedback = ''
    render()
  }

  const { select: voice, label: voiceLabel, caption: voiceCaption } = field('Local English voice')
  voice.onchange = event => {
    if (voice.value && !voices().choices.some(v => voiceId(v) === voice.value)) return render()
    save(event, store.value.engine === 'remote' ? { remoteVoice: voice.value } : { voice: voice.value })
  }
  const cloudVoices = remoteAccess ? Object.values(providers).map(provider => {
    const { label, select } = field(provider.name + ' voice',
      Object.fromEntries(provider.voices.map(id => [id, cloudVoiceLabel(id)])))
    select.onchange = event => save(event, { [provider.field]: select.value })
    return { provider, label, select }
  }) : []
  const reuse = element('input')
  reuse.type = 'checkbox'
  const cache = element('label', '', 'reuse')
  cache.append(reuse, 'Reuse OpenAI audio for up to 10 minutes')
  cache.append(element('small', 'Keep up to 12 clips in memory across tabs. Turn off to clear.'))
  reuse.onchange = event => save(event, { reuseAudio: reuse.checked })
  if (remoteAccess) details.append(cache)
  const { select: speed } = field('Default speed', { normal: 'Normal · 0.90×', slow: 'Slow · 0.62×', custom: 'Custom' })
  const custom = element('label', 'Speech rate ')
  const rateLabel = element('span')
  const slider = element('input')
  slider.type = 'range'
  slider.min = String(rateRange.min)
  slider.max = String(rateRange.max)
  slider.step = String(rateRange.step)
  slider.setAttribute('aria-label', 'Speech rate')
  function labelRate() {
    const text = slider.valueAsNumber.toFixed(2) + '×'
    rateLabel.textContent = text
    slider.setAttribute('aria-valuetext', text)
  }
  slider.oninput = labelRate
  slider.onchange = event => save(event, { speed: slider.valueAsNumber })
  custom.append(rateLabel, slider)
  details.append(custom)
  speed.onchange = event => save(event, { speed: speed.value === 'custom' ? slider.valueAsNumber :
    speed.value === 'slow' ? 'slow' : 'normal' })
  const playback = recordings ? field('Playback', { recording: 'Prefer recording', speech: 'Speech only' }).select : null
  if (playback) playback.onchange = event => save(event, { playback: playback.value === 'speech' ? 'speech' : 'recording' })
  const row = element('div', '', 'row')
  const sample = button('Preview voice', preview)
  row.append(sample, button('Reset', event => {
    if (save(event, defaults)) comparison.clear()
  }))
  details.append(row, message, comparison.details)

  function render() {
    const list = voices()
    const current = store.value
    if (previous !== current.engine) {
      previous = current.engine
      pending = undefined
      feedback = ''
    }
    const remote = current.engine === 'remote'
    const cloud = isProvider(current.engine) ? providers[current.engine] : undefined
    const target = pending ?? current.engine
    engine.value = target
    consent.hidden = !pending && !cloud
    if (consent.hidden) engine.removeAttribute('aria-describedby')
    else engine.setAttribute('aria-describedby', explanation.id)
    cancel.hidden = !pending
    allow.disabled = target === 'remote' && !list.hasRemote
    const service = isProvider(target) ? providers[target] : undefined
    allow.textContent = service ? service.name + ' setup' :
      remoteAccess?.firefox ? 'Continue in Firefox' : 'Allow remote voices'
    explanation.textContent = service
      ? service === cloud ? 'Open setup to check the connection or pair a new helper.'
        : service.name + ' receives the text you play and generates AI speech. API charges may apply. ' +
          engineNames[current.engine] + ' stays active until you pair the helper.'
      : !list.hasRemote ? 'This browser lists no remote English voices. Your current engine stays on.'
        : 'Your browser sends each name, practice word or preview to its speech provider. Your current engine stays on until you allow this.'
    const title = remote ? 'Remote English voice' : 'Local English voice'
    if (voice.getAttribute('aria-label') !== title) {
      voice.setAttribute('aria-label', title)
      voiceCaption.data = title
    }
    voiceLabel.hidden = !!cloud || !!pending
    renderVoices(voice, list, remote ? current.remoteVoice : current.voice)
    for (const { provider, label, select } of cloudVoices) {
      label.hidden = provider !== cloud || !!pending
      select.value = current[provider.field]
    }
    cache.hidden = current.engine !== 'openai' || !!pending
    reuse.checked = current.reuseAudio
    sample.disabled = !!pending
    comparison.render(!!pending)
    speed.value = typeof current.speed === 'number' ? 'custom' : current.speed
    custom.hidden = speed.value !== 'custom'
    slider.value = String(speechRate(current.speed))
    labelRate()
    if (playback) playback.value = current.playback
    notice.hidden = !remote && !cloud && !list.missing
    if (cloud) {
      notice.textContent = cloud.name + ' · AI-generated speech. API charges may apply.'
    } else if (remote) {
      notice.textContent = list.missing ? 'Saved remote voice unavailable. Choose another voice or Local.'
        : 'Remote speech · Your browser sends spoken text to its provider.'
    } else {
      notice.textContent = list.missing && list.automatic
        ? 'Saved voice unavailable. Using Automatic.'
        : 'Saved voice unavailable. Check your local English voices.'
    }
    message.textContent = feedback || store.message
  }
  details.ontoggle = () => {
    if (!details.open) { pending = undefined; feedback = '' }
    render()
  }
  return { details, notice, render, comparison }
}
