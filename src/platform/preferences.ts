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
  get(keys: string[]): Promise<Record<string, unknown>>
  set(values: Record<string, unknown>): Promise<void>
}

// The 0.4.0 object supplies defaults until each field has a versioned key.
// Browser storage merges top-level keys, even for simultaneous tab edits.
const legacy = 'pronuntiaPreferences'
const fields = ['voice', 'playback', 'speed'] as const
const key = (field: typeof fields[number]) => 'pronuntia.v1.' + field
const keys = [legacy, ...fields.map(key)]

function decode(value: unknown): Preferences | undefined {
  if (!value || typeof value !== 'object') return
  const { version, voice, playback, speed } = value as Partial<Preferences>
  if (version !== 1 || typeof voice !== 'string' || voice.length > 1024 ||
    (playback !== 'recording' && playback !== 'speech') ||
    (speed !== 'normal' && speed !== 'slow')) return
  return { version, voice, playback, speed }
}

async function read(area: StorageArea) {
  const raw = await area.get(keys)
  const base = raw[legacy] === undefined ? defaults : decode(raw[legacy])
  if (!base) return
  const result: Record<string, unknown> = { ...base }
  for (const field of fields) {
    if (Object.hasOwn(raw, key(field))) result[field] = raw[key(field)]
  }
  return decode(result)
}

function encode(edits: Partial<Preferences>) {
  const update: Record<string, unknown> = {}
  for (const field of fields) {
    if (Object.hasOwn(edits, field)) update[key(field)] = edits[field]
  }
  // A full replacement also clears the previous format on Reset.
  if (fields.every(field => Object.hasOwn(edits, field))) update[legacy] = defaults
  return update
}

export function preferences(area: StorageArea | undefined, changed: () => void, initial = defaults) {
  let value: Preferences = { ...initial }
  let message = area ? 'Loading settings…' : 'For this page only.'
  let revision = 0
  let writes = Promise.resolve()
  let unsaved: Partial<Preferences> = {}
  let disposed = false

  async function load() {
    if (!area) return
    try {
      const saved = await read(area)
      if (revision || disposed) return
      if (saved) value = saved
      message = saved ? 'Saved on this device.' : 'Invalid settings. Using defaults.'
    } catch {
      if (revision || disposed) return
      message = 'Could not read settings. Using defaults.'
    }
    changed()
  }

  function save(changes: Partial<Preferences>) {
    const patch = { ...changes }
    const clean = decode({ ...value, ...patch })
    if (!clean || disposed) return
    const id = ++revision
    value = clean
    if (area) {
      message = 'Saving…'
      // Serialize edits in this tab. Read other tabs' choices for the UI,
      // but never copy those fields into a single-setting write.
      writes = writes.then(async () => {
        const edits = { ...unsaved, ...patch }
        try {
          const latest = await read(area)
          const next = decode({ ...(latest ?? defaults), ...edits })!
          if (id === revision) value = next
          await area.set(encode(latest ? edits : next))
          unsaved = {}
          if (id === revision) message = 'Saved on this device.'
        } catch {
          unsaved = edits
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
