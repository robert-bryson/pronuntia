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

function observed() {
  const f = fixture()
  const listeners = new Set<(changes: Record<string, unknown>) => void>()
  f.area.onChanged = { addListener: fn => listeners.add(fn), removeListener: fn => listeners.delete(fn) }
  const write = f.area.set
  f.area.set = async patch => {
    const old = f.record
    await write(patch)
    const changes = Object.fromEntries(Object.entries(patch).map(([k, newValue]) => [k, { oldValue: old[k], newValue }]))
    for (const listener of listeners) listener(changes)
  }
  return { area: f.area, listeners, write }
}

const flush = () => new Promise<void>(resolve => setImmediate(resolve))

test('a failed speed edit cannot suppress revocation or restore a stale engine', async () => {
  const { area } = observed()
  await area.set({ 'pronuntia.v1.engine': 'openai' })
  const store = preferences(area, () => {})
  await store.load()
  const write = area.set
  area.set = async () => { throw Error('quota') }
  await store.save({ speed: 'slow' })
  area.set = write
  await area.set({ 'pronuntia.v1.engine': 'local' })
  await flush()
  assert.equal(store.value.engine, 'local')
  assert.equal(store.value.speed, 'slow')
  assert.match(store.message, /this page only/)
})

test('voice-only edits reach open tabs and stale browser providers cannot play', async () => {
  const { area, write } = observed()
  await area.set({ 'pronuntia.v1.engine': 'remote' })
  const store = preferences(area, () => {})
  await store.load()
  await area.set({ 'pronuntia.v1.remoteVoice': 'chosen' })
  await flush()
  assert.equal(store.value.remoteVoice, 'chosen')
  assert.ok(await store.remoteEnabled())
  await write({ 'pronuntia.v1.remoteVoice': 'new' })
  assert.equal(await store.remoteEnabled(), false)
})

test('unchanged Firefox notifications and events queued before disposal do not reload settings', async () => {
  const { area, listeners } = observed()
  let reads = 0
  area.get = async () => { reads++; return {} }
  const store = preferences(area, () => {})
  const [notify] = listeners
  notify!({ 'pronuntia.v1.engine': { oldValue: 'local', newValue: 'local' } })
  store.dispose()
  notify!({ 'pronuntia.v1.engine': { newValue: 'remote' } })
  await flush()
  assert.equal(reads, 0)
  assert.equal(store.value.engine, 'local')
})

test('settings persist across reloads and reset only the extension keys', async () => {
  const f = fixture({ ...chosen, history: ['sensitive'] })
  const store = preferences(f.area, () => {})
  assert.deepEqual(store.value, defaults)
  await store.load()
  assert.deepEqual(store.value, chosen)
  await store.save({ ...chosen, voice: 'voice:2' })
  const { 'pronuntia.v1.choice': selection, ...record } = f.record
  assert.equal(typeof selection, 'string')
  assert.deepEqual(record, {
    pronuntiaPreferences: defaults, 'pronuntia.v1.voice': 'voice:2',
    'pronuntia.v1.reset': selection, 'pronuntia.v1.grant': null,
    'pronuntia.v1.playback': 'speech', 'pronuntia.v1.speed': 'slow',
    'pronuntia.v1.engine': 'local', 'pronuntia.v1.remoteVoice': '', 'pronuntia.v1.openAIVoice': 'marin',
    'pronuntia.v1.googleVoice': 'en-US-Chirp3-HD-Kore', 'pronuntia.v1.azureVoice': 'en-US-JennyNeural',
    'pronuntia.v1.reuseAudio': false, 'pronuntia.v1.companion': null
  })
  const reopened = preferences(f.area, () => {})
  await reopened.load()
  assert.equal(reopened.value.voice, 'voice:2')
  await reopened.save(defaults)
  assert.deepEqual(await f.reopen(), defaults)
  assert.deepEqual(f.record.pronuntiaPreferences, defaults)
})

test('only a new engine choice can opt in, independently of legacy records and voice IDs', async () => {
  const f = fixture({ ...chosen, engine: 'remote', remoteVoice: 'old' })
  const store = preferences(f.area, () => {})
  await store.load()
  assert.deepEqual(store.value, chosen)
  await store.save({ remoteVoice: 'cloud' })
  assert.equal((await f.reopen()).engine, 'local')
  await store.save({ engine: 'remote' })
  assert.deepEqual(await f.reopen(), { ...chosen, engine: 'remote', remoteVoice: 'cloud' })
  await store.save({ engine: 'local' })
  assert.deepEqual(await f.reopen(), { ...chosen, remoteVoice: 'cloud' })
  await store.save(defaults)
  assert.deepEqual(await f.reopen(), defaults)
})

