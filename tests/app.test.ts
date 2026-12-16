import { readFileSync } from 'node:fs'
import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { installSpeech } from '../fixtures/speech.ts'
import { build } from 'esbuild'
import { duplicateNames, exploreList, gridCard, noCommonName, oakHeading, poppyHeading } from '../fixtures/dom.ts'

const bundle = (await build({
  entryPoints: ['src/main.ts'], bundle: true, write: false, format: 'iife',
  define: { __CATALOG__: '{"byId":{},"byName":{}}', __HAS_MEDIA__: 'false', __EXTENSION__: 'false', __FIREFOX__: 'false' }
})).outputFiles[0]!.text

function page(t: TestContext, sample = oakHeading, beforeLoad?: (win: JSDOM['window']) => void) {
  const { window: win } = new JSDOM(sample.html, {
    url: 'https://www.inaturalist.org' + sample.path, runScripts: 'outside-only', pretendToBeVisual: true
  })
  t.after(() => { win.dispatchEvent(new win.Event('pagehide')); win.close() })
  const doc = win.document
  const speech = installSpeech(win, [{ localService: true, lang: 'en-US' }], true)
  const { plays, api, voices } = speech
  beforeLoad?.(win)
  const inject = () => win.eval(bundle)
  inject()
  const speakers = () => [...doc.querySelectorAll<HTMLButtonElement>('[aria-label^="Pronounce "]')]
  const host = () => doc.getElementById('pronuntia-panel')!
  const panel = () => host().shadowRoot!
  const button = (label: string) => [...panel().querySelectorAll('button')].find(b => b.textContent === label)!
  const frame = () => new Promise<void>(done => win.requestAnimationFrame(() => win.requestAnimationFrame(() => done())))
  return { win, doc, plays, api, voices, speakers, host, panel, button, frame, inject, get cancelled() { return speech.cancelled } }
}

for (const sample of [poppyHeading, oakHeading]) {
  test('one click plays only the label, keeping the original link on ' + sample.case, t => {
    const p = page(t, sample)
    p.inject()
    assert.equal(p.speakers().length, 1)
    const speaker = p.speakers()[0]!
    const label = p.doc.querySelector('.sciname')!
    assert.equal(label.nextElementSibling, speaker)
    assert.equal(speaker.closest('a'), null)
    const name = label.textContent
    assert.equal(speaker.getAttribute('aria-label'), 'Pronounce ' + name)
    const href = p.win.location.href
    speaker.click()
    assert.equal(p.plays[0]?.text, name)
    assert.equal(p.plays[0]?.rate, 0.9)
    assert.equal(p.win.location.href, href)
    assert.equal(speaker.getAttribute('aria-expanded'), 'true')
    assert.equal(speaker.getAttribute('aria-controls'), p.host().id)
    assert.match(p.panel().querySelector('[role=status]')!.textContent, /Synthesized estimate/)
  })
}

test('normal and slow speech leave headroom and a natural end never cancels or appends sound', t => {
  const p = page(t, exploreList)
  p.speakers()[0]!.click()
  for (const [index, rate] of [0.9, 0.62].entries()) {
    if (index) p.button('Slower').click()
    const utterance = p.plays[index]!
    assert.equal(utterance.text, 'Semele decisa')
    assert.equal(utterance.rate, rate)
    assert.equal(utterance.volume, 0.8)
    utterance.onend!(new p.win.Event('end') as SpeechSynthesisEvent)
    assert.match(p.panel().querySelector('[role=status]')!.textContent, /Finished/)
  }
  p.button('Close').click()
  assert.equal(p.plays.length, 2)
  assert.equal(p.cancelled, 0)
})

