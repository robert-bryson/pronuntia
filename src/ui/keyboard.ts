// Firefox can expose multiple empty body carets as a selection. Some keyboard
// shortcuts then consume both Escape events to clear it. Preserve text and
// editor ranges, and only normalize the empty body carets when opening.
export function collapseEmptyBodyCarets() {
  const selection = document.getSelection()
  if (!selection || selection.rangeCount < 2 || document.body.isContentEditable) return
  for (let i = 0; i < selection.rangeCount; i++) {
    const range = selection.getRangeAt(i)
    if (!range.collapsed || range.startContainer !== document.body) return
  }
  selection.collapseToStart()
}

export function listenForEscape(
  host: HTMLElement,
  getSpeaker: () => HTMLButtonElement | undefined,
  dismiss: () => void
) {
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

    const speaker = getSpeaker()
    const path = e.composedPath()
    const ours = path.includes(host) || (speaker && path.includes(speaker))
    // On some systems a pointer click leaves focus on the document body.
    // Give unrelated controls, including site dialogs, both halves of Escape.
    const onPage = e.target === document.body || e.target === document.documentElement || e.target === document
    if (!ours && (!onPage || e.defaultPrevented)) return
    if (!released) escapeOwner = 'panel'
    e.stopPropagation()
    e.preventDefault()
    dismiss()
  }
  function resetEscape() { escapeOwner = undefined }
  window.addEventListener('keydown', escape, true)
  window.addEventListener('keyup', escape, true)
  window.addEventListener('blur', resetEscape)

  return () => {
    window.removeEventListener('keydown', escape, true)
    window.removeEventListener('keyup', escape, true)
    window.removeEventListener('blur', resetEscape)
  }
}
