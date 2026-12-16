import { Controller } from '../../src/audio/controller.ts'
import { speechRate } from '../../src/audio/rate.ts'
import { speechPort, voiceId, voiceLabel } from '../../src/audio/speech.ts'
import { safeReference } from '../../src/core/reference.ts'
import { speechText } from '../../src/core/resolve.ts'
import { element } from '../../src/ui/controls.ts'
import { renderVoices } from '../../src/ui/voices.ts'
import type { listeningSamples } from './samples.ts'

declare const __SAMPLES__: ReturnType<typeof listeningSamples>
const samples = __SAMPLES__

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const picker = byId<HTMLSelectElement>('sample')
const voice = byId<HTMLSelectElement>('voice')
const rate = byId<HTMLSelectElement>('rate')
const proposal = byId<HTMLTextAreaElement>('proposal')
const system = byId<HTMLInputElement>('system')
const source = byId<HTMLInputElement>('source')
const effect = byId<HTMLSelectElement>('effect')
const verdict = byId<HTMLSelectElement>('verdict')
const notes = byId<HTMLTextAreaElement>('notes')
const progress = byId('progress')
const save = byId<HTMLButtonElement>('save')
const download = byId<HTMLButtonElement>('download')
const stop = byId<HTMLButtonElement>('stop')
const candidate = byId<HTMLButtonElement>('candidate')

type Side = 'a' | 'b'
type Pair = { voice: string; id: string; rate: number; a?: string; b?: string }
type TrialRequest = Readonly<{ side: Side; text: string; rate: number }>
const trials: ReturnType<typeof trial>[] = []
const edits = samples.map(s => s.proposed)
let pair: Pair | undefined
let active: TrialRequest | undefined
let preferred = ''
let selectedId: string | undefined
const sample = () => samples[picker.selectedIndex]!

function ready() {
  byId('a').toggleAttribute('data-done', !!pair?.a)
  byId('b').toggleAttribute('data-done', !!pair?.b)
  stop.disabled = !active
  candidate.disabled = !proposal.value.trim()
  const invalid = source.value && !safeReference(source.value)
  source.setCustomValidity(invalid ? 'Use a public HTTPS reference.' : '')
  save.disabled = !!active || !pair?.a || !pair.b || !system.value.trim() || !source.value ||
    !!invalid || !effect.value || !verdict.value || !notes.value.trim()
  byId('help').textContent = invalid ? 'Use a public HTTPS reference.' :
    'Finish both samples with one voice and speed. Complete all fields to add a row.'
}

const speech = speechPort(window, () => {
  controller.voicesChanged()
  renderVoice()
}, () => ({ engine: 'local', id: preferred }))

const controller = new Controller(speech, null, state => {
  const current = speech.lastVoice
  const request = active
  if (state.completed && current && request) {
    const id = voiceId(current)
    if (pair && (pair.id !== id || pair.rate !== request.rate)) {
      clearAssessment()
    }
    pair ??= { id, voice: voiceLabel(current), rate: request.rate }
    pair[request.side] = request.text
  }
  const detail = pair && state.completed ? ' · ' + pair.voice + ' · ' + pair.rate + '×' : ''
  const instruction = state.retry === 'ready' ? ' Press Play again.' : ''
  progress.textContent = (request ? request.side.toUpperCase() + ' · ' : '') + state.message + instruction + detail
  if (state.retry !== 'none' || state.completed) active = undefined
  ready()
})

function renderVoice() {
  const list = speech.voices()
  renderVoices(voice, list, preferred)
  const id = list.selected && voiceId(list.selected)
  if (list.missing) {
    preferred = ''
    resetPair('The selected voice is unavailable. Repeat both samples with Automatic.')
  } else if (selectedId && selectedId !== id) {
    resetPair('The voice changed. Repeat both samples.')
  }
  selectedId = id
}

function clearAssessment() {
  pair = undefined
  effect.value = verdict.value = notes.value = ''
}

function resetPair(message = 'Choose a sample to begin.') {
  controller.stop()
  active = undefined
  clearAssessment()
  progress.textContent = message
  ready()
}