test('reused nodes, changed links, hidden ancestors and detached labels invalidate active controls', async t => {
  const p = page(t)
  const label = p.doc.querySelector('.sciname')!
  const speaker = p.speakers()[0]!
  speaker.click()
  label.firstChild!.nodeValue = 'Rosa californica'
  await p.frame()
  assert.equal(p.host().hidden, true)
  assert.equal(p.cancelled, 1)
  assert.equal(speaker.getAttribute('aria-label'), 'Pronounce Rosa californica')
  speaker.click()
  assert.equal(p.plays.at(-1)?.text, 'Rosa californica')
  label.setAttribute('href', '/taxa/200')
  await p.frame()
  assert.equal(p.host().hidden, true)
  const parent = label.parentElement!
  parent.hidden = true
  await p.frame()
  assert.equal(p.speakers().length, 0)
  parent.hidden = false
  await p.frame()
  assert.equal(p.speakers().length, 1)
  label.remove()
  await p.frame()
  assert.equal(p.speakers().length, 0)
  parent.append(label)
  await p.frame()
  assert.equal(p.speakers().length, 1)
  label.className = ''
  await p.frame()
  assert.equal(p.speakers().length, 0)
})

test('activation sees synchronous changes and skips a label that is no longer eligible', t => {
  const p = page(t)
  const label = p.doc.querySelector('.sciname')!
  const speaker = p.speakers()[0]!
  label.textContent = 'Danaus plexippus'
  speaker.click()
  assert.equal(p.plays.at(-1)?.text, 'Danaus plexippus')
  label.setAttribute('hidden', '')
  speaker.click()
  assert.equal(p.plays.length, 1)
  assert.equal(p.host().hidden, true)
})

test('wrapping links, repeated labels, pagehide and pageshow preserve one speaker per source', async t => {
  const p = page(t, duplicateNames)
  assert.equal(p.speakers().length, 2)
  assert.equal(p.speakers()[0]!.previousElementSibling?.tagName, 'A')
  p.speakers()[0]!.click()
  p.speakers()[1]!.click()
  assert.equal(p.speakers()[0]!.getAttribute('aria-expanded'), 'false')
  p.win.dispatchEvent(new p.win.Event('pagehide'))
  assert.equal(p.cancelled, 2)
  assert.equal(p.speakers().length, 0)
  p.win.dispatchEvent(new p.win.Event('pageshow'))
  await p.frame()
  assert.equal(p.speakers().length, 2)
  p.speakers()[1]!.click()
  p.win.history.pushState(null, '', '/taxa/42')
  p.win.dispatchEvent(new p.win.Event('popstate'))
  await p.frame()
  assert.equal(p.host().hidden, true)
  assert.equal(p.speakers().length, 2)
})

test('slow shortcut, practice, replay, keyboard dismissal and focus restoration', t => {
  const p = page(t)
  const speaker = p.speakers()[0]!
  const focus = p.doc.body
  speaker.dispatchEvent(new p.win.MouseEvent('click', { shiftKey: true, bubbles: true, detail: 1 }))
  assert.equal(p.doc.activeElement, focus)
  assert.equal(p.plays[0]?.rate, 0.62)
  p.button('Quercus').click()
  p.button('Slower').click()
  p.button('Replay').click()
  assert.deepEqual(p.plays.slice(1).map(u => [u.text, u.rate]), [
    ['Quercus', 0.9], ['Quercus agrifolia', 0.62], ['Quercus agrifolia', 0.9]
  ])
  speaker.focus()
  speaker.click()
  assert.equal(p.panel().activeElement, p.button('Replay'))
  p.button('Replay').dispatchEvent(new p.win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }))
  assert.equal(p.host().hidden, true)
  assert.equal(speaker.getAttribute('aria-expanded'), 'false')
  assert.equal(p.doc.activeElement, speaker)
})

test('Retry becomes usable when local voices arrive and repeats the chosen word', t => {
  const p = page(t)
  p.voices.length = 0
  p.api.dispatchEvent(new p.win.Event('voiceschanged'))
  p.speakers()[0]!.click()
  p.button('agrifolia').click()
  assert.equal(p.button('Retry').disabled, true)
  assert.equal(p.plays.length, 0)
  p.voices.push({ localService: true, lang: 'en-GB' })
  p.api.dispatchEvent(new p.win.Event('voiceschanged'))
  assert.equal(p.button('Retry').disabled, false)
  p.button('Retry').click()
  assert.equal(p.plays.at(-1)?.text, 'agrifolia')
  p.button('Close').click()
  assert.equal(p.host().hidden, true)
})

