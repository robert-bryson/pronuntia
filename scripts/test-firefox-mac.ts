import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { build } from 'esbuild'
import { testIdentity } from '../src/extension/identity.ts'
import { compileMac } from './mac-build.ts'

// web-ext supplies a fresh profile and removes it on exit. The fixture never links the providers.
type Runner = { exit(): Promise<void> }
const webExt: { cmd: { run(options: object): Promise<Runner> } } = createRequire(import.meta.url)('web-ext')
const work = mkdtempSync(join(realpathSync(tmpdir()), 'Pronuntia Firefox '))
const path = join(homedir(), 'Library/Application Support/Mozilla/NativeMessagingHosts', testIdentity.host + '.json')
const sourceDir = join(work, 'extension')
const prefix = '/' + crypto.randomUUID() + '/'
let finish!: (value: string) => void
const result = new Promise<string>(resolve => { finish = resolve })
const server = createServer((req, res) => {
  if (!req.url?.startsWith(prefix)) return res.writeHead(404).end()
  res.writeHead(204).end()
  finish(req.url.slice(prefix.length))
})
let registration: string | undefined
let runner: Runner | undefined
let timer: NodeJS.Timeout | undefined
try {
  const executable = compileMac(join(work, 'Fixture Companion.app/Contents/MacOS'), 'fixture')
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const origin = 'http://127.0.0.1:' + address.port
  await build({
    entryPoints: ['tests/firefox-native.ts'], bundle: true, outfile: join(sourceDir, 'test.js'),
    define: { RESULT_URL: JSON.stringify(origin + prefix) }
  })
  writeFileSync(join(sourceDir, 'manifest.json'), JSON.stringify({
    name: 'Pronuntia synthetic native test', version: '1.0', manifest_version: 3,
    background: { scripts: ['test.js'] }, permissions: ['nativeMessaging'],
    host_permissions: ['http://127.0.0.1/*'],
    content_security_policy: { extension_pages: "script-src 'self'; object-src 'none'; connect-src " + origin },
    browser_specific_settings: { gecko: { id: testIdentity.extension, data_collection_permissions: { required: ['none'] } } }
  }))
  const manifest = JSON.stringify({
    name: testIdentity.host, description: 'Pronuntia Companion for Firefox', type: 'stdio',
    path: executable, allowed_extensions: [testIdentity.extension]
  })
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  writeFileSync(path, manifest, { flag: 'wx', mode: 0o600 })
  registration = manifest
  runner = await webExt.cmd.run({
    sourceDir, noReload: true, noInput: true, firefox: '/Applications/Firefox.app/Contents/MacOS/firefox',
    args: ['-headless'], startUrl: ['about:blank']
  })
  timer = setTimeout(() => finish('timeout'), 35000)
  assert.equal(await result, 'passed')
  console.log('Firefox started the synthetic host twice and received the full clip.')
} finally {
  clearTimeout(timer)
  server.close()
  try {
    if (registration && readFileSync(path, 'utf8') === registration) rmSync(path)
  } finally {
    try { await runner?.exit() } finally { rmSync(work, { recursive: true, force: true }) }
  }
}
