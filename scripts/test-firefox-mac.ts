import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { build } from 'esbuild'
import { testIdentity } from '../src/extension/identity.ts'
import { compileMac } from './mac-build.ts'
import { registerFixture } from './fixture-registration.ts'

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
const removeWork = () => rmSync(work, { recursive: true, force: true })
process.once('exit', removeWork)
let unregister: (() => void) | undefined
let runner: Runner | undefined
let timer: NodeJS.Timeout | undefined
try {
  const binary = compileMac(join(work, 'Fixture Companion.app/Contents/MacOS'), 'fixture')
  // Foundation can spell /private/var as /var. Register the exact path the host verifies.
  const executable = execFileSync(binary, ['--registration-path'], { encoding: 'utf8', timeout: 5000 }).trimEnd()
  assert.equal(realpathSync(executable), realpathSync(binary))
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
  unregister = registerFixture(path, manifest)
  timer = setTimeout(() => {
    console.error('Firefox did not complete the native test in 50 seconds.')
    process.exit(1)
  }, 50000)
  runner = await webExt.cmd.run({
    sourceDir, noReload: true, noInput: true, firefox: '/Applications/Firefox.app/Contents/MacOS/firefox',
    args: ['-headless'], startUrl: ['about:blank']
  })
  assert.equal(await result, 'passed')
  console.log('Firefox started the synthetic host twice and received the full clip.')
} finally {
  server.close()
  try {
    unregister?.()
    await runner?.exit()
  } finally {
    clearTimeout(timer)
    process.off('exit', removeWork)
    removeWork()
  }
}