test('a change before animation frame cannot replay a stale identity', t => {
  const p = page(t)
  p.speakers()[0]!.click()
  p.doc.querySelector('.sciname')!.textContent = 'Salvia apiana'
  p.button('Replay').click()
  assert.equal(p.host().hidden, true)
  assert.equal(p.plays.length, 1)
})

test('cloning an already enhanced card does not duplicate the control', async t => {
  const p = page(t, gridCard)
  const card = p.doc.querySelector('.ObservationsGridItem')!
  card.after(card.cloneNode(true))
  await p.frame()
  assert.equal(p.speakers().length, 2)
  p.speakers()[1]!.click()
  assert.equal(p.plays.at(-1)?.text, 'Salvia apiana')
})

test('Explore keeps the speaker outside a full-width link and follows changes to its display', async t => {
  const p = page(t, exploreList)
  const link = p.doc.querySelectorAll('a.secondary-name')[1] as HTMLAnchorElement
  const speaker = p.speakers()[1]!
  assert.equal(speaker.previousElementSibling, link)
  assert.ok(speaker.hasAttribute('data-align'))
  speaker.click()
  assert.equal(p.plays[0]?.text, 'Arctostaphylos glandulosa mollis')
  assert.equal(link.getAttribute('href'), '/observations/2')
  link.style.display = 'inline'
  await p.frame()
  assert.equal(speaker.hasAttribute('data-align'), false)
  link.style.display = 'none'
  await p.frame()
  assert.equal(speaker.isConnected, false)
  assert.equal(p.host().hidden, true)
})

test('Explore can toggle a previously block-level name or change rank without losing the link', async t => {
  const p = page(t, noCommonName)
  const label = p.doc.querySelector('a')!
  assert.equal(p.speakers().length, 1)
  assert.equal(p.speakers()[0]?.previousElementSibling, label)
  label.style.display = 'none'
  await p.frame()
  assert.equal(p.speakers().length, 0)
  label.style.display = 'block'
  await p.frame()
  assert.equal(p.speakers().length, 1)
  p.speakers()[0]!.click()
  label.parentElement!.className = 'taxon genus'
  await p.frame()
  assert.equal(p.host().hidden, true)
  assert.equal(label.getAttribute('href'), '/observations/101')
})

test('a removed subtree cleared before the frame cannot retain the active panel', async t => {
  const p = page(t, gridCard)
  p.speakers()[0]!.click()
  const card = p.doc.querySelector('.ObservationsGridItem')!
  card.remove()
  await Promise.resolve()
  card.replaceChildren()
  await p.frame()
  assert.equal(p.host().hidden, true)
  assert.equal(p.cancelled, 1)
})

test('synchronously clearing a detached card stops its playback', async t => {
  const p = page(t, gridCard)
  const card = p.doc.querySelector('.ObservationsGridItem')!
  p.speakers()[0]!.click()
  card.remove()
  card.replaceChildren()
  await p.frame()
  assert.equal(p.host().hidden, true)
  assert.equal(p.cancelled, 1)
  assert.equal(card.querySelector('button'), null)
})

test('a card adopted by a subframe loses the top page speaker and playback', async t => {
  const p = page(t, gridCard)
  const frame = p.doc.createElement('iframe')
  p.doc.body.append(frame)
  const speaker = p.speakers()[0]!
  speaker.click()
  frame.contentDocument!.body.append(p.doc.querySelector('.ObservationsGridItem')!)
  await p.frame()
  assert.equal(frame.contentDocument!.querySelector('button'), null)
  assert.equal(p.host().hidden, true)
  assert.equal(p.cancelled, 1)
  speaker.click()
  assert.equal(p.plays.length, 1)
})

