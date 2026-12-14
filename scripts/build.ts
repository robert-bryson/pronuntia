import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { artifacts, userscriptFile } from './artifacts.ts'
import { loadCatalog } from './catalog.ts'

const data = loadCatalog()
const files = await artifacts(data)
rmSync('dist', { recursive: true, force: true })
for (const [path, buffer] of files) {
  const dest = join('dist', path)
  mkdirSync(dirname(dest), { recursive: true })
  writeFileSync(dest, buffer)
}
console.log('Built dist/chromium, dist/firefox and dist/' + userscriptFile + ' with', data.audio.size, 'recordings.')
