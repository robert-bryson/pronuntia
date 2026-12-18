import { readFileSync } from 'node:fs'
import { build } from 'esbuild'
import pkg from '../package.json' with { type: 'json' }
import type { compile } from './catalog.ts'
import type { Catalog } from '../src/core/resolve.ts'
import { relayPort } from '../src/audio/cloud.ts'
import { identity } from '../src/extension/identity.ts'

const matches = ['https://www.inaturalist.org/*', 'https://inaturalist.org/*']
const name = 'Pronuntia'
export const userscriptFile = pkg.name + '.user.js'
export const icons = Object.fromEntries([16, 32, 48, 64, 96, 128].map(size => [size, 'icons/' + size + '.png']))
// This ID identifies the same add-on across builds and future signed releases.
const gecko = {
  id: identity.extension,
  strict_min_version: '142.0',
  data_collection_permissions: { required: ['none'], optional: ['websiteContent'] }
}

async function bundle(catalog: Catalog, target: 'userscript' | 'chromium' | 'firefox', includeMedia: boolean,
  entry = 'src/main.ts') {
  const result = await build({
    entryPoints: [entry],
    format: 'iife',
    bundle: true,
    platform: 'browser',
    target: ['chrome120', 'firefox121'],
    minifySyntax: true,
    legalComments: 'none',
    write: false,
    define: {
      __EXTENSION__: String(target !== 'userscript'), __FIREFOX__: String(target === 'firefox'),
      __HAS_MEDIA__: String(includeMedia),
      __CATALOG__: JSON.stringify(catalog)
    }
  })
  return result.outputFiles[0]!.text
}

export async function artifacts(data: ReturnType<typeof compile>) {
  const files = new Map<string, Buffer>()
  const clips = [...data.audio.keys()].sort()
  const manifest = {
    manifest_version: 3, name, description: pkg.description, version: pkg.version, icons,
    permissions: ['storage'],
    // Firefox's default upgrade-insecure-requests breaks the loopback socket.
    // Limit extension connections to that one local endpoint.
    content_security_policy: {
      extension_pages: "script-src 'self'; object-src 'none'; connect-src ws://127.0.0.1:" + relayPort + "/speech"
    },
    content_scripts: [{ matches, js: ['content.js'], run_at: 'document_idle', all_frames: false }],
    web_accessible_resources: clips.length ? [{ resources: clips, matches }] : undefined
  }
  const header = [
    '==UserScript==', '@name ' + name + ' (local)', '@namespace urn:' + pkg.name + ':local',
    '@version ' + pkg.version, '@description ' + pkg.description,
    ...matches.map(match => '@match ' + match),
    '@license MIT', '@grant none', '@noframes', '@run-at document-idle', '==/UserScript=='
  ].map(line => '// ' + line + '\n').join('')
  const speech = await bundle(data.speechOnly, 'userscript', false)
  const license = readFileSync('LICENSE')
  const privacy = readFileSync('PRIVACY.md')
  const withOptions = { ...manifest, options_ui: { page: 'consent.html', open_in_tab: true } }
  const targets = {
    chromium: { ...withOptions, background: { service_worker: 'background.js' } },
    firefox: {
      ...withOptions, browser_specific_settings: { gecko },
      optional_permissions: ['nativeMessaging'],
      background: { scripts: ['background.js'] }
    }
  }
  for (const target of ['chromium', 'firefox'] as const) {
    const config = targets[target]
    const extension = await bundle(data.catalog, target, clips.length > 0)
    const prefix = target + '/'
    files.set(prefix + 'manifest.json', Buffer.from(JSON.stringify(config, null, 2) + '\n'))
    for (const path of Object.values(icons)) files.set(prefix + path, readFileSync('src/' + path))
    files.set(prefix + 'content.js', Buffer.from(extension))
    files.set(prefix + 'consent.html', readFileSync('src/extension/consent.html'))
    for (const module of ['consent', 'background']) {
      const code = await bundle(data.catalog, target, false, 'src/extension/' + module + '.ts')
      files.set(prefix + module + '.js', Buffer.from(code))
    }
    files.set(prefix + 'CREDITS.txt', Buffer.from(data.credits + '\n'))
    files.set(prefix + 'LICENSE', license)
    files.set(prefix + 'PRIVACY.md', privacy)
    for (const [file, bytes] of data.audio) files.set(prefix + file, bytes)
  }
  files.set(userscriptFile, Buffer.from(header + '/*\n' + license.toString() + '*/\n' + speech))
  return files
}
