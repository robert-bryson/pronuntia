import { readFileSync } from 'node:fs'
import { build } from 'esbuild'
import { readCatalog } from './catalog.ts'
import { listeningSamples } from '../tools/listening/samples.ts'

// A separate entry point keeps draft data out of the distribution build.
export async function listeningPage(samples = listeningSamples(readCatalog().records)) {
  const html = readFileSync('tools/listening/index.html', 'utf8')
  const js = (await build({
    entryPoints: ['tools/listening/main.ts'], bundle: true, platform: 'browser', format: 'iife',
    define: { __SAMPLES__: JSON.stringify(samples) },
    target: ['chrome120', 'firefox121'], write: false, legalComments: 'none'
  })).outputFiles[0]!.text
  return html.replace('<!-- LISTENING_SCRIPT -->', () => '<script>' + js.replace(/<\/script/gi, '<\\/script') + '</script>')
}
