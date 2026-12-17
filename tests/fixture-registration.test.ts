import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { registerFixture } from '../scripts/fixture-registration.ts'

test('the Firefox fixture removes only the unchanged registration it created', t => {
  const folder = mkdtempSync(join(tmpdir(), 'pronuntia-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const path = join(folder, 'fixture.json')
  const clean = registerFixture(path, 'mine')
  assert.throws(() => registerFixture(path, 'other'), { code: 'EEXIST' })
  clean()
  clean()
  assert.equal(existsSync(path), false)

  const changed = registerFixture(path, 'mine')
  writeFileSync(path, 'changed')
  changed()
  assert.equal(readFileSync(path, 'utf8'), 'changed')
  rmSync(path)
  const replaced = registerFixture(path, 'mine')
  renameSync(path, path + '.old')
  writeFileSync(path, 'mine')
  replaced()
  assert.equal(existsSync(path), true)
})

test('a Firefox startup interruption or early exit leaves no fixture registration', t => {
  const folder = mkdtempSync(join(tmpdir(), 'pronuntia-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const path = join(folder, 'fixture.json')
  for (const [signal, status] of [['SIGINT', 130], ['SIGTERM', 143], ['timeout', 1]] as const) {
    const child = spawnSync(process.execPath, ['--input-type=module', '-e', `
      import { registerFixture } from './scripts/fixture-registration.ts'
      registerFixture(process.argv[1], 'owned')
      if (process.argv[2] === 'timeout') process.exit(1)
      process.emit(process.argv[2])
    `, path, signal], { timeout: 5000, encoding: 'utf8' })
    assert.equal(child.status, status, child.stderr)
    assert.equal(existsSync(path), false)
  }
})
