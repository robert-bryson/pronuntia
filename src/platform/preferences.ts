export type Preferences = {
  version: 1
  voice: string
  playback: 'recording' | 'speech'
  speed: 'normal' | 'slow'
}

export const defaults: Readonly<Preferences> = {
  version: 1, voice: '', playback: 'recording', speed: 'normal'
}

export type StorageArea = {
  get(key: string): Promise<Record<string, unknown>>
  set(values: Record<string, Preferences>): Promise<void>
}

const key = 'pronuntiaPreferences'
function decode(value: unknown): Preferences | undefined {
  if (!value || typeof value !== 'object') return
  const { version, voice, playback, speed } = value as Partial<Preferences>
  if (version !== 1 || typeof voice !== 'string' || voice.length > 1024 ||
    (playback !== 'recording' && playback !== 'speech') ||
    (speed !== 'normal' && speed !== 'slow')) return
  // Copy only the four allowed fields. Never write back unknown data.
  return { version, voice, playback, speed }
}

export function preferences(area: StorageArea | undefined, changed: () => void) {
  let value: Preferences = { ...defaults }
  let message = area ? 'Loading settings…' : 'For this page only.'
  let revision = 0
  let writes = Promise.resolve()
  let disposed = false

  async function load() {
    if (!area) return
    try {
      const raw = (await area.get(key))[key]
      if (revision || disposed) return
      const saved = decode(raw)
      if (saved) value = saved
      message = raw !== undefined && !saved ? 'Invalid settings. Using defaults.' : 'Saved on this device.'
    } catch {
      if (revision || disposed) return
      message = 'Could not read settings. Using defaults.'
    }
    changed()
  }

  function save(next: Preferences) {
    const clean = decode(next)
    if (!clean || disposed) return
    const id = ++revision
    value = clean
    if (area) {
      message = 'Saving…'
      // Serialize rapid changes so a slow earlier write cannot undo Reset.
      writes = writes.then(async () => {
        try {
          await area.set({ [key]: clean })
          if (id === revision) message = 'Saved on this device.'
        } catch {
          if (id === revision) message = 'Could not save. Changes apply to this page only.'
        }
        if (!disposed && id === revision) changed()
      })
    }
    changed()
    return writes
  }

  return {
    get value(): Readonly<Preferences> { return value },
    get message() { return message },
    get persistent() { return !!area },
    load, save,
    dispose() { disposed = true }
  }
}
export type PreferenceStore = ReturnType<typeof preferences>
