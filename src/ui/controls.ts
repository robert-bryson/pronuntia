import type { State } from '../audio/controller.ts'

export const panelId = 'pronuntia-panel'
export const speakerSelector = 'button[data-pronuntia]'

export function playbackTiming({ startMs, cached, firstAudioMs }: State) {
  if (startMs === undefined) return ''
  const start = 'Start ' + startMs + ' ms'
  if (cached) return start + ' · Cached'
  return firstAudioMs === undefined ? start : start + ' · First audio ' + firstAudioMs + ' ms'
}

export function element<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, text = '', className = '') {
  const el = document.createElement(tag)
  if (text) el.textContent = text
  if (className) el.className = className
  return el
}

const paths = {
  speaker: 'M3 9h4l5-4v14l-5-4H3z M16 8.5a5 5 0 0 1 0 7 M19 5a10 10 0 0 1 0 14',
  close: 'M6 6l12 12M18 6 6 18',
  replay: 'M4 10a8 8 0 1 1 2 8M4 4v6h6',
  slow: 'M9 18a4 4 0 0 0-8 0h16a3 3 0 0 0 3-3v-3a2 2 0 0 1 2-2M4 14a7 7 0 0 1 14 0v3M6 18v2m9-2v2'
}
export function icon(name: keyof typeof paths) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('width', '19')
  svg.setAttribute('height', '19')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '1.9')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(ns, 'path')
  path.setAttribute('d', paths[name])
  svg.append(path)
  return svg
}

export function button(text: string, action: (event: MouseEvent) => void) {
  const control = element('button', text)
  control.type = 'button'
  control.addEventListener('click', event => {
    event.stopPropagation()
    action(event)
  })
  for (const key of ['keydown', 'keyup'] as const) {
    control.addEventListener(key, event => {
      if (event.key === 'Enter' || event.key === ' ') event.stopPropagation()
    })
  }
  return control
}

export function speaker(action: (event: MouseEvent) => void) {
  const control = button('', action)
  control.dataset.pronuntia = ''
  control.setAttribute('aria-controls', panelId)
  control.setAttribute('aria-expanded', 'false')
  control.title = 'Pronounce · Shift-click to slow down'
  control.append(icon('speaker'))
  return control
}