test('moving a speaker or inserting a sibling cannot separate it from its name', async t => {
  const p = page(t, duplicateNames)
  const [first, second] = p.speakers()
  const anchor = first!.previousElementSibling!
  second!.after(first!)
  await p.frame()
  assert.equal(anchor.nextElementSibling, first)
  anchor.after(p.doc.createElement('span'))
  await p.frame()
  assert.equal(anchor.nextElementSibling, first)
  assert.equal(p.speakers().length, 2)
})

test('a click on a displaced speaker before the next frame only restores its position', t => {
  const p = page(t, duplicateNames)
  const [first, second] = p.speakers()
  const anchor = first!.previousElementSibling!
  second!.after(first!)
  first!.click()
  assert.equal(p.plays.length, 0)
  assert.equal(anchor.nextElementSibling, first)
  first!.click()
  assert.equal(p.plays.length, 1)
})

test('root visibility changes update hidden names without a full selector scan', async t => {
  const p = page(t, gridCard, win => { win.document.body.hidden = true })
  const count = () => p.doc.getElementsByTagName('button').length
  assert.equal(count(), 0)
  const scans = [p.doc, p.doc.documentElement, p.doc.body].map(root => t.mock.method(root, 'querySelectorAll'))
  p.doc.body.hidden = false
  await p.frame()
  assert.equal(count(), 1)
  p.doc.documentElement.setAttribute('inert', '')
  await p.frame()
  assert.equal(count(), 0)
  for (const scan of scans) assert.equal(scan.mock.callCount(), 0)
})

test('a replacement page body can still show the panel and stop playback', async t => {
  const p = page(t)
  p.speakers()[0]!.click()
  p.doc.body.innerHTML = gridCard.html
  await p.frame()
  assert.equal(p.cancelled, 1)
  p.speakers()[0]!.click()
  assert.equal(p.host()?.hidden, false)
  p.button('Close').click()
  assert.equal(p.cancelled, 2)
})

test('opening and closing a disclosure reconciles its visible names', async t => {
  const p = page(t, {
    ...gridCard,
    html: '<style>details:not([open]) .sciname {display:none}</style><details>' + gridCard.html + '</details>'
  })
  const disclosure = p.doc.querySelector('details')!
  assert.equal(p.speakers().length, 0)
  disclosure.open = true
  await p.frame()
  assert.equal(p.speakers().length, 1)
  p.speakers()[0]!.click()
  disclosure.open = false
  await p.frame()
  assert.equal(p.speakers().length, 0)
  assert.equal(p.host().hidden, true)
})

for (const target of ['speaker', 'panel'] as const) {
  for (const scenario of ['cancelled by site', 'stopped at document', 'release only'] as const) {
    test('one Escape dismisses from ' + target + ' when ' + scenario, t => {
      const p = page(t, oakHeading, win => {
        if (scenario === 'cancelled by site') win.addEventListener('keydown', e => e.preventDefault(), true)
        if (scenario === 'stopped at document') {
          win.document.addEventListener('keydown', e => e.stopImmediatePropagation(), true)
        }
      })
      const speaker = p.speakers()[0]!
      const replay = p.button('Replay')
      speaker.focus()
      speaker.dispatchEvent(new p.win.MouseEvent('click', { detail: 1, bubbles: true }))
      const origin = target === 'panel' ? replay : speaker
      origin.focus()
      const escape = (type: string) => new p.win.KeyboardEvent(type, {
        key: 'Escape', bubbles: true, composed: true, cancelable: true
      })
      if (scenario !== 'release only') origin.dispatchEvent(escape('keydown'))
      else origin.dispatchEvent(escape('keyup'))
      assert.ok(p.host().hidden, 'panel still open after Escape')
      assert.equal(speaker.getAttribute('aria-expanded'), 'false')
      assert.equal(p.doc.activeElement, speaker)
      assert.equal(p.cancelled, 1)
      if (scenario !== 'release only') speaker.dispatchEvent(escape('keyup'))
      assert.equal(p.cancelled, 1)
    })
  }
}

