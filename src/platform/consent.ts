import { choiceKey, engineChoice, engineKey, reuseKey, type Engine, type StorageArea } from './preferences.ts'

export type ConsentStorage = {
  local: StorageArea
  session: StorageArea & { remove(key: string): Promise<void> }
}

const pairingKey = 'pronuntia.pairing'
type Pairing = { id: string; code: string }
type Choice = { engine: unknown; id: unknown; reuse: boolean }

// The selection ID is public. Only privileged extension contexts can read
// the matching secret. A partial write can never activate a new pairing.
export function consentStore({ local, session }: ConsentStorage) {
  async function selection(): Promise<Choice> {
    const raw = await local.get([engineKey, choiceKey, reuseKey])
    return { engine: raw[engineKey], id: raw[choiceKey], reuse: raw[reuseKey] === true }
  }

  async function pairing() {
    const raw = (await session.get([pairingKey]))[pairingKey] as Partial<Pairing> | undefined
    if (typeof raw?.id === 'string' && typeof raw.code === 'string') return { id: raw.id, code: raw.code }
  }

  async function activePairing() {
    const [choice, token] = await Promise.all([selection(), pairing()])
    if (choice.engine === 'openai' && token && token.id === choice.id) return { ...token, reuse: choice.reuse }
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
    if (engine === 'openai') {
      if (!code) return false
      await session.set({ [pairingKey]: { id, code } })
    }
    let saved = false
    try {
      // Reset can run in another tab while the session write is in progress.
      if (engine === 'openai' && !await current()) return false
      await local.set(engineChoice(engine, id))
      saved = true
      return true
    } finally {
      if (!saved && engine === 'openai' && (await pairing())?.id === id) await forget()
    }
  }

  function onLeaveOpenAI(stop: () => void, clearCache?: () => void) {
    local.onChanged?.addListener(changes => {
      for (const key of [reuseKey, choiceKey, engineKey]) {
        const edit = changes[key] as { newValue?: unknown; oldValue?: unknown } | undefined
        if (edit && edit.newValue !== edit.oldValue) {
          clearCache?.()
          break
        }
      }
      const change = changes[engineKey] as { newValue?: unknown; oldValue?: unknown } | undefined
      if (change && change.newValue !== 'openai' && change.newValue !== change.oldValue) {
        stop()
        void forget().catch(() => {})
      }
    })
  }
  return { selection, activePairing, useLocal, commit, onLeaveOpenAI }
}
