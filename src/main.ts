import { observe, type Binding } from './inat/observe.ts'
import { Controller } from './audio/controller.ts'
import type { Provider } from './audio/cloud.ts'
import { speechPort } from './audio/speech.ts'
import { resolve } from './core/resolve.ts'
import { catalog, media, storage, remoteAccess } from './platform/package.ts'
import { preferences, type Preferences } from './platform/preferences.ts'
import { panelId } from './ui/controls.ts'
import { createPanel } from './ui/panel.ts'

function mount(previous?: Readonly<Preferences>) {
  let active: Binding | undefined
  let engine = previous?.engine ?? 'local'
  const store = preferences(storage, initial => {
    const changed = !initial && engine !== store.value.engine
    engine = store.value.engine
    // Invalidate pending permission checks and delayed recording fallbacks too.
    if (changed) controller.stop()
    panel.updateSettings(changed)
  }, previous)
  function browserSpeech(mode: 'local' | 'remote') {
    return speechPort(window, () => {
      if (mode === (engine === 'remote' ? 'remote' : 'local')) panel.updateSettings()
      if (controller === controllers[mode]) controller.voicesChanged()
    }, () => ({ engine: mode, id: mode === 'remote' ? store.value.remoteVoice : store.value.voice }),
    async () => (!remoteAccess || await remoteAccess.allowed()) && await store.remoteEnabled())
  }
  const local = browserSpeech('local')
  const remote = browserSpeech('remote')
  const canPlay = (event: Event) => event.isTrusted || engine === 'local'
  const panel = createPanel({
    settings: { store, voices: () => (engine === 'remote' ? remote : local).voices(), recordings: !!media, remoteAccess },
    canPlay,
    getSpeaker: () => active?.control,
    play(item, speed) {
      panel.updateSettings()
      // A React update can land between the last animation frame and a click.
      if (active) observer.refresh(active.label)
      if (!active) return
      // Bind the engine for this request, including any recording fallback.
      // A late initial settings read applies only to the next request.
      const selected = controllers[engine]
      if (!selected) return
      if (controller !== selected) controller.stop()
      controller = selected
      controller.play(store.value.playback === 'speech' ? { ...item, file: undefined } : item, speed)
    },
    choose(variant, event) {
      if (!active) return
      const { match } = active
      panel.show(resolve(catalog, match.value, match.identityConflict, variant), event)
    },
    close
  })
  const cloud = (provider: Provider) => remoteAccess &&
    new Controller(remoteAccess.cloud(provider, () => store.value), media, panel.report)
  const controllers = {
    local: new Controller(local, media, panel.report),
    remote: new Controller(remote, media, panel.report),
    openai: cloud('openai'), google: cloud('google'), azure: cloud('azure')
  }
  let controller = controllers.local
  void store.load()

  function close(restoreFocus = false) {
    controller.stop()
    panel.hide()
    active?.control.setAttribute('aria-expanded', 'false')
    if (restoreFocus) active?.control.focus({ preventScroll: true })
    active = undefined
  }

  const observer = observe((binding, event) => {
    if (!canPlay(event)) return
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
    local.dispose()
    remote.dispose()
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
