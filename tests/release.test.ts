import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import pkg from '../package.json' with { type: 'json' }
import { writeAssets } from '../scripts/archive.ts'
import { release } from '../scripts/release.ts'

const tag = 'v' + pkg.version
const push = {
  GITHUB_REPOSITORY: 'example/pronuntia', GITHUB_REF: 'refs/tags/' + tag,
  GITHUB_EVENT_NAME: 'push', GITHUB_SHA: 'a'.repeat(40)
}

function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'pronuntia-release-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  writeAssets(dir, new Map([['browser.xpi', Buffer.from('verified build')]]))
  const assets = ['browser.xpi', 'SHA256SUMS'].map(name => ({
    name, state: 'uploaded', digest: 'sha256:' + createHash('sha256').update(readFileSync(join(dir, name))).digest('hex')
  }))
  const published = { tag_name: tag, draft: false, assets }
  const calls: string[][] = []
  function run(mode: 'verify' | 'publish', replies: (string | Error)[], env: NodeJS.ProcessEnv = push) {
    return release(mode, dir, env, args => {
      calls.push(args)
      const reply = replies.shift()
      if (reply instanceof Error) throw reply
      assert.ok(reply !== undefined, 'unexpected gh call')
      return reply
    })
  }
  return { dir, published, calls, run }
}

test('an existing release verifies the expected files and leaves extra uploads alone', t => {
  const { published, calls, run } = fixture(t)
  published.assets.push({ name: 'macos-source.zip', state: 'uploaded', digest: 'extra' })
  run('publish', [JSON.stringify(published)])
  assert.equal(calls.length, 1)
  assert.equal(calls[0]![0], 'api')
  assert.ok(calls[0]!.includes('--paginate'))
  assert.ok(calls[0]!.some(arg => arg.includes(JSON.stringify(tag))))
})

test('a missing release is created on the exact package tag with only the verified files', t => {
  const { calls, dir, run } = fixture(t)
  run('publish', ['', 'created'])
  assert.equal(calls.length, 2)
  const create = calls[1]!
  assert.deepEqual(create.slice(0, 3), ['release', 'create', tag])
  assert.ok(create.includes('--verify-tag'))
  assert.equal(create[create.indexOf('--target') + 1], push.GITHUB_SHA)
  assert.equal(create[create.indexOf('--notes-file') + 1], 'docs/RELEASE.md')
  assert.deepEqual(create.filter(arg => arg.startsWith(dir)).sort(), ['SHA256SUMS', 'browser.xpi'].map(name => join(dir, name)))
})

test('manual verification can never create a release, even if the package tag is missing', t => {
  const { published, calls, run } = fixture(t)
  const manual = { ...push, GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: 'refs/heads/main' }
  run('verify', [JSON.stringify(published)], manual)
  assert.throws(() => run('verify', [''], manual), /No published release/)
  assert.throws(() => run('publish', [], manual), /tag push/)
  assert.throws(() => run('publish', [], { ...push, GITHUB_REF: push.GITHUB_REF + '-other' }), /tag push/)
  assert.deepEqual(calls.map(args => args[0]), ['api', 'api'])
})

test('missing build inputs or repository details stop the job before GitHub access', t => {
  const { dir, calls, run } = fixture(t)
  assert.throws(() => run('verify', [], {}), /GITHUB_REPOSITORY/)
  assert.throws(() => run('publish', [], { ...push, GITHUB_SHA: '' }), /tag push/)
  rmSync(join(dir, 'SHA256SUMS'))
  assert.throws(() => run('publish', []), /SHA256SUMS/)
  assert.equal(calls.length, 0)
})

test('lookup errors, incomplete releases and changed bytes cannot trigger publication', t => {
  const { published, calls, run } = fixture(t)
  const [browser, sums] = published.assets
  assert.throws(() => run('publish', [Error('permission denied')]), /permission denied/)
  assert.throws(() => run('publish', ['invalid response']), SyntaxError)
  assert.throws(() => run('publish', [JSON.stringify({ ...published, tag_name: tag + '-other' })]), /Unexpected release/)
  assert.throws(() => run('publish', [JSON.stringify({ ...published, draft: true })]), /draft/i)
  for (const assets of [[browser], [sums], [{ ...browser, digest: 'different' }, sums], [browser, { ...sums, state: 'new' }]]) {
    assert.throws(() => run('publish', [JSON.stringify({ ...published, assets })]), /browser.xpi|SHA256SUMS/)
  }
  assert.ok(calls.every(args => args[0] === 'api'))
})

test('a concurrent publisher must have uploaded the same verified files', t => {
  const { published, run, calls } = fixture(t)
  run('publish', ['', Error('already exists'), JSON.stringify(published)])
  assert.throws(() => run('publish', ['', Error('upload failed'), '']), /upload failed/)
  assert.throws(() => run('publish', ['', Error('already exists'), JSON.stringify({ ...published, assets: [] })]), /SHA256SUMS|browser.xpi/)
  assert.equal(calls.filter(args => args[0] === 'release').length, 3)
})
