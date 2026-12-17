import { choiceKey, engineChoice, engineKey, nativeKey, reuseKey, type Engine, type StorageArea } from './preferences.ts'
import { validRevision } from '../extension/native.ts'
import { isProvider, type Provider } from '../audio/cloud.ts'

export type ConsentStorage = {
  local: StorageArea
  session: StorageArea & { remove(key: string): Promise<void> }
}

const pairingKey = 'pronuntia.pairing'
type Pairing = { id: string; code: string; provider: Provider }
type Native = { id: string; provider: Provider; revision: string }
type Choice = { engine: unknown; id: unknown; reuse: boolean; native?: Partial<Native> }
export type Connection = ({ mode: 'native' } & Native | { mode: 'manual' } & Pairing) & { reuse: boolean }

// The selection ID is public. Only privileged extension contexts can read
// the matching secret. A partial write can never activate a new pairing.
export function consentStore({ local, session }: ConsentStorage) {
  async function selection(): Promise<Choice> {
    const raw = await local.get([engineKey, choiceKey, reuseKey, nativeKey])
    return { engine: raw[engineKey], id: raw[choiceKey], reuse: raw[reuseKey] === true,
      native: raw[nativeKey] as Partial<Native> | undefined }
  }

  async function pairing() {
    const raw = (await session.get([pairingKey]))[pairingKey] as Partial<Pairing> | undefined
    if (typeof raw?.id === 'string' && typeof raw.code === 'string' && isProvider(raw.provider)) {
      return { id: raw.id, code: raw.code, provider: raw.provider }
    }
  }

  async function activeConnection(): Promise<Connection | undefined> {
    const { engine, id, reuse, native } = await selection()
    if (!isProvider(engine) || typeof id !== 'string') return
    if (native != null) {
      if (native.provider === engine && native.id === id && validRevision(native.revision)) {
        return { mode: 'native', id, provider: engine, revision: native.revision, reuse }
      }
      return
    }
    const token = await pairing()
    if (token?.provider === engine && token.id === id) return { mode: 'manual', ...token, reuse }
  }

  async function activePairing() {
    const value = await activeConnection()
    if (value?.mode === 'manual') return value
  }

  async function commitNative(previous: Choice, provider: Provider, revision: string) {
    if (!validRevision(revision)) return false
    const before = await selection()
    if (previous.id !== before.id || previous.engine !== before.engine) return false
    const id = crypto.randomUUID()
    await local.set({ ...engineChoice(provider, id), [nativeKey]: { provider, revision, id } })
    // A change in another tab may already have installed a newer session.
    // Storage failures here cannot reactivate the old, unmatched pairing.
    if (previous.id !== undefined && (await pairing().catch(() => undefined))?.id === previous.id) {
      await forget().catch(() => {})
    }
    return (await selection()).id === id
  }

  async function forget() {
    await session?.remove(pairingKey)
  }

  async function useLocal() {
    // Attempt both operations even when one storage area is unavailable.
    await Promise.all([local.set(engineChoice('local')), forget()])
  }

  async function commit(previous: Choice, engine: Exclude<Engine, 'local'>, code?: string) {
    const id = crypto.randomUUID()
    const current = async () => {
      const choice = await selection()
      return choice.engine === previous.engine && choice.id === previous.id
    }
    if (!await current()) return false
    if (isProvider(engine)) {
      if (!code) return false
      await session.set({ [pairingKey]: { id, code, provider: engine } })
    }
    let saved = false
    try {
      // Reset can run in another tab while the session write is in progress.
      if (isProvider(engine) && !await current()) return false
      await local.set(engineChoice(engine, id))
      saved = true
      return true
    } finally {
      if (!saved && isProvider(engine) && (await pairing())?.id === id) await forget()
    }
  }

  function onPairingChange(stop: () => void, clearCache?: () => void) {
    local.onChanged?.addListener(changes => {
      for (const key of [reuseKey, choiceKey, engineKey]) {
        const edit = changes[key] as { newValue?: unknown; oldValue?: unknown } | undefined
        if (edit && edit.newValue !== edit.oldValue) {
          clearCache?.()
          break
        }
      }
      const change = changes[engineKey] as { newValue?: unknown; oldValue?: unknown } | undefined
      const choice = changes[choiceKey] as { newValue?: unknown; oldValue?: unknown } | undefined
      if (change && change.newValue !== change.oldValue) {
        if (isProvider(change.oldValue) || !isProvider(change.newValue)) stop()
        if (!isProvider(change.newValue)) void forget().catch(() => {})
      } else if (choice && choice.oldValue !== choice.newValue) {
        stop()
      }
    })
  }
  return { selection, activePairing, activeConnection, useLocal, commit, commitNative, onPairingChange }
}
