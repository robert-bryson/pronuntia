import { api, consent, firefox, permission } from './api.ts'
import { nativeRequest, type NativeStatus } from './native.ts'
import { relay } from './relay.ts'
import type { Connection } from '../platform/consent.ts'
import type { Operation, Provider, Reply, Result } from '../audio/cloud.ts'

const connect = (name: string) => api.runtime.connectNative!(name)

export async function onMac() {
  return firefox && (await api.runtime.getPlatformInfo?.())?.os === 'mac'
}

export async function probe(provider: Provider, signal: AbortSignal) {
  if (!await onMac() || !await permission(true) || signal.aborted) return { error: 'consent' } as const
  return nativeRequest(connect, provider, null, undefined, signal)
}

export async function authorized(connection: Connection) {
  const current = await consent.activeConnection()
  return current?.id === connection.id && current.provider === connection.provider && current.mode === connection.mode &&
    (current.mode === 'manual' || (connection.mode === 'native' && current.revision === connection.revision)) &&
    await permission(current.mode === 'native')
}

export async function exchange(connection: Connection, request: Operation, signal: AbortSignal,
  cached?: () => Reply | undefined): Promise<Result> {
  const delivery = { request, signal, authorized: () => authorized(connection) }
  if (connection.mode === 'manual') {
    const hit = cached?.()
    if (hit) return hit
    const reply = await relay(connection.code, connection.provider, delivery)
    return reply === 'paired' ? { error: 'setup' } : reply
  }
  if (!await onMac()) return { error: 'companion' }
  const result = await nativeRequest(connect, connection.provider, {
    ...delivery, revision: connection.revision, cached
  })
  if ('revision' in result) return { error: 'protocol' }
  return result
}

// Options can ask about a provider, never send a speech request on this channel.
export type Inspection = Result | NativeStatus
export const inspectionPort = 'pronuntia:companion'
