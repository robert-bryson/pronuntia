import { readFileSync, realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import { archive } from './archive.ts'
import { icons } from './artifacts.ts'
import type { compile } from './catalog.ts'

const extraInputs = ['package-lock.json', 'package.json', 'tsconfig.json', '.nvmrc', 'LICENSE', 'PRIVACY.md',
  'docs/FIREFOX-BUILD.md', 'src/extension/consent.html', ...Object.values(icons).map(file => 'src/' + file)]

// Follow import edges instead of archiving the working directory. Include only
// build entry points, their local inputs and the explicit file reads.
export async function firefoxSource(data: ReturnType<typeof compile>, root = process.cwd()) {
  root = realpathSync(root)
  const graph = await build({
    absWorkingDir: root,
    entryPoints: ['scripts/build.ts', 'src/main.ts', 'src/extension/background.ts', 'src/extension/consent.ts'],
    bundle: true, write: false,
    outdir: 'dist/source-graph', platform: 'node', format: 'esm', packages: 'external', metafile: true
  })
  const files: Record<string, Buffer> = {}
  const inputs = new Set([...Object.keys(graph.metafile.inputs), ...extraInputs])
  for (const path of inputs) {
    const source = resolve(root, path)
    const allowed = extraInputs.includes(path) || /^(?:src|scripts|contracts)\/[\w./-]+\.(?:ts|json)$/.test(path)
    if (!allowed || path.split('/').includes('..') || realpathSync(source) !== source) {
      throw new Error('Unexpected extension input ' + path)
    }
    files[path === 'docs/FIREFOX-BUILD.md' ? 'README.md' : path] = readFileSync(source)
  }
  // Preserve the compiler's lexical input order, including entries with
  // several variants. Empty catalogs still require the entries directory.
  files['catalog/entries/.keep'] = Buffer.alloc(0)
  for (const [i, entry] of data.reviewedEntries.entries()) {
    const file = 'catalog/entries/' + String(i).padStart(8, '0') + '.json'
    files[file] = Buffer.from(JSON.stringify(entry, null, 2) + '\n')
  }
  for (const [path, bytes] of data.audio) files['catalog/' + path] = bytes
  return archive(files)
}
