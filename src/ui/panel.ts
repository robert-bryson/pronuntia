import type { State } from '../audio/controller.ts'
import { practiceWords, type Decision, type Playback } from '../core/resolve.ts'
import { button, element, icon, panelId, speakerSelector } from './controls.ts'
import { panelStyles, speakerStyles } from './styles.ts'

function reference(title: string, url: string) {
  const link = element('a', title)
  link.href = url
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  return link
}

type Actions = {
  play(item: Playback, slow: boolean): void
  choose(variant: string): void
  close(restoreFocus: boolean): void
}

// Firefox can expose multiple empty body carets as a selection. Some keyboard
// shortcuts then consume both Escape events to clear it. Preserve text and
// editor ranges, and only normalize the empty body carets when opening.
function collapseEmptyBodyCarets() {
  const selection = document.getSelection()
  if (!selection || selection.rangeCount < 2 || document.body.isContentEditable) return
  for (let i = 0; i < selection.rangeCount; i++) {
    const range = selection.getRangeAt(i)
    if (!range.collapsed || range.startContainer !== document.body) return
  }
  selection.collapseToStart()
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
  let slow = false
  function play(item: Playback, slower = false) {
    last = item
    slow = slower
    for (const child of words.children) {
      child.toggleAttribute('data-current', child.textContent === item.label && item !== plan)
    }
    actions.play(item, slower)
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
  variants.addEventListener('change', () => actions.choose(variants.value))
  const links = element('div', '', 'links')
  const row = element('div', '', 'row actions')
  const replay = button('Replay', () => play(plan))
  replay.className = 'primary'
  replay.prepend(icon('replay'))
  const slower = button('Slower', () => play(plan, true))
  slower.prepend(icon('slow'))
  const retry = button('Retry', () => play(last, slow))
  retry.hidden = true
  row.append(replay, slower, retry)
  const practice = element('div', '', 'practice')
  const words = element('div', '', 'row')
  practice.append(element('div', 'Practice by word', 'caption'), words)
  section.append(title, variants, hint, status, links, row, practice)
  shadow.append(element('style', panelStyles), header, section)
  document.body.append(host)

  // Capture before document shortcuts. Fall back to keyup only when keydown
  // never arrived, so a release cannot dismiss a newly opened panel.
  let escapeOwner: 'page' | 'panel' | undefined
  function escape(e: KeyboardEvent) {
    if (e.key !== 'Escape') return
    const released = e.type === 'keyup'
    const previous = escapeOwner
    if (released) escapeOwner = undefined
    if (previous && (released || e.repeat)) {
      if (previous === 'panel') e.stopPropagation()
      return
    }
    if (!released) escapeOwner = 'page'
    if (host.hidden || e.isComposing) return

    const path = e.composedPath()
    const target = path[0]
    const inPanel = path.includes(host)
    if (!inPanel && target instanceof Element) {
      if (target.closest('input, textarea, select, [role="textbox"], [contenteditable]:not([contenteditable="false"])')) return
      if (e.defaultPrevented && !target.closest(speakerSelector)) return
    }
    if (!released) escapeOwner = 'panel'
    e.stopPropagation()
    e.preventDefault()
    actions.close(true)
  }
  function resetEscape() { escapeOwner = undefined }
  window.addEventListener('keydown', escape, true)
  window.addEventListener('keyup', escape, true)
  window.addEventListener('blur', resetEscape)

  return {
    show(decision: Decision, slower: boolean, keyboard: boolean) {
      if (host.hidden) collapseEmptyBodyCarets()
      plan = decision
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
      words.replaceChildren(...items.map(word => button(word.label, () => play(word))))
      host.hidden = false
      play(plan, slower)
      if (keyboard) replay.focus({ preventScroll: true })
    },
    report(state: State) {
      const clip = state.source === 'recording' ? plan.reading?.clip : undefined
      const source = clip ? 'Recording' : last.guided ? 'Synthesized · reviewed guide (estimate)' : 'Synthesized estimate'
      const target = last === plan ? '' : last.label + ' · '
      status.textContent = target + source + ' · ' + state.message
      hint.textContent = last.hint ?? ''
      hint.hidden = !last.hint
      retry.hidden = state.retry === 'none'
      retry.disabled = state.retry === 'waiting'
      links.replaceChildren()
      if (plan.reading) {
        links.append(plan.reading.convention.replaceAll('-', ' '))
        if (clip) {
          links.append(' · ', reference(clip.attribution, clip.source), ' · ', clip.license, ' · ', clip.edits)
        }
        plan.reading.references.forEach((url, i) => {
          links.append(' · ', reference('Guide ' + (i + 1), url))
        })
      }
    },
    hide() { host.hidden = true },
    dispose() {
      window.removeEventListener('keydown', escape, true)
      window.removeEventListener('keyup', escape, true)
      window.removeEventListener('blur', resetEscape)
      host.remove()
      style.remove()
    }
  }
}
