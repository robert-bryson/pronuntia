import { isProvider, providers, validVoice, type Provider } from '../audio/cloud.ts'
import { validRate, type Speed } from '../audio/rate.ts'

export type Engine = 'local' | 'remote' | Provider
export const engineNames = { local: 'Local', remote: 'Remote', openai: providers.openai.name,
  google: providers.google.name, azure: providers.azure.name } as const

export type Preferences = {
  version: 1
  engine: Engine
  voice: string
  remoteVoice: string
  openAIVoice: string
  googleVoice: string
  azureVoice: string
  reuseAudio: boolean
  playback: 'recording' | 'speech'
  speed: Speed
}

export const defaults: Readonly<Preferences> = {
  version: 1, engine: 'local', voice: '', remoteVoice: '', openAIVoice: providers.openai.voices[0],
  googleVoice: providers.google.voices[0], azureVoice: providers.azure.voices[0], reuseAudio: false,
  playback: 'recording', speed: 'normal'
}

export type StorageArea = {
  get(keys: string[]): Promise<Record<string, unknown>>
  set(values: Record<string, unknown>): Promise<void>
  onChanged?: {
    addListener(listener: (changes: Record<string, unknown>) => void): void
    removeListener(listener: (changes: Record<string, unknown>) => void): void
  }
}

// The 0.4.0 object supplies defaults until each field has a versioned key.
// Browser storage merges top-level keys, even for simultaneous tab edits.
const legacy = 'pronuntiaPreferences'
const fields = ['voice', 'playback', 'speed', 'engine', 'remoteVoice', 'openAIVoice', 'googleVoice', 'azureVoice', 'reuseAudio'] as const
const key = (field: typeof fields[number]) => 'pronuntia.v1.' + field
const keys = [legacy, ...fields.map(key)]
export const engineKey = key('engine')
export const reuseKey = key('reuseAudio')
// A fresh choice also identifies Reset while Local is already selected.
export const choiceKey = 'pronuntia.v1.choice'
export const nativeKey = 'pronuntia.v1.companion'
export function engineChoice(engine: Engine, id = crypto.randomUUID()) {
  return { [engineKey]: engine, [choiceKey]: id, [nativeKey]: null }
}

function decode(value: unknown, fromLegacy = false): Preferences | undefined {
  if (!value || typeof value !== 'object') return
  const { version, voice, playback, speed } = value as Partial<Preferences>
  // Fields that did not exist in 0.4.0 cannot express consent.
  const { engine, remoteVoice, openAIVoice, googleVoice, azureVoice, reuseAudio } = fromLegacy ? defaults : value as Partial<Preferences>
  if (version !== 1 || typeof voice !== 'string' || voice.length > 1024 ||
    (engine !== 'local' && engine !== 'remote' && !isProvider(engine)) ||
    typeof remoteVoice !== 'string' || remoteVoice.length > 1024 ||
    !validVoice('openai', openAIVoice) || !validVoice('google', googleVoice) || !validVoice('azure', azureVoice) ||
    typeof reuseAudio !== 'boolean' ||
    (playback !== 'recording' && playback !== 'speech') ||
    (speed !== 'normal' && speed !== 'slow' && !validRate(speed))) return
  return { version, engine, voice, remoteVoice, openAIVoice, googleVoice, azureVoice, reuseAudio, playback, speed }
}

export async function readPreferences(area: StorageArea) {
  const raw = await area.get(keys)
  const base = raw[legacy] === undefined ? defaults : decode(raw[legacy], true)
  if (!base) return
  const result: Record<string, unknown> = { ...base }
  for (const field of fields) {
    if (Object.hasOwn(raw, key(field))) result[field] = raw[key(field)]
  }
  return decode(result)
}

function encode(edits: Partial<Preferences>) {
  const update: Record<string, unknown> = edits.engine ? engineChoice(edits.engine) : {}
  for (const field of fields) {
    if (Object.hasOwn(edits, field)) update[key(field)] = edits[field]
  }
  // A full replacement also clears the previous format on Reset.
  if (fields.every(field => Object.hasOwn(edits, field))) update[legacy] = defaults
  return update
}

export function preferences(area: StorageArea | undefined, changed: (initial?: boolean) => void, initial = defaults) {
  let value: Preferences = { ...initial }
  let message = area ? 'Loading settings…' : 'For this page only.'
  let revision = 0
  let writes = Promise.resolve()
  let unsaved: Partial<Preferences> = {}
  let disposed = false
  let pending = 0

  async function load(firstRead = true) {
    if (!area) return
    const before = ++revision
    try {
      const saved = await readPreferences(area)
      if (before !== revision || disposed) return
      value = saved ?? { ...defaults }
      message = saved ? 'Saved on this device.' : 'Invalid settings. Using defaults.'
    } catch {
      if (before !== revision || disposed) return
      value = { ...defaults }
      message = 'Could not read settings. Using defaults.'
    }
    // Keep unrelated edits in this tab without ignoring a remote opt-out.
    if (Object.keys(unsaved).length) {
      value = { ...value, ...unsaved }
      message = 'Could not save. Changes apply to this page only.'
    }
    changed(firstRead)
  }

  // Firefox can report unchanged keys. Only reload for actual settings edits.
  function synced(changes: Record<string, unknown>) {
    if (disposed) return
    let refresh = false
    for (const field of fields) {
      const change = changes[key(field)] as { oldValue?: unknown; newValue?: unknown } | undefined
      if (!change || change.newValue === change.oldValue) continue
      refresh = true
      delete unsaved[field]
      if (field === 'engine' && value.engine !== 'local' && change.newValue !== value.engine) {
        value = { ...value, engine: 'local' }
        changed()
      }
    }
    if (!refresh) return
    if (pending) void writes.then(() => { if (!disposed && !pending) void load(false) })
    else void load(false)
  }
  area?.onChanged?.addListener(synced)

  function save(changes: Partial<Preferences>) {
    const patch = { ...changes }
    const clean = decode({ ...value, ...patch })
    if (!clean || disposed) return
    const id = ++revision
    value = clean
    if (area) {
      message = 'Saving…'
      pending++
      // Serialize edits in this tab. Read other tabs' choices for the UI,
      // but never copy those fields into a single-setting write.
      writes = writes.then(async () => {
        const edits = { ...unsaved, ...patch }
        try {
          const latest = await readPreferences(area)
          const next = decode({ ...(latest ?? defaults), ...edits })!
          if (id === revision) value = next
          await area.set(encode(latest ? edits : next))
          unsaved = {}
          if (id === revision) message = 'Saved on this device.'
        } catch {
          // Never let an unrelated later edit retry a failed opt-in.
          unsaved = edits
          if (edits.engine && edits.engine !== 'local') {
            delete unsaved.engine
            if (id === revision) value = { ...value, engine: 'local' }
          }
          if (id === revision) message = 'Could not save. Changes apply to this page only.'
        }
        pending--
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
    async remoteEnabled() {
      if (disposed || value.engine !== 'remote') return false
      if (!area) return true
      await writes
      const saved = await readPreferences(area)
      return !disposed && value.engine === 'remote' && saved?.engine === 'remote' && saved.remoteVoice === value.remoteVoice
    },
    load, save,
    dispose() {
      disposed = true
      area?.onChanged?.removeListener(synced)
    }
  }
}
export type PreferenceStore = ReturnType<typeof preferences>
