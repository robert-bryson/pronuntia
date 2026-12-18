import { test } from 'node:test'
import assert from 'node:assert/strict'
import { globSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import pkg from '../package.json' with { type: 'json' }

function localLinks(file: string) {
  const markdown = readFileSync(file, 'utf8')
  const links = Array.from(markdown.matchAll(/\]\(([^)\s]+)\)/g), match => match[1]!.split('#')[0]!)
  return links.filter(link => link && !link.startsWith('https://'))
}

test('relative links resolve from each source document', () => {
  for (const file of globSync(['*.md', 'docs/*.md', 'store/**/*.md'])) {
    for (const link of localLinks(file)) {
      assert.ok(statSync(join(dirname(file), link), { throwIfNoEntry: false }), file + ' links to ' + link)
    }
  }
})

test('release documents can travel together without the source tree', () => {
  const assets = ['LICENSE', 'CREDITS.txt', 'PRIVACY.md', 'TESTED.md', 'RELEASE.md']
  for (const file of ['PRIVACY.md', 'docs/TESTED.md', 'docs/RELEASE.md']) {
    for (const link of localLinks(file)) assert.ok(assets.includes(link), file + ' links to ' + link)
  }
  const notes = readFileSync('docs/RELEASE.md', 'utf8')
  for (const target of ['firefox.xpi', 'chromium.zip']) {
    assert.ok(notes.includes(pkg.name + '-' + pkg.version + '-' + target))
  }
})