test('Escape owned by a page editor or IME stays with the page', t => {
  const p = page(t)
  const speaker = p.speakers()[0]!
  speaker.click()
  const editor = p.doc.createElement('div')
  editor.setAttribute('contenteditable', '')
  editor.tabIndex = 0
  p.doc.body.append(editor)
  editor.focus()
  for (const type of ['keydown', 'keyup']) {
    const e = new p.win.KeyboardEvent(type, { key: 'Escape', bubbles: true, cancelable: true })
    assert.equal(editor.dispatchEvent(e), true)
  }
  assert.equal(p.doc.activeElement, editor)
  speaker.focus()
  const ime = new p.win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, isComposing: true })
  speaker.dispatchEvent(ime)
  speaker.dispatchEvent(new p.win.KeyboardEvent('keyup', { key: 'Escape', bubbles: true }))
  assert.equal(p.cancelled, 0)
  assert.equal(p.host().hidden, false)
})

test('Escape reaches an unrelated page dialog without closing the practice panel', t => {
  const p = page(t)
  p.speakers()[0]!.click()
  const dialog = p.doc.createElement('dialog')
  const other = p.doc.createElement('button')
  dialog.open = true
  dialog.append(other)
  p.doc.body.append(dialog)
  other.focus()
  const keys: string[] = []
  for (const type of ['keydown', 'keyup']) {
    dialog.addEventListener(type, e => keys.push(e.type))
    other.dispatchEvent(new p.win.KeyboardEvent(type, { key: 'Escape', bubbles: true, cancelable: true }))
  }
  assert.deepEqual(keys, ['keydown', 'keyup'])
  assert.equal(p.doc.activeElement, other)
  assert.equal(p.host().hidden, false)
  assert.equal(p.cancelled, 0)
})

