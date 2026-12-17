import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { compileMac } from './mac-build.ts'
import { testIdentity } from '../src/extension/identity.ts'
import { nativeRequest, type NativePort } from '../src/extension/native.ts'
import { maxBytes } from '../src/audio/cloud.ts'

const work = mkdtempSync(join(tmpdir(), 'Pronuntia test '))
function launch(path: string, extension = testIdentity.extension) {
  const child = spawn(path, ['fixture.json', extension], { stdio: 'pipe', timeout: 6000 })
  const done = once(child, 'close')
  let receive: (value: unknown) => void
  let drop: () => void
  let pending = Buffer.alloc(0)
  child.on('close', () => drop?.())
  child.stdout.on('data', data => {
    pending = Buffer.concat([pending, data])
    while (pending.length >= 4) {
      const size = pending.readUInt32LE()
      assert.ok(size > 0 && size < 1_000_000)
      if (pending.length < 4 + size) return
      receive(JSON.parse(pending.subarray(4, 4 + size).toString()))
      pending = pending.subarray(4 + size)
    }
  })
  const port: NativePort = {
    onMessage: { addListener(fn) { receive = fn } }, onDisconnect: { addListener(fn) { drop = fn } },
    disconnect() { child.stdin.end() },
    postMessage(frame) {
      const body = Buffer.from(JSON.stringify(frame))
      const length = Buffer.alloc(4)
      length.writeUInt32LE(body.length)
      child.stdin.write(length.subarray(0, 1))
      child.stdin.write(Buffer.concat([length.subarray(1), body.subarray(0, 7)]))
      child.stdin.write(body.subarray(7))
    }
  }
  return { port, done }
}

function testCompanion(coverage: boolean) {
  const binary = compileMac(work, coverage ? 'coverage' : 'tests')
  if (!coverage) return execFileSync(binary, [], { stdio: 'inherit' })
  const raw = join(work, 'unit.profraw')
  const data = join(work, 'unit.profdata')
  execFileSync(binary, [], { stdio: 'inherit', env: { ...process.env, LLVM_PROFILE_FILE: raw } })
  execFileSync('/usr/bin/xcrun', ['llvm-profdata', 'merge', '-sparse', raw, '-o', data], { stdio: 'inherit' })
  // Host runs separately in the pipe fixture. This report covers only unit tests.
  execFileSync('/usr/bin/xcrun', ['llvm-cov', 'report', binary, '-instr-profile', data,
    '-ignore-filename-regex=(Build|Tests|Host)\\.swift|KeychainAccess\\.h'], { stdio: 'inherit' })
}

try {
  const binary = compileMac(work, 'fixture')
  async function status(id?: string) {
    const { port, done } = launch(binary, id)
    const reply = await nativeRequest(() => port, 'azure', null, testIdentity.host)
    assert.deepEqual(await done, [0, null])
    return reply
  }
  assert.deepEqual(await status('other@invalid'), { error: 'launcher' })
  const local = await status()
  assert.ok('revision' in local)
  const { port, done } = launch(binary)
  const result = await nativeRequest(() => port, 'azure', {
    revision: local.revision, request: { text: 'Quercus × alvordiana', voice: 'en-US-JennyNeural', rate: 0.9 },
    signal: new AbortController().signal, authorized: async () => true
  }, testIdentity.host)
  assert.ok('pcm' in result, JSON.stringify('error' in result ? result : {}))
  assert.ok(Buffer.from(result.pcm, 'base64').equals(Buffer.alloc(maxBytes, 4)))
  assert.deepEqual(await done, [0, null])
  const slow = launch(binary)
  const stop = new AbortController()
  const send = slow.port.postMessage
  slow.port.postMessage = frame => {
    send(frame)
    if ((frame as { kind: string }).kind === 'request') setTimeout(() => stop.abort(), 100)
  }
  const cancelled = await nativeRequest(() => slow.port, 'azure', {
    revision: local.revision, request: { text: 'Wait for disconnect', voice: 'en-US-JennyNeural', rate: 1 },
    signal: stop.signal, authorized: async () => true
  }, testIdentity.host)
  assert.deepEqual(cancelled, { error: 'consent' })
  assert.deepEqual(await slow.done, [0, null])
  console.log('Swift fixture passed ID, status, split writes, full clip, cancellation and exit checks.')
  if (!process.argv.includes('--fixture-only')) testCompanion(process.argv.includes('--coverage'))
} finally { rmSync(work, { recursive: true, force: true }) }
