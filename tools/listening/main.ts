import { Controller, speechRate } from '../../src/audio/controller.ts'
import { speechPort, voiceId, voiceLabel } from '../../src/audio/speech.ts'
import { safeReference } from '../../src/core/reference.ts'
import { element } from '../../src/ui/controls.ts'
import { renderVoices } from '../../src/ui/voices.ts'
import { samples } from './samples.ts'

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
const trials: ReturnType<typeof trial>[] = []
const edits = samples.map(s => s.proposed)
let pair: Pair | undefined
let active: Side | undefined
let preferred = ''
const sample = () => samples[picker.selectedIndex]!
const slow = () => rate.value === 'slow'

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
}, () => preferred)

const controller = new Controller(speech, null, state => {
  const current = speech.lastVoice
  const side = active
  if (state.completed && current && side) {
    const id = voiceId(current)
    const rate = speechRate(slow())
    if (!pair || pair.id !== id || pair.rate !== rate) {
      pair = { id, voice: voiceLabel(current), rate }
    }
    pair[side] = side === 'a' ? sample().spelling : proposal.value.trim()
  }
  const detail = current && state.completed ? ' · ' + voiceLabel(current) + ' · ' + speechRate(slow()) + '×' : ''
  progress.textContent = (side ? side.toUpperCase() + ' · ' : '') + state.message.replace('Choose Retry.', 'Press Play again.') + detail
  if (state.retry !== 'none' || state.completed) active = undefined
  ready()
})

function renderVoice() {
  const list = speech.voices()
  renderVoices(voice, list, preferred)
  if (list.missing && list.automatic) {
    preferred = ''
    resetPair('The selected voice is unavailable. Repeat both samples with Automatic.')
  }
}

function resetPair(message = 'Choose a sample to begin.') {
  controller.stop()
  active = undefined
  pair = undefined
  progress.textContent = message
  effect.value = verdict.value = notes.value = ''
  ready()
}

function play(side: Side) {
  renderVoice()
  active = side
  if (pair) delete pair[side]
  controller.play({ text: side === 'a' ? sample().spelling : proposal.value.trim() }, slow())
}

const publishers = new Map([
  ['plants.ces.ncsu.edu', 'NC State'], ['plants.sdsu.edu', 'SDSU'], ['dam.assets.ohio.gov', 'Ohio DNR · PDF']
])

function loadSample() {
  const { common, spelling, convention, sources, guide, comparison } = sample()
  byId('common').textContent = common
  byId('spelling').textContent = spelling
  proposal.value = edits[picker.selectedIndex]!
  byId('guide').textContent = [convention.replaceAll('-', ' '), guide && 'Draft hint · ' + guide, comparison]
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
    system: system.value.trim(), voice: finished.voice, rate: finished.rate, source: source.value,
    spelling: finished.a, proposal: finished.b, effect: effect.value, verdict: verdict.value, reason: notes.value.trim()
  }
}

function updateResults() {
  download.disabled = trials.length === 0
  byId('count').textContent = trials.length + (trials.length === 1 ? ' trial' : ' trials')
  const groups = new Map<string, Map<string, string>>()
  for (const row of trials) {
    const key = row.system + ' · ' + row.voice
    if (!groups.has(key)) groups.set(key, new Map())
    groups.get(key)!.set(row.name, row.effect)
  }
  byId('summary').replaceChildren(...Array.from(groups, ([key, results]) => {
    const counts = ['Improved', 'Same', 'Worse', 'Unclear'].map(label =>
      label + ' ' + [...results.values()].filter(result => result === label).length)
    return element('span', key + ' · Latest per name · ' + counts.join(' · ') + ' ')
  }))
}

for (const { name } of samples) picker.append(element('option', name))
picker.onchange = loadSample
voice.onchange = () => { preferred = voice.value; resetPair() }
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
