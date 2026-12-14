import { extract, labels, type Extraction } from './extract.ts'
import { speaker, speakerSelector } from '../ui/controls.ts'

export type Match = Extract<Extraction, { kind: 'candidate' }>
export type Binding = { label: Element; control: HTMLButtonElement; match: Match }

function sameIdentity(a: Match, b: Match) {
  return a.value.name === b.value.name && a.value.rank === b.value.rank &&
    a.value.taxonId === b.value.taxonId && a.identityConflict === b.identityConflict
}

export function observe(
  activate: (binding: Binding, event: MouseEvent) => void,
  invalidate: (binding: Binding) => void
) {
  const bindings = new WeakMap<Element, Binding>()
  const owners = new WeakMap<Element, Element>()
  const mounted = new Set<Binding>()
  const dirty = new Set<Element>()
  const roots = new Set<Element>()
  let page = new URL(location.href)
  let frame = 0

  function detach(binding: Binding) {
    invalidate(binding)
    mounted.delete(binding)
    bindings.delete(binding.label)
    owners.delete(binding.control)
    binding.control.remove()
  }

  function reconcile(label: Element, result: Extraction | null) {
    let binding = bindings.get(label)
    if (!result || result.kind === 'skip') {
      if (binding) detach(binding)
      return
    }
    if (!binding) {
      const control = speaker(event => {
        const fresh = refresh(label)
        if (fresh) activate(fresh, event)
      })
      binding = { label, control, match: result }
      bindings.set(label, binding)
      owners.set(control, label)
      mounted.add(binding)
    } else if (!sameIdentity(binding.match, result)) {
      invalidate(binding)
    }
    binding.match = result
    const { control } = binding
    const caption = 'Pronounce ' + result.value.name
    if (control.getAttribute('aria-label') !== caption) control.setAttribute('aria-label', caption)
    const anchor = label.closest('a') ?? label
    if (anchor.parentNode !== control.parentNode || anchor.nextElementSibling !== control) {
      anchor.after(control)
    }
    return binding
  }

  function refresh(label: Element) {
    return reconcile(label, label.isConnected ? extract(label, new URL(location.href)) : null)
  }

  function collect(node: Element) {
    if (node.matches('.sciname') || bindings.has(node)) dirty.add(node)
    const label = owners.get(node)
    if (label) dirty.add(label)
  }

  function flush() {
    frame = 0
    // Only walk outermost dirty subtrees, including detached ones. The source
    // of a removed speaker might still be attached (or vice versa).
    for (const root of roots) {
      let ancestor = root.parentElement
      while (ancestor && !roots.has(ancestor)) ancestor = ancestor.parentElement
      if (ancestor) continue
      collect(root)
      root.querySelectorAll('.sciname, ' + speakerSelector).forEach(collect)
    }
    roots.clear()
    // Complete visibility reads before inserting any controls.
    const changes = [...dirty].map(label =>
      [label, label.isConnected ? extract(label, page) : null] as const)
    dirty.clear()
    for (const [label, result] of changes) reconcile(label, result)
  }

  function schedule() {
    if (!frame && (dirty.size || roots.size)) frame = requestAnimationFrame(flush)
  }

  function navigate() {
    if (location.href === page.href) return
    page = new URL(location.href)
    for (const binding of mounted) {
      invalidate(binding)
      dirty.add(binding.label)
    }
    schedule()
  }

  const observer = new MutationObserver(records => {
    navigate()
    for (const record of records) {
      const target = record.target instanceof Element ? record.target : record.target.parentElement
      if (!target || owners.has(target)) continue
      if (record.type === 'attributes') roots.add(target)
      if (record.type === 'childList') {
        for (const child of record.addedNodes) {
          if (child instanceof Element && !owners.has(child)) roots.add(child)
        }
        for (const child of record.removedNodes) {
          if (!(child instanceof Element)) continue
          // Ignore removals made by detach(), and moves of our own button.
          if (child.matches(speakerSelector)) {
            if (!child.isConnected) collect(child)
          } else roots.add(child)
        }
      }
      const label = target.closest('.sciname')
      if (label) dirty.add(label)
      if (bindings.has(target)) dirty.add(target)
    }
    schedule()
  })

  document.querySelectorAll(labels).forEach(label => dirty.add(label))
  flush()
  observer.observe(document.documentElement, {
    childList: true, subtree: true, characterData: true, attributes: true,
    attributeFilter: ['class', 'data-rank', 'role', 'contenteditable', 'href', 'hidden', 'aria-hidden', 'inert', 'style']
  })
  window.addEventListener('popstate', navigate)
  window.addEventListener('hashchange', navigate)
  window.navigation?.addEventListener('currententrychange', navigate)
  return {
    refresh,
    dispose() {
      observer.disconnect()
      cancelAnimationFrame(frame)
      window.removeEventListener('popstate', navigate)
      window.removeEventListener('hashchange', navigate)
      window.navigation?.removeEventListener('currententrychange', navigate)
      mounted.forEach(detach)
    }
  }
}