test('Escape still dismisses a pointer-opened panel when the body has focus', t => {
  const p = page(t)
  const speaker = p.speakers()[0]!
  speaker.dispatchEvent(new p.win.MouseEvent('click', { bubbles: true, detail: 1 }))
  p.doc.body.dispatchEvent(new p.win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  assert.equal(p.doc.activeElement, speaker)
  assert.equal(p.host().hidden, true)
})

test('one press never closes a second panel opened before key release', t => {
  const p = page(t, duplicateNames)
  const [first, second] = p.speakers()
  const key = (type: string) => new p.win.KeyboardEvent(type, { key: 'Escape', bubbles: true, cancelable: true })
  first!.click()
  first!.dispatchEvent(key('keydown'))
  second!.click()
  second!.dispatchEvent(key('keyup'))
  assert.equal(second!.getAttribute('aria-expanded'), 'true')
  assert.equal(p.cancelled, 1)
  second!.dispatchEvent(key('keydown'))
  second!.dispatchEvent(key('keyup'))
  assert.equal(p.host().hidden, true)
  assert.equal(p.cancelled, 2)
  assert.equal(second!.dispatchEvent(key('keydown')), true)
  assert.equal(second!.dispatchEvent(key('keyup')), true)
})

// jsdom supports one range. Firefox can report a Range selection even when
// both of its ranges are empty carets on the document body.
function multiRange(win: JSDOM['window'], second: Range) {
  const first = win.document.createRange()
  first.setStart(win.document.body, 0)
  const ranges = [first, second]
  const selection = {
    get rangeCount() { return ranges.length },
    getRangeAt(i: number) { return ranges[i]! },
    collapseToStart() { ranges.splice(1) }
  }
  Object.defineProperty(win.document, 'getSelection', { value: () => selection })
  return selection
}

test('first Escape reaches the panel when a shortcut would clear two empty body carets', t => {
  const p = page(t, oakHeading, win => {
    const second = win.document.createRange()
    second.setStart(win.document.body, 0)
    const selection = multiRange(win, second)
    let consumed = false
    for (const type of ['keydown', 'keyup'] as const) {
      win.addEventListener(type, e => {
        if (e.key !== 'Escape') return
        if (type === 'keydown' && selection.rangeCount > 1) {
          selection.collapseToStart()
          consumed = true
        }
        if (consumed) e.stopImmediatePropagation()
      }, true)
    }
  })
  const speaker = p.speakers()[0]!
  speaker.focus()
  speaker.dispatchEvent(new p.win.MouseEvent('click', { bubbles: true, detail: 1 }))
  assert.equal(p.host().hidden, false)
  for (const type of ['keydown', 'keyup']) {
    speaker.dispatchEvent(new p.win.KeyboardEvent(type, { key: 'Escape', bubbles: true, composed: true }))
  }
  assert.equal(p.host().hidden, true, 'panel still open after the first Escape')
  assert.equal(p.doc.activeElement, speaker)
  assert.equal(p.cancelled, 1)
})

for (const kind of ['selected text', 'selected body child', 'editor caret'] as const) {
  test('activating a speaker preserves a multi-range selection with ' + kind, t => {
    const p = page(t)
    const range = p.doc.createRange()
    const label = p.doc.querySelector('.sciname')!
    if (kind === 'selected text') range.selectNodeContents(label)
    if (kind === 'selected body child') range.selectNode(p.doc.body.firstChild!)
    if (kind === 'editor caret') {
      const editor = p.doc.createElement('div')
      editor.setAttribute('contenteditable', 'true')
      p.doc.body.append(editor)
      range.setStart(editor, 0)
    }
    const original = multiRange(p.win, range)
    p.speakers()[0]!.click()
    assert.equal(original.rangeCount, 2)
    assert.equal(original.getRangeAt(1), range)
  })
}

const us = { name: 'Sam', voiceURI: 'us', localService: true, lang: 'en-US' }
const gb = { name: 'Alex', voiceURI: 'gb', localService: true, lang: 'en-GB' }

test('Retry shows a silent voice fallback and preserves the failed speed', t => {
  const p = page(t)
  p.voices.splice(0, 1, us, gb)
  p.speakers()[0]!.click()
  const voice = p.panel().querySelector<HTMLSelectElement>('[aria-label="Local English voice"]')!
  voice.value = 'gb'
  voice.dispatchEvent(new p.win.Event('change'))
  p.button('Slower').click()
  const failed = p.plays.at(-1)!
  assert.equal(failed.voice, gb)
  failed.onerror!({ error: 'not-allowed' } as SpeechSynthesisErrorEvent)
  p.voices.pop()
  p.button('Retry').click()
  assert.equal(p.plays.at(-1)?.voice, us)
  assert.equal(p.plays.at(-1)?.rate, 0.62)
  assert.equal(voice.value, '')
  assert.equal(p.panel().querySelector<HTMLElement>('.voice-notice')!.hidden, false)
})

test('a comparison plays all ten spellings one at a time and limits results to six per name', t => {
  const p = page(t)
  p.speakers()[0]!.click()
  const names = p.panel().querySelector<HTMLSelectElement>('select[aria-label="Sample name"]')!
  const results = () => [...p.panel().querySelectorAll('.comparisons li')]
  const choose = (index: number) => {
    names.selectedIndex = index
    names.dispatchEvent(new p.win.Event('change'))
  }
  const play = () => {
    p.button('Play sample').click()
    p.plays.at(-1)!.onend!(new p.win.Event('end') as SpeechSynthesisEvent)
  }
  assert.equal(names.options.length, 10)
  for (let i = 0; i < names.options.length; i++) {
    choose(i)
    assert.equal(p.plays.length, i + 1)
    play()
    assert.equal(p.plays.at(-1)?.text, names.value.replace(' var. ', ' ').replace('×', 'cross'))
    assert.equal(results().length, 1)
  }
  const first = results()[0]!
  const rating = first.querySelector('select')!
  rating.value = 'Clipped ending'
  choose(0)
  choose(9)
  assert.equal(results()[0]!.querySelector('select')!.value, 'Clipped ending')
  for (let i = 0; i < 6; i++) play()
  assert.equal(results().length, 6)
  assert.ok(!results().includes(first))
  choose(0)
  assert.equal(results().length, 1)
  p.button('Reset').click()
  assert.equal(results().length, 0)
  choose(9)
  assert.equal(results().length, 0)
})

test('comparison keeps completed results with the requested voice and speed', t => {
  const p = page(t)
  p.voices.splice(0, 1, us, gb)
  p.speakers()[0]!.click()
  const field = (name: string) => p.panel().querySelector<HTMLSelectElement>('select[aria-label="' + name + '"]')!
  const change = (name: string, value: string) => {
    const select = field(name)
    select.value = value
    select.dispatchEvent(new p.win.Event('change'))
  }
  const results = () => [...p.panel().querySelectorAll('.comparisons li')]
  assert.equal(field('Sample name').options.length, 10)
  assert.equal(p.plays.length, 1)
  p.button('Play sample').click()
  assert.equal(p.plays.at(-1)?.text, 'Eschscholzia californica')
  change('Local English voice', 'gb')
  change('Default speed', 'slow')
  p.plays.at(-1)!.onend!(new p.win.Event('end') as SpeechSynthesisEvent)
  assert.equal(results().length, 1)
  assert.match(results()[0]!.textContent, /Sam.*0\.90×.*ms/)
  p.button('Play sample').click()
  p.plays.at(-1)!.onerror!({ error: 'synthesis-failed' } as SpeechSynthesisErrorEvent)
  assert.equal(results().length, 1)
  p.button('Retry').click()
  p.plays.at(-1)!.onend!(new p.win.Event('end') as SpeechSynthesisEvent)
  assert.equal(results().length, 2)
  assert.ok(results()[0]!.textContent.includes(gb.name!))
  assert.match(results()[0]!.textContent, /0\.62×/)
  change('Sample name', 'Quercus × alvordiana')
  assert.equal(results().length, 0)
  p.button('Play sample').click()
  assert.equal(p.plays.at(-1)?.text, 'Quercus cross alvordiana')
  p.button('Replay').click()
  assert.equal(p.plays.at(-1)?.text, 'Quercus agrifolia')
  change('Sample name', 'Eschscholzia californica')
  assert.equal(results().length, 2)
  p.button('Clear results').click()
  assert.equal(results().length, 0)
})

test('custom speed applies to the next request and Retry keeps the speed used at the failure', t => {
  const p = page(t)
  p.speakers()[0]!.click()
  const select = p.panel().querySelector<HTMLSelectElement>('[aria-label="Default speed"]')!
  select.value = 'custom'
  select.dispatchEvent(new p.win.Event('change'))
  const slider = p.panel().querySelector<HTMLInputElement>('input[type="range"]')!
  assert.ok(slider)
  const setRate = (rate: string) => {
    slider.value = rate
    slider.dispatchEvent(new p.win.Event('input'))
    slider.dispatchEvent(new p.win.Event('change'))
  }
  setRate('1.12')
  assert.equal(p.plays.length, 1)
  p.button('agrifolia').click()
  assert.equal(p.plays.at(-1)?.rate, 1.12)
  p.plays.at(-1)!.onerror!({ error: 'not-allowed' } as SpeechSynthesisErrorEvent)
  setRate('0.55')
  p.button('Retry').click()
  assert.equal(p.plays.at(-1)?.rate, 1.12)
  assert.equal(p.plays.at(-1)?.text, 'agrifolia')
  p.button('Slower').click()
  assert.ok(p.plays.at(-1)!.rate <= 0.55)
  p.button('Preview voice').click()
  assert.equal(p.plays.at(-1)?.rate, 0.55)
  p.button('Reset').click()
  assert.equal(select.value, 'normal')
  assert.ok(slider.closest('label')?.hidden)
})

test('the userscript retains page settings when restored from the back-forward cache', t => {
  const p = page(t)
  p.speakers()[0]!.click()
  const speed = p.panel().querySelector<HTMLSelectElement>('[aria-label="Default speed"]')!
  speed.value = 'slow'
  speed.dispatchEvent(new p.win.Event('change'))
  p.win.dispatchEvent(new p.win.PageTransitionEvent('pagehide', { persisted: true }))
  assert.equal(p.speakers().length, 0)
  p.win.dispatchEvent(new p.win.PageTransitionEvent('pageshow', { persisted: true }))
  assert.equal(p.speakers().length, 1)
  assert.equal(p.plays.length, 1)
  p.speakers()[0]!.click()
  assert.equal(p.plays.at(-1)?.rate, 0.62)
})

test('settings select a local voice, preview a fixed sample, and reset without automatic speech', t => {
  const p = page(t)
  p.voices.splice(0, 1, us, gb, { ...gb, localService: false }, { ...us, lang: 'fi' })
  p.speakers()[0]!.click()
  const field = (name: string) => p.panel().querySelector<HTMLSelectElement>('select[aria-label="' + name + '"]')!
  const change = (name: string, value: string) => {
    const control = field(name)
    control.value = value
    control.dispatchEvent(new p.win.Event('change'))
  }
  const voice = field('Local English voice')
  assert.equal(voice.options.length, 3)
  assert.match(voice.options[0]!.textContent!, /Automatic · Sam/)
  assert.equal(field('Playback'), null)
  change('Local English voice', 'gb')
  change('Default speed', 'slow')
  assert.equal(p.plays.length, 1)
  p.button('Preview voice').click()
  assert.equal(p.plays.at(-1)!.text, 'California poppy.')
  assert.equal(p.plays.at(-1)!.voice, gb)
  assert.equal(p.plays.at(-1)!.rate, 0.62)
  p.button('agrifolia').click()
  assert.equal(p.cancelled, 2)
  assert.equal(p.plays.at(-1)!.voice, gb)
  assert.equal(p.plays.at(-1)!.rate, 0.62)
  const details = p.panel().querySelector('details')!
  details.open = true
  p.host().scrollTop = 120
  p.button('Close').click()
  p.speakers()[0]!.click()
  assert.equal(details.open, false)
  assert.equal(p.host().scrollTop, 0)
  assert.equal(p.plays.at(-1)!.voice, gb)
  p.voices.splice(1)
  p.button('Replay').click()
  assert.equal(p.plays.at(-1)!.voice, us)
  assert.equal(voice.value, '')
  assert.equal(p.panel().querySelector<HTMLElement>('.voice-notice')!.hidden, false)
  p.button('Reset').click()
  assert.equal(p.panel().querySelector<HTMLElement>('.voice-notice')!.hidden, true)
  assert.equal(field('Default speed').value, 'normal')
  p.button('Replay').click()
  assert.equal(p.plays.at(-1)!.rate, 0.9)
  p.button('Slower').click()
  assert.equal(p.plays.at(-1)!.rate, 0.62)
  assert.equal(field('Default speed').value, 'normal')
})

for (const duration of [15, 16]) {
  test('the 500-card fixture enforces the frame target at ' + duration + ' ms', async t => {
    const html = readFileSync('fixtures/performance.html', 'utf8')
    const { window } = new JSDOM(html, {
      runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://fixture.invalid/'
    })
    t.after(() => { window.dispatchEvent(new window.Event('pagehide')); window.close() })
    // Exercise the benchmark and the bundled observer with deterministic frame
    // times. Only a real browser can measure actual rendering performance.
    const frames: FrameRequestCallback[] = []
    window.requestAnimationFrame = callback => frames.push(callback)
    window.Element.prototype.checkVisibility = () => true
    let clock = 0
    window.performance.now = () => clock += duration
    const scripts = [...window.document.scripts].map(script => script.src ? bundle : script.textContent)
    window.eval(scripts.join('\n;\n'))
    const result = window.document.getElementById('result')!
    for (let i = 0; i < 110 && !result.dataset.pass; i++) {
      await new Promise<void>(resolve => setImmediate(resolve))
      for (const callback of frames.splice(0)) callback(clock)
    }
    assert.equal(result.dataset.pass, duration < 16 ? 'yes' : 'no', result.textContent)
    assert.match(result.textContent, new RegExp('p95 ' + duration + '\\.00 ms'))
  })
}
