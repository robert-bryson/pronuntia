import { observe, type Binding } from './inat/observe.ts'
import { Controller } from './audio/controller.ts'
import { speechPort } from './audio/speech.ts'
import { resolve } from './core/resolve.ts'
import { catalog, media } from './platform/package.ts'
import { panelId } from './ui/controls.ts'
import { createPanel } from './ui/panel.ts'

function mount() {
  let active: Binding | undefined
  const panel = createPanel({
    getSpeaker: () => active?.control,
    play(item, slow) {
      // A React update can land between the last animation frame and a click.
      if (active) observer.refresh(active.label)
      if (active) controller.play(item, slow)
    },
    choose(variant) {
      if (!active) return
      const { match } = active
      panel.show(resolve(catalog, match.value, match.identityConflict, variant), false, false)
    },
    close
  })
  const speech = speechPort(window, () => controller.voicesChanged())
  const controller = new Controller(speech, media, panel.report)

  function close(restoreFocus = false) {
    controller.stop()
    panel.hide()
    active?.control.setAttribute('aria-expanded', 'false')
    if (restoreFocus) active?.control.focus({ preventScroll: true })
    active = undefined
  }

  const observer = observe((binding, event) => {
    if (active) close()
    active = binding
    const { control, match } = binding
    control.setAttribute('aria-expanded', 'true')
    panel.show(resolve(catalog, match.value, match.identityConflict), event.shiftKey, event.detail === 0)
  }, binding => { if (binding === active) close() })

  return () => {
    close()
    observer.dispose()
    speech.dispose()
    panel.dispose()
  }
}

if (window.top === window && !document.getElementById(panelId)) {
  let dispose = mount()
  window.addEventListener('pagehide', () => {
    dispose()
    window.addEventListener('pageshow', () => { dispose = mount() }, { once: true })
  })
}
