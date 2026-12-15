import type { Catalog } from '../core/resolve.ts'
import { mediaPort } from '../audio/media.ts'
import type { StorageArea } from './preferences.ts'

declare const __CATALOG__: Catalog
declare const __HAS_MEDIA__: boolean
declare const __EXTENSION__: boolean
declare const chrome: { runtime: { getURL(file: string): string }; storage?: { local: StorageArea } }
declare const browser: { storage?: { local: StorageArea } }

function extensionStorage() {
  try {
    if (typeof browser !== 'undefined') return browser.storage?.local
    if (typeof chrome !== 'undefined') return chrome.storage?.local
  } catch { /* No access in this context. Keep settings in memory. */ }
}

export const catalog = __CATALOG__
export const storage = __EXTENSION__ ? extensionStorage() : undefined
export const media = __HAS_MEDIA__ ? mediaPort(file => chrome.runtime.getURL(file)) : null
