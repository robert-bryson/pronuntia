import { choiceKey, engineChoice, engineKey, nativeKey, refuseSetup, reuseKey, selectionFrom, selectionKeys,
  type Engine, type StorageArea } from './preferences.ts'
import { isProvider, type Provider } from '../audio/cloud.ts'

export type ConsentStorage = {
  local: StorageArea
  session: StorageArea & { remove(key: string): Promise<void> }
}

const legacyPairing = 'pronuntia.pairing'
const pairingKey = (id: string) => legacyPairing + '.' + id
type Pairing = { id: string; code: string; provider: Provider }
type Native = { id: string; provider: Provider; revision: string }
type Setup = { engine: 'remote' } | { engine: Provider; code: string } | { engine: Provider; revision: string }
type Choice = ReturnType<typeof selectionFrom> & { reuse: boolean; native?: Partial<Native> }
export type Connection = ({ mode: 'native' } & Native | { mode: 'manual' } & Pairing) & { reuse: boolean }

export function validRevision(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value)
}

// Session keys are unique per choice. Cleanup from a slow tab must never
// remove a newer tab's code. Only the public selection ID crosses into a page.
export function consentStore({ local, session }: ConsentStorage) {
  async function selection(): Promise<Choice> {
    const raw = await local.get(selectionKeys)
    const choice = selectionFrom(raw)
    const native = isProvider(choice.engine) ? raw[nativeKey] as Partial<Native> | undefined : undefined
    return { ...choice, reuse: raw[reuseKey] === true, native }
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
    const key = pairingKey(id)
    const items = await session.get([key, legacyPairing])
    const token = (items[key] ?? items[legacyPairing]) as Partial<Pairing> | undefined
    if (token?.provider === engine && token.id === id && typeof token.code === 'string') {
      return { mode: 'manual', code: token.code, id, provider: engine, reuse }
    }
  }

  async function activePairing() {
    const value = await activeConnection()
    if (value?.mode === 'manual') return value
  }

  async function forget(id: unknown) {
    await Promise.all([session.remove(legacyPairing), ...(typeof id === 'string' ? [session.remove(pairingKey(id))] : [])])
  }

  async function useLocal() {
    const previous = selection()
    await Promise.all([local.set(engineChoice('local')), previous.then(value => forget(value.id))])
  }

  async function refuse(previous: Choice) {
    await local.set(refuseSetup(previous.id))
  }

  async function save(previous: Choice, setup: Setup) {
    const { engine } = setup
    const id = crypto.randomUUID()
    async function unchanged() {
      const current = await selection()
      return current.engine === previous.engine && current.id === previous.id && current.reset === previous.reset
    }
    if (!await unchanged()) return false
    const updates = engineChoice(engine, id, previous.reset)
    const native = 'revision' in setup ? { provider: engine, id, revision: setup.revision } : null
    let saved = false
    try {
      if ('code' in setup) {
        await session.set({ [pairingKey(id)]: { id, code: setup.code, provider: engine } })
        if (!await unchanged()) return false
      }
      await local.set({ ...updates, [nativeKey]: native })
      saved = true
      // The write succeeded. A failed readback cannot safely report a failed opt-in.
      const receipt = await selection().catch(() => undefined)
      if (!receipt) return 'unverified' as const
      saved = receipt.id === id && receipt.engine === engine
      if (saved) await forget(previous.id).catch(() => {})
      return saved
    } finally {
      if (!saved && 'code' in setup) await session.remove(pairingKey(id))
    }
  }

  async function commitNative(previous: Choice, provider: Provider, revision: string) {
    return validRevision(revision) && save(previous, { engine: provider, revision })
  }

  async function commit(previous: Choice, engine: Exclude<Engine, 'local'>, code?: string) {
    if (engine === 'remote') return save(previous, { engine })
    return !!code && save(previous, { engine, code })
  }

  function onPairingChange(stop: () => void, clearCache?: () => void) {
    local.onChanged?.addListener(changes => {
      const changed = (key: string) => {
        const edit = changes[key] as { newValue?: unknown; oldValue?: unknown } | undefined
        return edit?.newValue !== edit?.oldValue
      }
      if ([reuseKey, choiceKey, engineKey].some(changed)) clearCache?.()
      const engine = changes[engineKey] as { oldValue?: unknown; newValue?: unknown } | undefined
      const choice = changes[choiceKey] as { oldValue?: unknown } | undefined
      if (changed(engineKey)) {
        if (isProvider(engine?.oldValue) || !isProvider(engine?.newValue)) stop()
      } else if (changed(choiceKey)) stop()
      if (changed(choiceKey)) void forget(choice?.oldValue).catch(() => {})
    })
  }
  return { selection, activePairing, activeConnection, useLocal, refuse, commit, commitNative, onPairingChange }
}
