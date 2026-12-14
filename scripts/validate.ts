import { loadCatalog } from './catalog.ts'

const { catalog } = loadCatalog()
console.log('Validated catalog. Reviewed records:', Object.keys(catalog.byId).length)
