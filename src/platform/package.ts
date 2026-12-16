import type { Catalog } from '../core/resolve.ts'
import { mediaPort } from '../audio/media.ts'
import { openAIPort } from '../audio/pcm.ts'
import type { SpeechChannel } from '../extension/api.ts'
import type { Preferences, StorageArea } from './preferences.ts'

declare const __CATALOG__: Catalog
declare const __HAS_MEDIA__: boolean
declare const __EXTENSION__: boolean
declare const __FIREFOX__: boolean
type Platform = {
  storage?: { local: StorageArea }
  runtime: {
    getURL(file: string): string
    sendMessage(message: string): Promise<unknown>
    connect(settings: { name: string }): SpeechChannel
  }
}
declare const chrome: Platform
declare const browser: Platform

function extensionStorage() {
  try {
    if (typeof browser !== 'undefined') return browser.storage?.local
    if (typeof chrome !== 'undefined') return chrome.storage?.local
  } catch { /* No access in this context. Keep settings in memory. */ }
}

export const catalog = __CATALOG__
export const storage = __EXTENSION__ ? extensionStorage() : undefined
const runtime = () => (__FIREFOX__ ? browser : chrome).runtime
export const remoteAccess = __EXTENSION__ ? {
  firefox: __FIREFOX__,
  async open() {
    if (await runtime().sendMessage('pronuntia:open-consent') !== true) throw Error('Settings unavailable')
  },
  async allowed() { return !__FIREFOX__ || await runtime().sendMessage('pronuntia:check-consent') === true },
  openai: (preferences: () => Readonly<Preferences>) =>
    openAIPort(() => runtime().connect({ name: 'pronuntia:openai' }), preferences)
} : undefined
export const media = __HAS_MEDIA__ ? mediaPort(file => chrome.runtime.getURL(file)) : null
