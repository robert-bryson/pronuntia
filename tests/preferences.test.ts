import { test } from 'node:test'
import assert from 'node:assert/strict'
import { preferences, defaults, type Preferences, type StorageArea } from '../src/platform/preferences.ts'

function fixture(initial?: unknown) {
  let record: Record<string, unknown> = { pronuntiaPreferences: initial }
  const area: StorageArea = {
    async get() { return record },
    async set(next) { record = { ...record, ...next } }
  }
  async function reopen() {
    const store = preferences(area, () => {})
    await store.load()
    return store.value
  }
  return { area, reopen, get record() { return record } }
}
const chosen: Preferences = { ...defaults, voice: 'voice:1', playback: 'speech', speed: 'slow' }

test('settings persist across reloads and reset only the extension keys', async () => {
  const f = fixture({ ...chosen, history: ['sensitive'] })
  const store = preferences(f.area, () => {})
  assert.deepEqual(store.value, defaults)
  await store.load()
  assert.deepEqual(store.value, chosen)
  await store.save({ ...chosen, voice: 'voice:2' })
  assert.deepEqual(f.record, {
    pronuntiaPreferences: defaults, 'pronuntia.v1.voice': 'voice:2',
    'pronuntia.v1.playback': 'speech', 'pronuntia.v1.speed': 'slow'
  })
  const reopened = preferences(f.area, () => {})
  await reopened.load()
  assert.equal(reopened.value.voice, 'voice:2')
  await reopened.save(defaults)
  assert.deepEqual(await f.reopen(), defaults)
  assert.deepEqual(f.record.pronuntiaPreferences, defaults)
})

test('a pending read cannot replace an early edit, and writes finish in order', async () => {
  const writes: string[] = []
  let release!: () => void
  const pause = new Promise<void>(resolve => { release = resolve })
  const store = preferences({
    async get() { await pause; return { pronuntiaPreferences: chosen } },
    async set(values) {
      const voice = values['pronuntia.v1.voice']
      assert.equal(typeof voice, 'string')
      if (voice === 'first') await pause
      writes.push(String(voice))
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

test('a speed edit during load preserves the stored voice and playback mode', async () => {
  const f = fixture({ ...chosen, speed: 'normal', history: ['private'] })
  const store = preferences(f.area, () => {})
  const load = store.load()
  const save = store.save({ speed: 'slow' })
  assert.equal(store.value.speed, 'slow')
  await Promise.all([load, save])
  assert.deepEqual(store.value, chosen)
  assert.deepEqual(await f.reopen(), chosen)
  assert.deepEqual(Object.keys(f.record), ['pronuntiaPreferences', 'pronuntia.v1.speed'])
})

test('a stale tab changes only its edited fields after another tab resets', async () => {
  const f = fixture(chosen)
  const first = preferences(f.area, () => {})
  const second = preferences(f.area, () => {})
  await Promise.all([first.load(), second.load()])
  await first.save(defaults)
  await second.save({ voice: 'new' })
  assert.deepEqual(second.value, { ...defaults, voice: 'new' })
  assert.deepEqual(await f.reopen(), second.value)
})

test('simultaneous changes in two tabs persist both independent edits', async () => {
  const f = fixture(defaults)
  const first = preferences(f.area, () => {})
  const second = preferences(f.area, () => {})
  await Promise.all([first.load(), second.load()])
  await Promise.all([first.save({ voice: 'gb' }), second.save({ speed: 'slow' })])
  assert.deepEqual(await f.reopen(), { ...defaults, voice: 'gb', speed: 'slow' })
})

test('a failed write stays local and a later edit retries only the unsaved fields', async () => {
  const f = fixture(defaults)
  const store = preferences(f.area, () => {})
  await store.load()
  const set = f.area.set
  f.area.set = async () => { throw Error('quota') }
  await store.save({ speed: 'slow' })
  assert.equal(store.value.speed, 'slow')
  assert.match(store.message, /this page only/)
  f.area.set = set
  await set({ pronuntiaPreferences: { ...defaults, voice: chosen.voice } })
  await store.save({ playback: 'speech' })
  assert.deepEqual(await f.reopen(), chosen)
  assert.match(store.message, /Saved/)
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

test('a rejected initial read cannot replace the status of a successful edit', async () => {
  const f = fixture()
  const read = f.area.get
  f.area.get = async () => { throw Error('unavailable') }
  const store = preferences(f.area, () => {})
  const load = store.load()
  f.area.get = read
  await Promise.all([load, store.save({ speed: 'slow' })])
  assert.deepEqual(await f.reopen(), { ...defaults, speed: 'slow' })
  assert.match(store.message, /Saved/)
})

test('a damaged per-field value is ignored and the next edit repairs storage', async () => {
  const f = fixture()
  await f.area.set({ 'pronuntia.v1.speed': 'invalid', 'other': 'keep' })
  const store = preferences(f.area, () => {})
  await store.load()
  assert.match(store.message, /Invalid/)
  await store.save({ voice: 'gb' })
  assert.deepEqual(await f.reopen(), { ...defaults, voice: 'gb' })
  assert.equal(f.record.other, 'keep')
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
