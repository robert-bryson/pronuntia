import { observe, type Binding } from './inat/observe.ts'
import { Controller, type SpeechPort } from './audio/controller.ts'
import { speechPort } from './audio/speech.ts'
import { resolve } from './core/resolve.ts'
import { catalog, media, storage, remoteAccess } from './platform/package.ts'
import { preferences, type Preferences } from './platform/preferences.ts'
import { panelId } from './ui/controls.ts'
import { createPanel } from './ui/panel.ts'

function mount(previous?: Readonly<Preferences>) {
  let active: Binding | undefined
  let engine = previous?.engine ?? 'local'
  const store = preferences(storage, () => {
    const changed = engine !== store.value.engine
    engine = store.value.engine
    // Invalidate pending permission checks and delayed recording fallbacks too.
    if (changed) controller.stop()
    panel.updateSettings(changed)
  }, previous)
  const speech = speechPort(window, () => {
    panel.updateSettings()
    controller.voicesChanged()
  }, () => ({
    engine: store.value.engine === 'remote' ? 'remote' : 'local',
    id: store.value.engine === 'remote' ? store.value.remoteVoice : store.value.voice
  }), async () => await store.remoteEnabled() && (!remoteAccess || await remoteAccess.allowed()))
  const openai = remoteAccess?.openai(() => store.value.openAIVoice)
  const selectedSpeech: SpeechPort = {
    availability: () => engine === 'openai' ? 'ready' : speech.availability(),
    get startTimeout() { return engine === 'openai' ? 25000 : undefined },
    start(text, rate, events) {
      if (engine !== 'openai') return speech.start(text, rate, events)
      if (!openai) return events.failed('setup')
      openai.start(text, rate, events)
    },
    stop() { speech.stop(); openai?.stop() }
  }
  const panel = createPanel({
    settings: { store, voices: speech.voices, recordings: !!media, remoteAccess },
    getSpeaker: () => active?.control,
    play(item, slow, event) {
      panel.updateSettings()
      if (store.value.engine !== 'local' && !event.isTrusted) return
      // A React update can land between the last animation frame and a click.
      if (active) observer.refresh(active.label)
      if (!active) return
      controller.play(store.value.playback === 'speech' ? { text: item.text } : item, slow)
    },
    choose(variant, event) {
      if (!active) return
      const { match } = active
      panel.show(resolve(catalog, match.value, match.identityConflict, variant), event)
    },
    close
  })
  const controller = new Controller(selectedSpeech, media, panel.report)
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
    panel.show(resolve(catalog, match.value, match.identityConflict), event, event.shiftKey, event.detail === 0)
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
