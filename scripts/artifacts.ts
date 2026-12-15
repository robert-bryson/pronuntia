import { readFileSync } from 'node:fs'
import { build } from 'esbuild'
import pkg from '../package.json' with { type: 'json' }
import type { compile } from './catalog.ts'
import type { Catalog } from '../src/core/resolve.ts'

const matches = ['https://www.inaturalist.org/*', 'https://inaturalist.org/*']
const name = 'Pronuntia'
export const userscriptFile = pkg.name + '.user.js'
// This ID identifies the same add-on across builds and future signed releases.
const gecko = {
  id: '{67bd5ebf-5943-4784-84fe-b77d8578a0ab}',
  data_collection_permissions: { required: ['none'] }
}

async function bundle(catalog: Catalog, extension: boolean, includeMedia: boolean) {
  const result = await build({
    entryPoints: ['src/main.ts'],
    format: 'iife',
    bundle: true,
    platform: 'browser',
    target: ['chrome120', 'firefox121'],
    minifySyntax: true,
    legalComments: 'none',
    write: false,
    define: {
      __EXTENSION__: String(extension), __HAS_MEDIA__: String(includeMedia),
      __CATALOG__: JSON.stringify(catalog)
    }
  })
  return result.outputFiles[0]!.text
}

export async function artifacts(data: ReturnType<typeof compile>) {
  const files = new Map<string, Buffer>()
  const clips = [...data.audio.keys()].sort()
  const manifest = {
    manifest_version: 3, name, description: pkg.description, version: pkg.version,
    permissions: ['storage'],
    content_scripts: [{ matches, js: ['content.js'], run_at: 'document_idle', all_frames: false }],
    web_accessible_resources: clips.length ? [{ resources: clips, matches }] : undefined
  }
  const header = [
    '==UserScript==', '@name ' + name + ' (local)', '@namespace urn:' + pkg.name + ':local',
    '@version ' + pkg.version, '@description ' + pkg.description,
    ...matches.map(match => '@match ' + match),
    '@license MIT', '@grant none', '@noframes', '@run-at document-idle', '==/UserScript=='
  ].map(line => '// ' + line + '\n').join('')
  const speech = await bundle(data.speechOnly, false, false)
  const extension = await bundle(data.catalog, true, clips.length > 0)
  const license = readFileSync('LICENSE')
  const privacy = readFileSync('PRIVACY.md')
  const targets = {
    chromium: manifest,
    firefox: { ...manifest, browser_specific_settings: { gecko } }
  }
  for (const [target, config] of Object.entries(targets)) {
    const prefix = target + '/'
    files.set(prefix + 'manifest.json', Buffer.from(JSON.stringify(config, null, 2) + '\n'))
    files.set(prefix + 'content.js', Buffer.from(extension))
    files.set(prefix + 'CREDITS.txt', Buffer.from(data.credits + '\n'))
    files.set(prefix + 'LICENSE', license)
    files.set(prefix + 'PRIVACY.md', privacy)
    for (const [file, bytes] of data.audio) files.set(prefix + file, bytes)
  }
  files.set(userscriptFile, Buffer.from(header + '/*\n' + license.toString() + '*/\n' + speech))
  return files
}
