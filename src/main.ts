import { observe, type Binding } from './inat/observe.ts'
import { Controller } from './audio/controller.ts'
import { speechPort } from './audio/speech.ts'
import { resolve } from './core/resolve.ts'
import { catalog, media, storage } from './platform/package.ts'
import { preferences, type Preferences } from './platform/preferences.ts'
import { panelId } from './ui/controls.ts'
import { createPanel } from './ui/panel.ts'

function mount(previous?: Readonly<Preferences>) {
  let active: Binding | undefined
  const store = preferences(storage, () => panel.updateSettings(), previous)
  const speech = speechPort(window, () => {
    panel.updateSettings()
    controller.voicesChanged()
  }, () => store.value.voice)
  const panel = createPanel({
    settings: { store, voices: speech.voices, recordings: !!media },
    getSpeaker: () => active?.control,
    play(item, slow) {
      // A React update can land between the last animation frame and a click.
      if (active) observer.refresh(active.label)
      if (!active) return
      panel.updateSettings()
      controller.play(store.value.playback === 'speech' ? { text: item.text } : item, slow)
    },
    choose(variant) {
      if (!active) return
      const { match } = active
      panel.show(resolve(catalog, match.value, match.identityConflict, variant), false, false)
    },
    close
  })
  const controller = new Controller(speech, media, panel.report)
  void store.load()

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
    store.dispose()
    speech.dispose()
    panel.dispose()
    return store.value
  }
}

if (window.top === window && !document.getElementById(panelId)) {
  let dispose = mount()
  window.addEventListener('pagehide', event => {
    const previous = dispose()
    // A cached userscript document has no storage to reload on Back.
    const restore = event.persisted && !storage ? previous : undefined
    window.addEventListener('pageshow', () => { dispose = mount(restore) }, { once: true })
  })
}
