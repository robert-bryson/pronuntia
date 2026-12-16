import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import { chromium, firefox, type BrowserContext, type Page } from 'playwright'
import { exploreList, hiddenRank, oakHeading, poppyHeading } from '../fixtures/dom.ts'
import { draft, guides, primary, secondary } from '../fixtures/catalog.ts'
import { artifacts, userscriptFile } from '../scripts/artifacts.ts'
import { compile, loadCatalog } from '../scripts/catalog.ts'

const extension = resolve('dist/chromium')
const userscript = resolve('dist', userscriptFile)
const releasedReading = loadCatalog().reviewedEntries
  .find(entry => entry.taxonId === 48225 && entry.name === 'Eschscholzia californica' && entry.rank === 'species')
  ?.variants.find(v => v.locale === 'en-US' && v.primary)
const poppy = 'https://www.inaturalist.org' + poppyHeading.path
const observation = 'https://inaturalist.org' + oakHeading.path
const list = 'https://www.inaturalist.org' + exploreList.path
const destination = 'https://inaturalist.org/taxa/48627'
const forum = 'https://forum.inaturalist.org/'
const pages = new Map([
  [list, `<style>
    td.taxon { display: flex; flex-direction: column; width: 200px; font: 14px/20px Arial, sans-serif }
    .display-name { display: block }
    .sciname { font-style: italic }
    .secondary-name::before { content: "(" }
    .secondary-name::after { content: ")" }
  </style>` + exploreList.html],
  [poppy.split('#')[0]!, poppyHeading.html],
  [observation, oakHeading.html + hiddenRank.html],
  [destination, '<h1>Taxon detail</h1>'],
  [forum, poppyHeading.html]
])

async function fixture(context: BrowserContext) {
  const errors: string[] = []
  context.on('weberror', error => errors.push(error.error().message))
  await context.route('**/*', route => {
    const req = route.request()
    const html = pages.get(req.url())
    if (req.resourceType() === 'document' && html !== undefined) {
      return route.fulfill({ contentType: 'text/html', body:
        '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">' +
        '<style>.secondary-name {display:block} .ng-hide {display:none}</style>' + html })
    }
    errors.push(req.method() + ' ' + req.url())
    return route.abort()
  })
  const page = await context.newPage()
  page.setDefaultTimeout(6500)
  return { page, errors }
}

async function checkList(page: Page) {
  await page.getByRole('button', { name: 'Pronounce Muricea' }).waitFor()
  const coarse = await page.evaluate(() => matchMedia('(pointer: coarse)').matches)
  const rows = await page.locator('td.taxon').evaluateAll(cells => {
    const results = []
    for (const width of [200, 145, 175]) {
      for (const cell of cells) (cell as HTMLElement).style.width = width + 'px'
      for (const cell of cells) {
        const label = cell.querySelector('.sciname')!
        const range = document.createRange()
        range.selectNodeContents(label.lastChild!)
        const line = Array.from(range.getClientRects()).at(-1)!
        const button = cell.querySelector('a + button[data-pronuntia]')!
        const box = button.getBoundingClientRect()
        const center = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
        results.push({
          name: label.lastChild!.textContent, width, size: box.width,
          clickable: center === button && label.contains(document.elementFromPoint(line.x + 2, line.y + line.height / 2)),
          gap: box.left - line.right, offset: box.y + box.height / 2 - line.y - line.height / 2
        })
      }
    }
    return results
  })
  assert.equal(rows.length, 3 * exploreList.expected.length)
  for (const row of rows) {
    assert.ok(row.clickable, JSON.stringify(row))
    // The gap includes the site's closing parenthesis when present.
    assert.ok(row.gap >= 1 && row.gap <= 14 && Math.abs(row.offset) <= 3, JSON.stringify(row))
    assert.ok(coarse ? row.size === 44 : row.size >= 18 && row.size <= 22, JSON.stringify(row))
  }
}