test('a malformed saved engine or voice ID cannot enable remote playback', async () => {
  for (const bad of [{ engine: 'online' }, { engine: true }, { engine: 'remote', remoteVoice: 7 },
    { engine: 'remote', remoteVoice: 'x'.repeat(1025) }]) {
    const f = fixture()
    await f.area.set(Object.fromEntries(Object.entries(bad).map(([k, v]) => ['pronuntia.v1.' + k, v])))
    assert.deepEqual(await f.reopen(), defaults)
  }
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

test('custom speed and optional reuse survive a reload and Reset disables both', async () => {
  const f = fixture({ ...chosen, reuseAudio: true })
  const store = preferences(f.area, () => {})
  await store.load()
  assert.equal(store.value.reuseAudio, false)
  await store.save({ speed: 1.17, reuseAudio: true })
  assert.deepEqual(await f.reopen(), { ...chosen, speed: 1.17, reuseAudio: true })
  for (const speed of [0.49, 1.51, 1.123, Infinity, NaN]) assert.equal(store.save({ speed }), undefined)
  await store.save(defaults)
  assert.deepEqual(await f.reopen(), defaults)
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

test('revocation reaches open tabs and playback checks storage even when a notification is missed', async () => {
  const { area, listeners, write } = observed()
  const first = preferences(area, () => {})
  const second = preferences(area, () => {})
  assert.equal(await second.remoteEnabled(), false)
  await first.save({ speed: 'slow' })
  await first.save({ engine: 'remote' })
  await new Promise<void>(resolve => setImmediate(resolve))
  assert.equal(await second.remoteEnabled(), true)
  await write({ 'pronuntia.v1.engine': 'local' })
  assert.equal(await second.remoteEnabled(), false)
  await first.save(defaults)
  await new Promise<void>(resolve => setImmediate(resolve))
  assert.equal(second.value.engine, 'local')
  first.dispose()
  second.dispose()
  assert.equal(listeners.size, 0)
})

test('failed opt-in never gets retried by a speed change and a userscript grant is page-only', async () => {
  const f = fixture()
  const save = f.area.set
  f.area.set = async () => { throw Error('quota') }
  const store = preferences(f.area, () => {})
  await store.save({ engine: 'remote' })
  assert.equal(store.value.engine, 'local')
  f.area.set = save
  await store.save({ speed: 'slow' })
  assert.equal((await f.reopen()).engine, 'local')
  const temporary = preferences(undefined, () => {})
  await temporary.save({ engine: 'remote' })
  assert.equal(await temporary.remoteEnabled(), true)
  temporary.dispose()
  assert.equal(await temporary.remoteEnabled(), false)
})

test('a late read cannot restore an engine after a newer load or during revocation', async () => {
  const f = fixture()
  const store = preferences(f.area, () => {})
  let release!: () => void
  const wait = new Promise<void>(resolve => { release = resolve })
  const get = f.area.get
  f.area.get = async () => { await wait; return { 'pronuntia.v1.engine': 'remote' } }
  const stale = store.load()
  f.area.get = get
  await store.load()
  release()
  await stale
  assert.equal(store.value.engine, 'local')

  await store.save({ engine: 'remote' })
  f.area.get = async () => {
    const saved = f.record
    store.dispose()
    return saved
  }
  assert.equal(await store.remoteEnabled(), false)
})

test('cloud voice choices survive switching providers and never opt a fresh profile in', async () => {
  const f = fixture()
  const store = preferences(f.area, () => {})
  await store.load()
  assert.equal(store.value.engine, 'local')
  assert.equal(store.value.googleVoice, 'en-US-Chirp3-HD-Kore')
  assert.equal(store.value.azureVoice, 'en-US-JennyNeural')
  await store.save({ engine: 'google', googleVoice: 'en-US-Chirp3-HD-Charon' })
  await store.save({ engine: 'azure', azureVoice: 'en-US-GuyNeural' })
  await store.save({ engine: 'local' })
  assert.deepEqual(await f.reopen(), { ...defaults, googleVoice: 'en-US-Chirp3-HD-Charon', azureVoice: 'en-US-GuyNeural' })
  await store.save({ engine: 'google', googleVoice: 'en-US-GuyNeural' })
  assert.equal(store.value.engine, 'local')
  await store.save(defaults)
  assert.deepEqual(await f.reopen(), defaults)
})

test('OpenAI voice and engine persist independently and reset clears every new field', async () => {
  const f = fixture(chosen)
  const store = preferences(f.area, () => {})
  await store.save({ engine: 'openai', openAIVoice: 'cedar' })
  assert.deepEqual(await f.reopen(), { ...chosen, engine: 'openai', openAIVoice: 'cedar' })
  assert.equal(await store.remoteEnabled(), false)
  await store.save({ openAIVoice: 'unsupported' })
  assert.equal(store.value.openAIVoice, 'cedar')
  await store.save(defaults)
  assert.deepEqual(await f.reopen(), defaults)
})

test('a new choice for the same provider interrupts playback and refreshes the gesture ID', async () => {
  const { area } = observed()
  await area.set({ 'pronuntia.v1.engine': 'openai', 'pronuntia.v1.choice': 'original' })
  const seen: string[] = []
  const store = preferences(area, () => { seen.push(store.value.engine) })
  await store.load()
  assert.equal(store.selectionId, 'original')
  await area.set({ 'pronuntia.v1.choice': 'replacement' })
  await flush()
  assert.deepEqual(seen, ['openai', 'local', 'openai'])
  assert.equal(store.selectionId, 'replacement')
})

test('an old approval cannot reactivate saved speech after a later reset', async () => {
  const f = fixture()
  const store = preferences(f.area, () => {})
  await store.save(defaults)
  await store.save({ engine: 'remote' })
  const stale = f.record
  await store.save(defaults)
  await f.area.set({
    'pronuntia.v1.engine': 'remote', 'pronuntia.v1.grant': stale['pronuntia.v1.grant'],
    'pronuntia.v1.choice': stale['pronuntia.v1.choice']
  })
  assert.equal((await f.reopen()).engine, 'local')
})
