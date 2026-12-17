import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { compileMac, version } from './mac-build.ts'
import { identity } from '../src/extension/identity.ts'

if (process.platform !== 'darwin') throw Error('The companion requires a macOS build host.')
const work = mkdtempSync(join(tmpdir(), 'pronuntia-build-'))
const output = resolve('dist/macos')
const app = join(output, 'Pronuntia Companion.app')
const executable = join(app, 'Contents/MacOS/Pronuntia')
const arch = process.arch === 'arm64' ? 'arm64' : 'x86_64'
const certificate = process.env.PRONUNTIA_SIGNING_IDENTITY || '-'
const name = 'pronuntia-' + version + '-macos-' + arch + '.zip'
const run = (file: string, args: string[]) => execFileSync('/usr/bin/' + file, args, { stdio: 'inherit' })

try {
  const binary = compileMac(work, 'app')
  rmSync(output, { force: true, recursive: true })
  mkdirSync(join(app, 'Contents/MacOS'), { recursive: true })
  copyFileSync(binary, executable)
  const info = join(app, 'Contents/Info.plist')
  writeFileSync(info, JSON.stringify({
    CFBundleName: 'Pronuntia Companion', CFBundleDisplayName: 'Pronuntia Companion',
    CFBundleIdentifier: identity.host, CFBundleExecutable: 'Pronuntia', CFBundlePackageType: 'APPL',
    CFBundleVersion: version, CFBundleShortVersionString: version,
    LSMinimumSystemVersion: '13.0', NSHighResolutionCapable: true
  }))
  run('plutil', ['-convert', 'xml1', info])
  run('codesign', ['--force', '--sign', certificate, '--options', 'runtime',
    certificate === '-' ? '--timestamp=none' : '--timestamp', app])
  run('codesign', ['--verify', '--strict', app])

  // The packaged binary must refuse an untrusted launch before consulting Keychain.
  const payload = Buffer.from(JSON.stringify({ v: 1, id: crypto.randomUUID(), kind: 'status', provider: 'azure' }))
  const length = Buffer.alloc(4)
  length.writeUInt32LE(payload.length)
  const reply = execFileSync(executable, [join(work, 'unregistered.json'), identity.extension],
    { input: Buffer.concat([length, payload]), timeout: 10000 })
  assert.equal(reply.readUInt32LE(), reply.length - 4)
  assert.equal(JSON.parse(reply.subarray(4).toString()).error, 'launcher')

  run('ditto', ['-c', '-k', '--keepParent', app, join(output, name)])
  const hash = createHash('sha256').update(readFileSync(join(output, name))).digest('hex')
  writeFileSync(join(output, 'SHA256SUMS'), hash + '  ' + name + '\n')
  console.log('Verified the app signature and rejection of a direct launch. Built ' + name)
  if (certificate === '-') console.log('Local ad hoc signature only. This build has no Developer ID or notarization.')
} finally { rmSync(work, { recursive: true, force: true }) }
