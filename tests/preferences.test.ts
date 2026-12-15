import { test } from 'node:test'
import assert from 'node:assert/strict'
import { preferences, defaults, type Preferences, type StorageArea } from '../src/platform/preferences.ts'

function fixture(initial?: unknown) {
  let record: Record<string, unknown> = { pronuntiaPreferences: initial }
  const area: StorageArea = {
    async get() { return record },
    async set(next) { record = next }
  }
  return { area, get record() { return record } }
}
const chosen: Preferences = { ...defaults, voice: 'voice:1', playback: 'speech', speed: 'slow' }

test('settings persist across reloads and reset only the extension keys', async () => {
  const f = fixture({ ...chosen, history: ['sensitive'] })
  const store = preferences(f.area, () => {})
  assert.deepEqual(store.value, defaults)
  await store.load()
  assert.deepEqual(store.value, chosen)
  await store.save({ ...chosen, voice: 'voice:2' })
  assert.deepEqual(f.record, { pronuntiaPreferences: { ...chosen, voice: 'voice:2' } })
  const reopened = preferences(f.area, () => {})
  await reopened.load()
  assert.equal(reopened.value.voice, 'voice:2')
  await reopened.save(defaults)
  assert.deepEqual(f.record, { pronuntiaPreferences: defaults })
})

test('a pending read cannot replace an early edit, and writes finish in order', async () => {
  const writes: string[] = []
  let release!: () => void
  const pause = new Promise<void>(resolve => { release = resolve })
  const store = preferences({
    async get() { await pause; return { pronuntiaPreferences: chosen } },
    async set(values) {
      const voice = values.pronuntiaPreferences!.voice
      if (voice === 'first') await pause
      writes.push(voice)
    }
  }, () => {})
  const loaded = store.load()
  store.save({ ...chosen, voice: 'first' })
  const reset = store.save(defaults)
  release()
  await Promise.all([loaded, reset])
  assert.deepEqual(writes, ['first', ''])
  assert.deepEqual(store.value, defaults)
})

test('invalid or future settings are never used', async () => {
  for (const raw of [true, null, {}, { ...chosen, speed: 'huge' }, { ...chosen, voice: 7 },
    { ...chosen, version: 2 }, { ...chosen, playback: 'remote' }]) {
    const store = preferences(fixture(raw).area, () => {})
    await store.load()
    assert.deepEqual(store.value, defaults)
    assert.match(store.message, /Invalid/)
  }
})

test('storage failures keep the current selection usable in memory', async () => {
  const store = preferences({
    async get() { throw Error('denied') },
    async set() { throw Error('quota') }
  }, () => {})
  await store.load()
  assert.match(store.message, /read/)
  await store.save(chosen)
  assert.deepEqual(store.value, chosen)
  assert.match(store.message, /this page only/)
  const session = preferences(undefined, () => {})
  await session.load()
  await session.save(chosen)
  assert.equal(session.persistent, false)
  assert.deepEqual(session.value, chosen)
})

test('disposing while storage loads prevents updates to a new panel', async () => {
  let calls = 0
  const store = preferences(fixture(chosen).area, () => calls++)
  const loading = store.load()
  store.dispose()
  await loading
  await store.save(chosen)
  assert.equal(calls, 0)
  assert.deepEqual(store.value, defaults)
})
