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

export async function authorized(connection: Connection): Promise<Connection | undefined> {
  const current = await consent.activeConnection()
  if (current?.id !== connection.id || current.provider !== connection.provider) return
  if (current.mode === 'manual' ? connection.mode !== 'manual' || current.code !== connection.code :
    connection.mode !== 'native' || current.revision !== connection.revision) return
  if (await permission(current.mode === 'native')) return current
}

export async function exchange(connection: Connection, request: Operation, signal: AbortSignal,
  cached?: (current: Connection) => Reply | undefined): Promise<Result> {
  let current: Connection | undefined
  const delivery = {
    request, signal,
    async authorized() {
      current = await authorized(connection)
      return !!current
    },
    cached: () => current && cached?.(current)
  }
  if (connection.mode === 'manual') {
    const reply = await relay(connection.code, connection.provider, delivery)
    return reply === 'paired' ? { error: 'setup' } : reply
  }
  if (!await onMac()) return { error: 'companion' }
  const result = await nativeRequest(connect, connection.provider, {
    ...delivery, revision: connection.revision
  })
  if ('revision' in result) return { error: 'protocol' }
  return result
}

// Options can ask about a provider, never send a speech request on this channel.
export type Inspection = Extract<Result, { error: string }> | NativeStatus | { ready: true; voice: string }
export const inspectionPort = 'pronuntia:companion'
