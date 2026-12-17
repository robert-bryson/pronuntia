import type { Catalog } from '../core/resolve.ts'
import { mediaPort } from '../audio/media.ts'
import { cloudPort } from '../audio/pcm.ts'
import { providers, type Provider } from '../audio/cloud.ts'
import type { SpeechChannel } from '../extension/api.ts'
import type { PreferenceStore, StorageArea } from './preferences.ts'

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
  async open(provider?: Provider) {
    const message = provider ? 'pronuntia:setup:' + provider : 'pronuntia:open-consent'
    if (await runtime().sendMessage(message) !== true) throw Error('Settings unavailable')
  },
  async allowed() { return !__FIREFOX__ || await runtime().sendMessage('pronuntia:check-consent') === true },
  cloud: (provider: Provider, store: PreferenceStore) =>
    cloudPort(provider, () => runtime().connect({ name: 'pronuntia:' + provider }), () => ({
      selectionId: store.selectionId, voice: store.value[providers[provider].field],
      reuseAudio: provider === 'openai' && store.value.reuseAudio
    }))
} : undefined
export const media = __HAS_MEDIA__ ? mediaPort(file => chrome.runtime.getURL(file)) : null
