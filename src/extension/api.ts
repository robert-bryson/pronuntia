import { consentStore, type ConsentStorage } from '../platform/consent.ts'
import type { NativePort } from './native.ts'

type DataPermissions = { data_collection?: string[]; permissions?: string[] }
type Sender = { id?: string; url?: string; frameId?: number; tab?: { incognito?: boolean } }
export type SpeechChannel = {
  name: string
  sender?: Sender
  onMessage: { addListener(listener: (message: unknown) => void): void }
  onDisconnect: { addListener(listener: () => void): void }
  postMessage(message: unknown): void
  disconnect(): void
}
export type ExtensionAPI = {
  tabs: { create(options: { url: string }): Promise<unknown> }
  runtime: {
    id: string
    connectNative?(name: string): NativePort
    connect?(options: { name: string }): SpeechChannel
    getPlatformInfo?(): Promise<{ os: string }>
    getURL(path: string): string
    openOptionsPage(): Promise<void>
    onMessage: { addListener(listener: (msg: unknown, sender: Sender, respond: (result: boolean) => void) => boolean): void }
    onConnect: { addListener(listener: (port: SpeechChannel) => void): void }
  }
  permissions: {
    getAll(): Promise<DataPermissions>
    request(permission: DataPermissions): Promise<boolean>
    onRemoved: { addListener(listener: (changes: DataPermissions) => void): void }
  }
  storage: ConsentStorage
}

declare const __FIREFOX__: boolean
declare const browser: ExtensionAPI
declare const chrome: ExtensionAPI
export const firefox = __FIREFOX__
export const api = firefox ? browser : chrome
export const consent = consentStore(api.storage)
export async function permission(native = false) {
  if (!firefox) return !native
  const grants = await api.permissions.getAll()
  return grants.data_collection?.includes('websiteContent') === true &&
    (!native || grants.permissions?.includes('nativeMessaging') === true)
}
