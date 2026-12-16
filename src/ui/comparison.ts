import { speechRate, type Speed } from '../audio/rate.ts'
import { cloudVoiceLabel, isProvider, providers } from '../audio/cloud.ts'
import type { State } from '../audio/controller.ts'
import { voiceLabel } from '../audio/speech.ts'
import { sampleNames, sampleText } from '../core/samples.ts'
import type { Playback } from '../core/resolve.ts'
import { engineNames } from '../platform/preferences.ts'
import type { Settings } from './settings.ts'
import { button, element, playbackTiming } from './controls.ts'

const samples: Playback[] = sampleNames.map(label => ({ label, text: sampleText(label), guided: false }))

// Only completed comparisons enter the table. Never collect page names or draft readings.
export function createComparison(settings: Settings, play: (item: Playback, event: MouseEvent) => void) {
  const details = element('details', '', 'comparisons')
  const picker = element('select')
  picker.setAttribute('aria-label', 'Sample name')
  for (const name of sampleNames) picker.append(element('option', name))
  let selected = samples[0]!
  const list = element('ul')
  const note = element('p')
  const summary = element('p')
  const rows = new Map<Playback, HTMLLIElement[]>()
  let trial: { sample: Playback; label: string } | undefined

  const start = button('Play sample', event => play(selected, event))
  function clear() {
    trial = undefined
    rows.clear()
    showRows()
  }
  const erase = button('Clear results', clear)
  const actions = element('div', '', 'row')
  actions.append(start, erase)
  details.append(element('summary', 'Compare voices'), note, picker, actions, summary, list)
  picker.onchange = event => {
    const item = samples[picker.selectedIndex]
    if (item && (event.isTrusted || settings.store.value.engine === 'local')) selected = item
    picker.value = selected.label
    showRows()
  }

  function showRows() {
    list.replaceChildren(...(rows.get(selected) ?? []))
    erase.disabled = !rows.size
    summary.textContent = rows.size + ' of ' + samples.length + ' names played · Results stay on this page.'
  }

  function render(pending: boolean) {
    start.disabled = pending
    const { engine } = settings.store.value
    note.textContent = pending ? 'Finish or cancel setup before you play a sample.' :
      'Use the same name with different voices. ' + (isProvider(engine)
        ? providers[engine].name + ' generates AI speech. Each new request can cost money.'
        : engine === 'remote' ? 'Your browser sends the sample to its voice provider.' : 'Playback stays local.')
  }

  function begin(item: Playback, speed: Speed) {
    trial = undefined
    if (!samples.includes(item)) return
    const current = settings.store.value
    const { engine } = current
    const voice = settings.voices().selected
    const name = isProvider(engine) ? cloudVoiceLabel(current[providers[engine].field]) : voice ? voiceLabel(voice) : 'Automatic'
    const label = engineNames[engine] + ' · ' + name + ' · ' + speechRate(speed).toFixed(2) + '×'
    trial = { sample: item, label }
  }

  function report(state: State) {
    if (!state.completed || !trial) return
    const { sample, label } = trial
    trial = undefined
    const row = element('li')
    const time = playbackTiming(state) || 'Start unavailable'
    const verdict = element('select')
    verdict.setAttribute('aria-label', 'Rate ' + label)
    for (const option of ['Rate this voice', 'Clear', 'Clipped ending', 'Wrong stress', 'Uncertain']) {
      verdict.append(element('option', option))
    }
    row.append(element('strong', label), element('span', time), verdict)
    rows.set(sample, [row, ...(rows.get(sample) ?? [])].slice(0, 6))
    showRows()
  }
  showRows()
  return { details, begin, report, render, clear }
}
