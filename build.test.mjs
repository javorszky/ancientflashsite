import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { ink, loadContent, loadSite, render } from './build.mjs'

const site = { title: 'T', back: 'back', columns: 4, palette: ['#d21312'], speed: 1 }

function files(t, tree) {
  const root = mkdtempSync(join(tmpdir(), 'tiles-'))
  t.after(() => rmSync(root, { recursive: true }))
  for (const [name, text] of Object.entries(tree)) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), text)
  }
  return root
}
const page = (label, body = '') => `---\nlabel: ${label}\n---\n${body}`

test('orders by number, nests folders and ignores dotfiles', t => {
  const sections = loadContent(files(t, {
    '10-last.md': page('last'),
    '2-info/index.md': '---\nlabel: info\nnew: true\n---\n',
    '2-info/02-b.md': page('b'),
    '2-info/01-a.md': page('a', '# Hi'),
    '1-first.md': page('first', 'one\n\n---\n\ntwo'),
    '.DS_Store': 'x',
  }))
  assert.deepEqual(sections.map(s => s.path), ['first', 'info', 'last'])
  assert.deepEqual(sections[1].children.map(s => s.path), ['info/a', 'info/b'])
  assert.equal(sections[1].isNew, true)
  assert.equal(sections[1].html, null)
  assert.match(sections[1].children[0].html, /<h1>Hi<\/h1>/)
  assert.match(sections[0].html, /one[\s\S]*<hr>[\s\S]*two/)
})

test('reads Windows line endings and quoted labels', t => {
  const [section] = loadContent(files(t, { '1-a.md': '\uFEFF---\r\nlabel: "what: is it?"\r\n---\r\nBody\r\n' }))
  assert.equal(section.label, 'what: is it?')
  assert.equal(section.html, '<p>Body</p>\n')
})

test('shows labels exactly as written', () => {
  const html = render('{{tiles}}{{content}}', site, [{ path: 'a', label: '<b> & $& {{title}}', isNew: true, html: '$1', children: [] }])
  assert.ok(html.includes('[ &lt;b&gt; &amp; $&amp; {{title}} ]'))
  assert.ok(html.includes('data-new'))
  assert.ok(html.includes('$1'))
})

test('picks the readable ink colour', () => {
  assert.equal(ink('#d21312'), '#ffffff')
  assert.equal(ink('#f5b316'), '#000000')
})

for (const [message, tree] of [
  [/front matter/, { '1-a.md': 'text' }],
  [/"label" is missing/, { '1-a.md': '---\nnew: true\n---\n' }],
  [/"label" is missing/, { '1-a.md': page('') }],
  [/unknown front matter key "colour"/, { '1-a.md': '---\nlabel: a\ncolour: red\n---\n' }],
  [/"new" must be/, { '1-a.md': '---\nlabel: a\nnew: yes\n---\n' }],
  [/only on top-level/, { '1-a/index.md': page('a'), '1-a/1-b.md': '---\nlabel: b\nnew: true\n---\n' }],
  [/used twice/, { '1-a.md': page('a'), '2-a.md': page('a') }],
  [/name must look like/, { 'a.md': page('a') }],
  [/needs an index.md/, { '1-a/1-b.md': page('b') }],
  [/at least one sub-tile/, { '1-a/index.md': page('a') }],
  [/cannot have text/, { '1-a/index.md': page('a', 'text'), '1-a/1-b.md': page('b') }],
  [/one level deep/, { '1-a/index.md': page('a'), '1-a/1-b/index.md': page('b') }],
]) test(`rejects content: ${message}`, t => assert.throws(() => loadContent(files(t, tree)), message))

for (const change of [{ title: '' }, { back: 1 }, { columns: 1 }, { palette: ['red'] }, { palette: [] }, { speed: 0 }])
  test(`rejects site.json: ${JSON.stringify(change)}`, t =>
    assert.throws(() => loadSite(files(t, { 'site.json': JSON.stringify({ ...site, ...change }) })), /site\.json/))

test('rejects broken site.json', t => assert.throws(() => loadSite(files(t, { 'site.json': '{' })), /site\.json/))