async function exercise(page: Page, load: (url: string) => Promise<void>, persistent: boolean) {
  await load(list)
  await checkList(page)
  await load(poppy)
  const speaker = page.getByRole('button', { name: 'Pronounce Eschscholzia californica' })
  await speaker.waitFor()
  assert.equal(await speaker.count(), 1)
  await speaker.press('Enter')
  const panel = page.getByRole('region', { name: 'Pronunciation' })
  await panel.waitFor()
  assert.equal(await panel.getByRole('heading').innerText(), 'Eschscholzia californica')
  const status = await panel.getByRole('status').innerText()
  const speech = releasedReading?.speakAs ? 'Synthesized · reviewed guide (estimate)' : 'Synthesized estimate'
  // A packaged clip can fail and fall back to speech.
  const sources = persistent && releasedReading?.clip ? ['Recording', speech] : [speech]
  assert.ok(sources.some(source => status.startsWith(source + ' · ')), status)
  assert.equal(await panel.locator('.hint').textContent(), releasedReading?.hint ?? '')
  const links = panel.getByRole('link', { name: /^Guide / })
  assert.deepEqual(await links.evaluateAll(items => items.map(item => item.getAttribute('href'))),
    releasedReading?.references ?? [])
  assert.equal(page.url(), poppy)
  const replay = panel.getByRole('button', { name: 'Replay' })
  assert.equal(await replay.evaluate(b => b.matches(':focus')), true)
  // Disconnect only this test context after the taxon page has loaded.
  // CI machines may have no voices. Check local controls, not audible output.
  await page.context().setOffline(true)
  try {
    await panel.getByRole('button', { name: 'Slower' }).click()
    await panel.getByRole('button', { name: 'californica', exact: true }).click()
    await panel.getByText(/^californica · Synthesized/).waitFor()
  } finally {
    await page.context().setOffline(false)
  }
  await page.keyboard.press('Escape')
  assert.equal(await speaker.evaluate(b => b.matches(':focus')), true)
  assert.equal(await speaker.getAttribute('aria-expanded'), 'false')
  await speaker.press('Space')
  await panel.waitFor()
  const bounds = await panel.boundingBox()
  assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= page.viewportSize()!.width)
  await panel.getByText('Voice and speed', { exact: true }).click()
  const speed = panel.getByRole('combobox', { name: 'Default speed' })
  const stored = panel.getByText(persistent ? 'Saved on this device.' : 'For this page only.', { exact: true })
  await stored.waitFor()
  // Select Slow via native type-ahead. ArrowDown opens the menu on macOS.
  await speed.press('s')
  await speed.press('Tab')
  await stored.waitFor()
  assert.equal(await speed.inputValue(), 'slow')
  await panel.getByRole('button', { name: 'Preview voice' }).click()
  await panel.getByText(/^Voice preview · /).waitFor()
  await load(observation)
  await load(poppy)
  await speaker.press('Enter')
  await panel.getByText('Voice and speed', { exact: true }).click()
  await stored.waitFor()
  assert.equal(await speed.inputValue(), persistent ? 'slow' : 'normal')
  await panel.getByRole('button', { name: 'Reset' }).click()
  await stored.waitFor()
  assert.equal(await speed.inputValue(), 'normal')
  await panel.getByRole('button', { name: 'Close' }).click()
  await load(observation)
  const oak = page.getByRole('button', { name: 'Pronounce Quercus agrifolia' })
  await oak.click()
  assert.equal(page.url(), observation)
  const grid = page.getByRole('button', { name: 'Pronounce Ardea herodias' })
  await grid.waitFor()
  assert.equal(await page.locator('a button').count(), 0)
  await page.locator('.observation-grid-cell').evaluate(e => e.remove())
  await grid.waitFor({ state: 'detached' })
  const link = page.getByRole('link', { name: 'Quercus agrifolia' })
  await link.evaluate(e => { e.textContent = 'Salvia apiana' })
  await panel.waitFor({ state: 'hidden' })
  await page.getByRole('button', { name: 'Pronounce Salvia apiana' }).waitFor()
  await page.getByRole('link', { name: 'Salvia apiana' }).click()
  await page.waitForURL(destination)
}

