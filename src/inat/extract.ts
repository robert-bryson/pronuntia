import { normalize, ranks, rankFits, validName, type Candidate, type Rank } from '../core/name.ts'

export type Extraction =
  | { kind: 'skip'; reason: string }
  | { kind: 'candidate'; value: Candidate; identityConflict: boolean }

export const labels = '.SplitTaxon .sciname, .taxon .sciname'

function detailId(url: URL) {
  const id = Number(/^\/taxa\/([1-9]\d*)(?:-[^/]+)?\/?$/.exec(url.pathname)?.[1])
  return Number.isSafeInteger(id) ? id : null
}

const excluded = [
  'input', 'button', 'select', 'textarea', 'label', 'summary', 'option', 'script', 'style', 'template',
  '[contenteditable]:not([contenteditable="false"])', '[hidden]', '[inert]', '[aria-hidden="true"]',
  '[role="button"]', '[role="textbox"]', '[role="option"]', '[role="listbox"]', '[role="combobox"]',
  '.ui-autocomplete', '.ac_results', '.autocomplete', '.placeholder', '.noname', '.stateofmatter',
  '.notes', '.ObservationNotes', '.user_text', '.observation-description'
].join(', ')

function visible(el: Element) {
  if (el.checkVisibility) return el.checkVisibility({ visibilityProperty: true, opacityProperty: true })
  const view = el.ownerDocument.defaultView
  for (let node: Element | null = el; view && node; node = node.parentElement) {
    const css = view.getComputedStyle(node)
    if (css.display === 'none' || css.visibility === 'hidden' || css.opacity === '0') return false
  }
  return true
}

const markers = new Map<string, Rank>([
  ['ssp.', 'subspecies'], ['subsp.', 'subspecies'], ['var.', 'variety'], ['f.', 'form']
])

export function extract(el: Element, page: URL): Extraction {
  if (!el.matches(labels) || el.closest(excluded) || !visible(el)) {
    return { kind: 'skip', reason: 'outside eligible context' }
  }
  const wrapper = el.closest('.SplitTaxon, .taxon')
  const declared = ranks.filter(r => [el, wrapper].some(node =>
    node?.classList.contains(r) || node?.getAttribute('data-rank') === r))
  const found = new Set<Rank>()
  for (const child of el.querySelectorAll('*')) {
    // Explore leaves an Angular .rank (including its own spacer) hidden
    // inside a visible name. Only this structural subtree is disposable.
    const rankPart = child.closest('.rank')
    if (!child.matches('span, i, em, b, strong') || (!rankPart && (child.matches(excluded) || !visible(child)))) {
      return { kind: 'skip', reason: 'unexpected or hidden content' }
    }
    if (child.matches('.rank')) {
      const token = normalize(child.textContent ?? '').toLowerCase()
      const marker = markers.get(token) ?? ranks.find(r => r === token)
      if (marker) found.add(marker)
    }
  }

  const clone = el.cloneNode(true) as Element
  for (const part of clone.querySelectorAll('.rank')) part.replaceWith(' ')
  const words = normalize(clone.textContent ?? '').split(' ')
  if (words.length === 4) {
    const marker = markers.get(words[2]!)
    if (marker) {
      found.add(marker)
      words.splice(2, 1)
    }
  }
  const name = words.join(' ')
  if (!validName(name)) return { kind: 'skip', reason: 'incomplete or unsupported spelling' }
  const rank = [...found][0] ?? declared[0] ?? null
  const conflict = new Set([...found, ...declared]).size > 1 || (!!rank && !rankFits(name, rank))
  const ids = new Set<number>()
  const add = (id: number | null) => { if (id) ids.add(id) }
  if (el.closest('h1 .SplitTaxon') && !el.closest('.ObservationTitle, .ObservationsGridItem')) {
    add(detailId(page))
  }
  const href = el.closest('a')?.getAttribute('href')?.trim()
  if (href && !/^[?#]/.test(href)) {
    try {
      const url = new URL(href, page)
      if (url.origin === page.origin) add(detailId(url))
    } catch { /* Malformed links supply no evidence. */ }
  }
  for (const token of wrapper?.classList ?? []) {
    const id = Number(/^taxon-([1-9]\d*)$/.exec(token)?.[1])
    if (Number.isSafeInteger(id)) add(id)
  }
  const taxonId = ids.size === 1 ? [...ids][0]! : null
  return { kind: 'candidate', value: { name, rank, taxonId }, identityConflict: conflict || ids.size > 1 }
}
