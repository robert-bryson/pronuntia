import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import { chromium, firefox, type BrowserContext, type Page } from 'playwright'
import cases from '../fixtures/dom-cases.json' with { type: 'json' }

const extension = resolve('dist/chromium')
const userscript = resolve('dist/inat-pronounce.user.js')
const poppy = 'https://www.inaturalist.org' + cases[0]!.path
const observation = 'https://inaturalist.org' + cases[1]!.path
const destination = 'https://inaturalist.org/taxa/48627'
const forum = 'https://forum.inaturalist.org/'
const pages = new Map([
  [poppy.split('#')[0]!, cases[0]!.html],
  [observation, cases[1]!.html + cases[20]!.html],
  [destination, '<h1>Taxon detail</h1>'],
  [forum, cases[0]!.html]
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

async function exercise(page: Page, load: (url: string) => Promise<void>) {
  await load(poppy)
  const speaker = page.getByRole('button', { name: 'Pronounce Eschscholzia californica' })
  await speaker.waitFor()
  assert.equal(await speaker.count(), 1)
  await speaker.press('Enter')
  const panel = page.getByRole('region', { name: 'Pronunciation' })
  await panel.waitFor()
  assert.match(await panel.getByRole('status').innerText(), /Synthesized estimate/)
  assert.equal(page.url(), poppy)
  const replay = panel.getByRole('button', { name: 'Replay' })
  assert.equal(await replay.evaluate(b => b.matches(':focus')), true)
  await panel.getByRole('button', { name: 'Slower' }).click()
  await panel.getByRole('button', { name: 'californica', exact: true }).click()
  await page.keyboard.press('Escape')
  assert.equal(await speaker.evaluate(b => b.matches(':focus')), true)
  assert.equal(await speaker.getAttribute('aria-expanded'), 'false')
  await speaker.press('Space')
  await panel.waitFor()
  const bounds = await panel.boundingBox()
  assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= page.viewportSize()!.width)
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
  await exercise(page, async url => { await page.goto(url) })
  await page.goBack()
  await page.locator('button[data-inat-pronounce]').first().waitFor()
  await page.goto(forum)
  assert.equal(await page.locator('button[data-inat-pronounce]').count(), 0)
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
  })
  await page.goBack()
  await page.reload()
  await page.addScriptTag({ path: userscript })
  assert.equal(await page.locator('button[data-inat-pronounce]').count(), 2)
  await page.goForward()
  assert.equal(page.url(), destination)
  assert.deepEqual(errors, [])
})

test('500-card userscript performance fixture', async t => {
  const browser = await chromium.launch({ channel: 'chromium' })
  t.after(() => browser.close())
  const page = await browser.newPage()
  const errors: string[] = []
  await page.route('**/*', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/fixtures/performance.html') {
      return route.fulfill({ contentType: 'text/html', body: readFileSync('fixtures/performance.html') })
    }
    if (path === '/dist/inat-pronounce.user.js') {
      return route.fulfill({ contentType: 'text/javascript', body: readFileSync(userscript) })
    }
    errors.push(path)
    return route.abort()
  })
  await page.goto('https://fixture.invalid/fixtures/performance.html')
  const result = page.locator('#result[data-pass]')
  await result.waitFor()
  t.diagnostic(await result.innerText())
  assert.equal(await result.getAttribute('data-pass'), 'yes')
  assert.deepEqual(errors, [])
})
