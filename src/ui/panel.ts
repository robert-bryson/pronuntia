import type { State } from '../audio/controller.ts'
import { presets, speechRate, type Speed } from '../audio/rate.ts'
import { practiceWords, type Decision, type Playback } from '../core/resolve.ts'
import { button, element, icon, panelId, playbackTiming } from './controls.ts'
import { collapseEmptyBodyCarets, listenForEscape } from './keyboard.ts'
import { createSettings, type Settings } from './settings.ts'
import { engineNames } from '../platform/preferences.ts'
import { panelStyles, speakerStyles } from './styles.ts'

function reference(title: string, url: string) {
  const link = element('a', title)
  link.href = url
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  return link
}

type Actions = {
  settings: Settings
  canPlay(event: Event): boolean
  play(item: Playback, speed: Speed): void
  choose(variant: string, event: Event): void
  getSpeaker(): HTMLButtonElement | undefined
  close(restoreFocus: boolean): void
}

export function createPanel(actions: Actions) {
  const style = element('style', speakerStyles)
  document.head.append(style)
  const host = element('div')
  host.id = panelId
  host.lang = 'en'
  host.dir = 'ltr'
  host.setAttribute('role', 'region')
  host.setAttribute('aria-label', 'Pronunciation')
  host.hidden = true
  const shadow = host.attachShadow({ mode: 'open' })
  const header = element('header')
  const eyebrow = element('div', 'Pronunciation', 'eyebrow')
  eyebrow.prepend(icon('speaker'))
  const close = button('Close', e => actions.close(e.detail === 0))
  close.className = 'close'
  close.setAttribute('aria-label', 'Close')
  close.prepend(icon('close'))
  header.append(eyebrow, close)

  let plan: Decision
  let last: Playback
  let retryRequest: { item: Playback; speed: Speed } | undefined
  let speed: Speed = 'normal'
  function play(item: Playback, event: Event, slower = false) {
    if (!actions.canPlay(event) || host.hidden) return
    last = item
    const selected = actions.settings.store.value.speed
    speed = slower && speechRate(selected) > presets.slow ? 'slow' : selected
    for (const child of words.children) {
      child.toggleAttribute('data-current', child.textContent === item.label && item !== plan)
    }
    settings.comparison.begin(item, speed)
    actions.play(item, speed)
  }

  const section = element('section')
  const title = element('h2')
  const hint = element('div', '', 'hint')
  const status = element('div')
  status.setAttribute('role', 'status')
  status.setAttribute('aria-live', 'polite')
  status.setAttribute('aria-atomic', 'true')
  const variants = element('select')
  variants.setAttribute('aria-label', 'Reading')
  variants.addEventListener('change', event => {
    if (host.hidden) return
    if (actions.canPlay(event)) actions.choose(variants.value, event)
    else variants.value = plan.reading?.id ?? ''
  })
  const links = element('div', '', 'links')
  const row = element('div', '', 'row actions')
  const replay = button('Replay', event => play(plan, event))
  replay.className = 'primary'
  replay.prepend(icon('replay'))
  const slower = button('Slower', event => play(plan, event, true))
  slower.prepend(icon('slow'))
  const retry = button('Retry', event => {
    if (!retryRequest || !actions.canPlay(event) || host.hidden) return
    settings.comparison.begin(retryRequest.item, retryRequest.speed)
    actions.play(retryRequest.item, retryRequest.speed)
  })
  retry.hidden = true
  row.append(replay, slower, retry)
  const practice = element('div', '', 'practice')
  const words = element('div', '', 'row')
  practice.append(element('div', 'Practice by word', 'caption'), words)
  const preview: Playback = { label: 'Voice preview', text: 'California poppy.', guided: false }
  const settings = createSettings(actions.settings, event => play(preview, event), play)
  section.append(title, variants, hint, status, settings.notice, links, row, practice, settings.details)
  shadow.append(element('style', panelStyles), header, section)
  document.body.append(host)

  const stopListening = listenForEscape(host, actions.getSpeaker, () => actions.close(true))

  // Keep source links and their keyboard focus across playback state changes.
  const credit = element('span')
  function showSources(reading: Decision['reading']) {
    links.replaceChildren()
    if (!reading) return
    links.append(reading.convention.replaceAll('-', ' '))
    const clip = reading.clip
    if (clip) {
      credit.replaceChildren(' · ', reference(clip.attribution, clip.source),
        ' · ' + clip.creator + ' · ' + clip.license + ' · ' + clip.edits)
      links.append(credit)
    }
    reading.references.forEach((url, i) => links.append(' · ', reference('Guide ' + (i + 1), url)))
  }

  return {
    updateSettings(engineChanged = false) {
      if (!host.hidden) settings.render()
      if (engineChanged && !host.hidden) {
        retry.hidden = true
        retryRequest = undefined
        const engine = actions.settings.store.value.engine
        status.textContent = engineNames[engine] + ' selected. Choose Replay.'
      }
    },
    show(decision: Decision, event: Event, slower = false, keyboard = false) {
      if (host.parentNode !== document.body) document.body.append(host)
      if (style.parentNode !== document.head) document.head.append(style)
      const opening = host.hidden
      if (opening) {
        collapseEmptyBodyCarets()
        settings.details.open = false
      }
      plan = decision
      showSources(plan.reading)
      title.textContent = plan.label
      variants.hidden = plan.alternatives.length < 2
      variants.replaceChildren(...plan.alternatives.map(v => {
        const option = element('option', v.convention.replaceAll('-', ' ') + ' · ' + v.hint)
        option.value = v.id
        option.selected = v.id === plan.reading?.id
        return option
      }))
      const items = practiceWords(plan)
      practice.hidden = items.length < 2
      words.replaceChildren(...items.map(word => button(word.label, event => play(word, event))))
      host.hidden = false
      if (opening) host.scrollTop = 0
      play(plan, event, slower)
      if (keyboard) replay.focus({ preventScroll: true })
    },
    report(state: State) {
      settings.comparison.report(state)
      const clip = state.source === 'recording' ? plan.reading?.clip : undefined
      const source = clip ? 'Recording' : last.guided || state.phonetic ? 'Synthesized · reviewed guide (estimate)' : 'Synthesized estimate'
      const target = last === plan ? '' : last.label + ' · '
      const instruction = state.retry === 'ready' ? ' Choose Retry.' : ''
      const timing = playbackTiming(state)
      status.textContent = target + source + ' · ' + state.message + instruction + (timing ? ' · ' + timing : '')
      const currentHint = last === preview ? plan.hint : last.hint
      hint.textContent = currentHint ?? ''
      hint.hidden = !currentHint
      // A failed recording may have fallen back to blocked speech. Retry the
      // failed operation immediately, while the click still grants activation.
      const item = state.source === 'speech' && last.file ? { ...last, file: undefined } : last
      retryRequest = state.retry === 'ready' ? { item, speed } : undefined
      retry.hidden = state.retry === 'none'
      retry.disabled = state.retry === 'waiting'
      credit.hidden = !clip
    },
    hide() { host.hidden = true; retryRequest = undefined },
    dispose() {
      stopListening()
      host.remove()
      style.remove()
    }
  }
}
