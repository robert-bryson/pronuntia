import { extract, type Extraction } from './extract.ts'
import { panelId, speaker, speakerSelector } from '../ui/controls.ts'

export type Match = Extract<Extraction, { kind: 'candidate' }>
export type Binding = { label: Element; control: HTMLButtonElement; match: Match }

function sameIdentity(a: Match, b: Match) {
  return a.value.name === b.value.name && a.value.rank === b.value.rank &&
    a.value.taxonId === b.value.taxonId && a.identityConflict === b.identityConflict
}

function anchorFor(label: Element) {
  return label.closest('a') ?? label
}

export function observe(
  activate: (binding: Binding, event: MouseEvent) => void,
  invalidate: (binding: Binding) => void
) {
  const bindings = new WeakMap<Element, Binding>()
  const owners = new WeakMap<Element, Element>()
  // Retain hidden candidates too. A class change on body can reveal them
  // without a new subtree or another document-wide selector scan.
  const known = new Set<Element>()
  const dirty = new Set<Element>()
  const roots = new Set<Element>()
  let page = new URL(location.href)
  let frame = 0

  function detach(binding: Binding) {
    invalidate(binding)
    bindings.delete(binding.label)
    owners.delete(binding.control)
    binding.control.remove()
  }

  function read(label: Element, url: URL) {
    const inPage = label.getRootNode() === document && label.matches('.sciname')
    if (inPage) known.add(label)
    else known.delete(label)
    const result = inPage ? extract(label, url) : null
    const anchor = anchorFor(label)
    const align = result?.kind === 'candidate' &&
      ['block', 'inline-block', 'table', 'inline-table', 'flow-root', 'flex', 'inline-flex', 'grid', 'inline-grid']
        .includes(getComputedStyle(anchor).display)
    return { label, result, anchor, align }
  }

  function inPlace(anchor: Element, control: Element) {
    // Several names can share one enclosing link. Their controls form one run.
    let next = anchor.nextElementSibling
    while (next && next !== control) {
      const siblingLabel = owners.get(next)
      if (!siblingLabel || siblingLabel.closest('a') !== anchor) return false
      next = next.nextElementSibling
    }
    return next === control
  }

  function checkPosition(node: Node | null) {
    if (!(node instanceof Element)) return
    const label = owners.get(node)
    if (label && !inPlace(anchorFor(label), node)) dirty.add(label)
  }

  function reconcile({ label, result, anchor, align }: ReturnType<typeof read>) {
    let binding = bindings.get(label)
    if (!result || result.kind === 'skip') {
      if (binding) detach(binding)
      return
    }
    if (!binding) {
      const control = speaker(event => {
        if (!owners.has(control)) return
        // Never play the old label while the site has moved its button elsewhere.
        const positioned = inPlace(anchorFor(label), control)
        const fresh = refresh(label)
        if (positioned && fresh) activate(fresh, event)
      })
      binding = { label, control, match: result }
      bindings.set(label, binding)
      owners.set(control, label)
    } else if (!sameIdentity(binding.match, result)) {
      invalidate(binding)
    }
    binding.match = result
    const { control } = binding
    const caption = 'Pronounce ' + result.value.name
    if (control.getAttribute('aria-label') !== caption) control.setAttribute('aria-label', caption)
    control.toggleAttribute('data-align', align)
    if (!inPlace(anchor, control)) anchor.after(control)
    return binding
  }

  function resetAlignment(label: Element) {
    // Read the site's own display state. Our inline layout rule can otherwise
    // override a newly hidden name and keep its control alive.
    bindings.get(label)?.control.removeAttribute('data-align')
  }

  function refresh(label: Element) {
    resetAlignment(label)
    return reconcile(read(label, new URL(location.href)))
  }

  function collect(node: Element) {
    if (node.matches('.sciname') || known.has(node)) dirty.add(node)
    const label = owners.get(node)
    if (label) dirty.add(label)
    else if (node.matches(speakerSelector) && node.getAttribute('aria-controls') === panelId) {
      // Virtualized lists may clone a decorated card, including a dead button.
      node.remove()
    }
  }

  function inspect(root: Element) {
    collect(root)
    root.querySelectorAll('.sciname, ' + speakerSelector).forEach(collect)
  }

  function flush() {
    frame = 0
    // Only walk outermost dirty subtrees.
    for (const root of roots) {
      let ancestor = root.parentElement
      while (ancestor && !roots.has(ancestor)) ancestor = ancestor.parentElement
      if (ancestor) continue
      inspect(root)
    }
    roots.clear()
    dirty.forEach(resetAlignment)
    // Complete visibility reads before inserting any controls.
    const changes = [...dirty].map(label => read(label, page))
    dirty.clear()
    changes.forEach(reconcile)
  }

  function schedule() {
    if (!frame && (dirty.size || roots.size)) frame = requestAnimationFrame(flush)
  }

  function navigate() {
    if (location.href === page.href) return
    page = new URL(location.href)
    for (const label of known) {
      const binding = bindings.get(label)
      if (binding) invalidate(binding)
      dirty.add(label)
    }
    schedule()
  }

  const observer = new MutationObserver(records => {
    navigate()
    let sawRemoval = false
    for (const record of records) {
      const target = record.target instanceof Element ? record.target : record.target.parentElement
      if (!target || owners.has(target)) continue
      if (record.type === 'attributes') {
        if (target === document.body || target === document.documentElement) {
          known.forEach(label => dirty.add(label))
        } else roots.add(target)
      }
      if (record.type === 'childList') {
        checkPosition(record.nextSibling)
        for (const child of record.addedNodes) {
          if (child instanceof Element && !owners.has(child)) roots.add(child)
        }
        for (const child of record.removedNodes) {
          if (!(child instanceof Element)) continue
          if (owners.has(child)) checkPosition(child)
          else if (!child.matches(speakerSelector)) sawRemoval = true
        }
      }
      const label = target.closest('.sciname')
      if (label) dirty.add(label)
      if (known.has(target)) dirty.add(target)
    }
    // Detached cards may already be empty when the observer runs. Check the
    // tracked labels once per batch, including nodes adopted by another frame.
    if (sawRemoval) {
      for (const label of known) {
        if (label.getRootNode() !== document) dirty.add(label)
      }
    }
    schedule()
  })

  document.querySelectorAll('.sciname').forEach(label => dirty.add(label))
  flush()
  observer.observe(document.documentElement, {
    childList: true, subtree: true, characterData: true, attributes: true,
    attributeFilter: ['class', 'data-rank', 'role', 'open', 'contenteditable', 'href', 'hidden', 'aria-hidden', 'inert', 'style']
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
      for (const label of known) {
        const binding = bindings.get(label)
        if (binding) detach(binding)
      }
      known.clear()
    }
  }
}