test('actual MV3 extension in isolated Chromium on routed fixtures', async t => {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true, serviceWorkers: 'block',
    args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension]
  })
  t.after(() => context.close())
  const { page, errors } = await fixture(context)
  await exercise(page, async url => { await page.goto(url) }, true)
  await page.goBack()
  await page.locator('button[data-pronuntia]').first().waitFor()
  await page.goto(forum)
  assert.equal(await page.locator('button[data-pronuntia]').count(), 0)
  assert.deepEqual(errors, [])
})

test('Firefox executes generated userscript twice at narrow width without requesting anything', async t => {
  const browser = await firefox.launch()
  t.after(() => browser.close())
  const context = await browser.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true })
  const { page, errors } = await fixture(context)
  await exercise(page, async url => {
    await page.goto(url)
    await page.addScriptTag({ path: userscript })
    await page.addScriptTag({ path: userscript })
  }, false)
  await page.goBack()
  await page.reload()
  await page.addScriptTag({ path: userscript })
  assert.equal(await page.locator('button[data-pronuntia]').count(), 2)
  await page.goForward()
  assert.equal(page.url(), destination)
  assert.deepEqual(errors, [])
})

// Supply deterministic voices on hosts without an installed English voice.
async function installBrowserSpeech(page: Page) {
  await page.evaluate(() => {
    const voices = [
      { name: 'Online', lang: 'en-US', localService: false, voiceURI: 'cloud' },
      { name: 'Installed', lang: 'en-GB', localService: true, voiceURI: 'local' }
    ]
    const speech = Object.assign(new EventTarget(), {
      getVoices: () => voices,
      speak(item: SpeechSynthesisUtterance) {
        const log = document.body.dataset
        log.spoken = item.text
        log.requests = (log.requests || '') + item.voice!.voiceURI + '/' + item.rate + ' '
        if (log.failNext) {
          delete log.failNext
          item.onerror?.({ error: 'synthesis-failed' } as SpeechSynthesisErrorEvent)
          return
        }
        item.onstart?.(new Event('start') as SpeechSynthesisEvent)
        item.onend?.(new Event('end') as SpeechSynthesisEvent)
      },
      cancel() {}
    })
    Object.defineProperties(window, {
      speechSynthesis: { value: speech },
      SpeechSynthesisUtterance: { value: class {
        text: string
        constructor(text: string) { this.text = text }
      } }
    })
  })
}

test('a synthetic guide changes speech, word practice and source together', async t => {
  const files = await artifacts(compile([guides]))
  const browser = await chromium.launch({ channel: 'chromium' })
  t.after(() => browser.close())
  const { page, errors } = await fixture(await browser.newContext())
  await page.goto(poppy)
  await installBrowserSpeech(page)
  await page.addScriptTag({ content: files.get(userscriptFile)!.toString() })
  await page.getByRole('button', { name: 'Pronounce ' + draft.name }).click()
  const panel = page.getByRole('region', { name: 'Pronunciation' })
  const reading = panel.getByRole('combobox', { name: 'Reading' })
  const hint = panel.locator('.hint')
  const source = panel.getByRole('link', { name: 'Guide 1' })
  const word = panel.getByRole('button', { name: 'californica', exact: true })
  const spoken = () => page.locator('body').getAttribute('data-spoken')
  assert.equal(await reading.inputValue(), primary.id)
  assert.equal(await spoken(), draft.name)
  assert.equal(await hint.innerText(), primary.hint)
  assert.equal(await source.getAttribute('href'), primary.references[0])
  await word.click()
  assert.equal(await spoken(), 'californica')
  assert.ok(await hint.isHidden())
  await reading.selectOption(secondary.id)
  assert.equal(await spoken(), secondary.speakAs)
  assert.equal(await hint.innerText(), secondary.hint)
  assert.match(await panel.getByRole('status').innerText(), /^Synthesized · reviewed guide/)
  await word.click()
  assert.equal(await spoken(), 'test word')
  assert.equal(await hint.innerText(), 'word hint')
  assert.equal(await source.getAttribute('href'), secondary.references[0])
  assert.deepEqual(errors, [])
})