function play(side: Side) {
  renderVoice()
  const text = side === 'a' ? sample().spelling : speechText(proposal.value)
  const speed = rate.value === 'slow' ? 'slow' : 'normal'
  active = { side, text, rate: speechRate(speed) }
  if (pair) delete pair[side]
  controller.play({ text }, speed)
}

const publishers = new Map([
  ['plants.ces.ncsu.edu', 'NC State'], ['plants.sdsu.edu', 'SDSU'], ['dam.assets.ohio.gov', 'Ohio DNR · PDF']
])

function loadSample() {
  const { common, spelling, convention, sources, guide, comparison } = sample()
  byId('common').textContent = common
  byId('spelling').textContent = spelling
  proposal.value = edits[picker.selectedIndex]!
  byId('guide').textContent = [convention.replaceAll('-', ' '), guide && 'Hint · ' + guide, comparison]
    .filter(Boolean).join('  /  ')
  const links = sources.filter(safeReference)
  source.value = links[0] ?? ''
  byId('sources').replaceChildren(...links.map(url => {
    const host = new URL(url).hostname
    const link = element('a', (publishers.get(host) ?? host) + ' ↗')
    link.href = url
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    return link
  }))
  if (!links.length) byId('sources').append(element('p', 'Supply a pronunciation source below.'))
  resetPair()
}

function trial(finished: Pair) {
  return {
    date: new Date().toISOString(), name: sample().name, convention: sample().convention,
    system: system.value.trim(), voice: finished.voice, voiceId: finished.id, rate: finished.rate, source: source.value,
    spelling: finished.a, proposal: finished.b, effect: effect.value, verdict: verdict.value, reason: notes.value.trim()
  }
}

function updateResults() {
  download.disabled = trials.length === 0
  byId('count').textContent = trials.length + (trials.length === 1 ? ' trial' : ' trials')
  const groups = new Map<string, { label: string; results: Map<string, string> }>()
  for (const row of trials) {
    const key = JSON.stringify([row.system, row.voiceId])
    const group = groups.get(key) ?? {
      label: [row.system, row.voice, row.voiceId].join(' · '), results: new Map<string, string>()
    }
    group.results.set(row.name, row.effect)
    groups.set(key, group)
  }
  byId('summary').replaceChildren(...Array.from(groups.values(), ({ label, results }) => {
    const counts = ['Improved', 'Same', 'Worse', 'Unclear'].map(outcome =>
      outcome + ' ' + [...results.values()].filter(result => result === outcome).length)
    return element('span', label + ' · Latest per name · ' + counts.join(' · ') + ' ')
  }))
}

for (const { name } of samples) picker.append(element('option', name))
picker.onchange = loadSample
voice.onchange = () => {
  preferred = voice.value
  resetPair()
  renderVoice()
}
rate.onchange = () => resetPair()
proposal.oninput = () => {
  edits[picker.selectedIndex] = proposal.value
  resetPair('Proposal changed. Play both samples again.')
}
for (const input of [system, source, effect, verdict, notes]) input.oninput = ready
byId('raw').onclick = () => play('a')
candidate.onclick = () => play('b')
stop.onclick = () => {
  controller.stop()
  active = undefined
  progress.textContent = 'Stopped'
  ready()
}
save.onclick = () => {
  ready()
  if (save.disabled || !pair) return
  const row = trial(pair)
  trials.push(row)
  byId('results').append(element('li', [row.name, row.voice, row.rate + '×', row.effect, row.verdict, row.reason].join(' · ')))
  updateResults()
  resetPair('Trial added. Export JSON to keep your results.')
}
download.onclick = () => {
  const data = new Blob([JSON.stringify(trials, null, 2) + '\n'], { type: 'application/json' })
  const link = element('a')
  link.download = 'pronuntia-trials.json'
  link.href = URL.createObjectURL(data)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
window.addEventListener('pagehide', event => {
  controller.stop()
  active = undefined
  ready()
  if (!event.persisted) speech.dispose()
})
loadSample()
renderVoice()
