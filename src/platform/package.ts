import type { Catalog } from '../core/resolve.ts'
import { mediaPort } from '../audio/media.ts'

declare const __CATALOG__: Catalog
declare const __HAS_MEDIA__: boolean
declare const chrome: { runtime: { getURL(file: string): string } }

export const catalog = __CATALOG__
export const media = __HAS_MEDIA__ ? mediaPort(file => chrome.runtime.getURL(file)) : null