test('browser voices require an explicit opt-in and Reset goes back to local speech', async t => {
  const browser = await chromium.launch({ channel: 'chromium' })
  t.after(() => browser.close())
  const { page, errors } = await fixture(await browser.newContext())
  await page.goto(poppy)
  await installBrowserSpeech(page)
  await page.addScriptTag({ path: userscript })
  await page.getByRole('button', { name: 'Pronounce ' + draft.name }).click()
  const panel = page.getByRole('region', { name: 'Pronunciation' })
  await panel.getByText('Voice and speed', { exact: true }).click()
  const engine = panel.getByRole('combobox', { name: 'Speech engine' })
  const requests = () => page.locator('body').getAttribute('data-requests')
  assert.equal(await engine.inputValue(), 'local')
  await engine.press('r')
  await engine.press('Tab')
  assert.ok(await panel.getByRole('button', { name: 'Preview voice' }).isDisabled())
  await panel.getByRole('button', { name: 'Cancel' }).click()
  assert.equal(await engine.inputValue(), 'local')
  await engine.press('r')
  await engine.press('Tab')
  await panel.getByRole('button', { name: 'Allow remote voices' }).click()
  assert.equal(await requests(), 'local/0.9 ')
  await panel.getByRole('button', { name: 'Preview voice' }).click()
  await page.evaluate(() => { document.body.dataset.failNext = 'yes' })
  await panel.getByRole('button', { name: 'Slower' }).click()
  const retry = panel.getByRole('button', { name: 'Retry' })
  await retry.waitFor()
  // Page script must not replace the failed request or its speed.
  await panel.getByRole('button', { name: 'californica', exact: true }).evaluate(button => (button as HTMLElement).click())
  await retry.click()
  assert.equal(await page.locator('body').getAttribute('data-spoken'), draft.name)
  assert.equal(await requests(), 'local/0.9 cloud/0.9 cloud/0.62 cloud/0.62 ')
  await panel.getByText('Compare voices', { exact: true }).click()
  const playSample = panel.getByRole('button', { name: 'Play sample' })
  await playSample.evaluate(control => (control as HTMLElement).click())
  assert.equal(await requests(), 'local/0.9 cloud/0.9 cloud/0.62 cloud/0.62 ')
  const speed = panel.getByRole('combobox', { name: 'Default speed' })
  await speed.press('c')
  await speed.press('Tab')
  await panel.getByRole('slider', { name: 'Speech rate' }).press('ArrowRight')
  await playSample.click()
  const result = panel.getByRole('listitem')
  assert.match(await result.innerText(), /Remote · Online.*0\.91×/)
  assert.match(await result.innerText(), /Start \d+ ms/)
  await panel.getByRole('button', { name: 'Reset' }).click()
  assert.equal(await engine.inputValue(), 'local')
  assert.equal(await result.count(), 0)
  await panel.getByRole('button', { name: 'Replay' }).click()
  assert.equal(await requests(), 'local/0.9 cloud/0.9 cloud/0.62 cloud/0.62 cloud/0.91 local/0.9 ')
  assert.deepEqual(errors, [])
})

test('500-card userscript performance fixture', async t => {
  const browser = await chromium.launch({ channel: 'chromium' })
  t.after(() => browser.close())
  const page = await browser.newPage()
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const origin = 'https://fixture.invalid'
  await page.route('**/*', route => {
    const url = route.request().url()
    if (url === origin + '/fixtures/performance.html') {
      return route.fulfill({ contentType: 'text/html', body: readFileSync('fixtures/performance.html') })
    }
    if (url === origin + '/dist/pronuntia.user.js') {
      return route.fulfill({ contentType: 'text/javascript', body: readFileSync(userscript) })
    }
    errors.push(url)
    return route.abort()
  })
  await page.goto(origin + '/fixtures/performance.html')
  // Selector queries and animation frame polling can affect the counters.
  await page.waitForFunction(() => document.getElementById('result')?.hasAttribute('data-pass'),
    undefined, { polling: 100 })
  const result = page.locator('#result')
  t.diagnostic(await result.innerText())
  assert.equal(await result.getAttribute('data-pass'), 'yes')
  assert.deepEqual(errors, [])
})
