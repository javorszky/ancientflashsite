import { cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { marked } from 'marked'

const fail = (file, message) => { throw new Error(`${file}: ${message}`) }

const escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const escape = value => String(value).replace(/[&<>"']/g, c => escapes[c])

export function loadSite(root) {
  const file = join(root, 'site.json')
  let site
  try { site = JSON.parse(readFileSync(file, 'utf8')) } catch (error) { fail(file, error.message) }
  const { title, back, columns, palette, speed } = site ?? {}
  if (typeof title !== 'string' || !title.trim()) fail(file, '"title" must be text')
  if (typeof back !== 'string' || !back.trim()) fail(file, '"back" must be text')
  if (!Number.isInteger(columns) || columns < 2 || columns > 8) fail(file, '"columns" must be a whole number from 2 to 8')
  if (!Array.isArray(palette) || !palette.length || !palette.every(c => /^#[0-9a-f]{6}$/i.test(c))) fail(file, '"palette" must be a list of colours such as "#d21312"')
  if (typeof speed !== 'number' || !(speed > 0)) fail(file, '"speed" must be a number above 0')
  return { title, back, columns, palette, speed }
}

function readPage(file) {
  const text = readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
  const match = /^---\n([\s\S]*?)^---[ \t]*(?:\n|$)([\s\S]*)$/m.exec(text)
  if (!match || match.index) fail(file, 'must start with front matter between two "---" lines')
  const meta = {}
  for (const line of match[1].split('\n')) {
    if (!line.trim()) continue
    const [, key, raw] = /^(\w+):(.*)$/.exec(line) ?? fail(file, `cannot read front matter line "${line}"`)
    if (key !== 'label' && key !== 'new') fail(file, `unknown front matter key "${key}"`)
    meta[key] = raw.trim().replace(/^(["'])(.*)\1$/, '$2')
  }
  if (!meta.label) fail(file, '"label" is missing or empty')
  if (![undefined, 'true', 'false'].includes(meta.new)) fail(file, '"new" must be true or false')
  return { label: meta.label, isNew: meta.new === 'true', body: match[2].trim() }
}

export function loadContent(dir, parent = '') {
  const seen = new Set()
  return readdirSync(dir, { withFileTypes: true })
    .filter(entry => !entry.name.startsWith('.') && !(parent && entry.name === 'index.md'))
    .map(entry => {
      const file = join(dir, entry.name)
      const pattern = entry.isDirectory() ? /^(\d+)-([a-z0-9-]+)$/ : /^(\d+)-([a-z0-9-]+)\.md$/
      const [, order, slug] = pattern.exec(entry.name) ?? fail(file, 'name must look like "01-name.md" or "01-name/", in lower case')
      return { entry, file, order: Number(order), slug }
    })
    .sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug))
    .map(({ entry, file, slug }) => {
      if (seen.has(slug)) fail(file, `"${slug}" is used twice`)
      seen.add(slug)
      const path = parent + slug
      if (!entry.isDirectory()) {
        const { body, ...page } = readPage(file)
        if (parent && page.isNew) fail(file, '"new" works only on top-level tiles')
        return { path, ...page, html: marked.parse(body), children: [] }
      }
      if (parent) fail(file, 'folders can be only one level deep')
      const index = join(file, 'index.md')
      if (!readdirSync(file).includes('index.md')) fail(file, 'folder needs an index.md')
      const { body, ...page } = readPage(index)
      if (body) fail(index, 'a section with sub-tiles cannot have text; move it to a sub-tile')
      const children = loadContent(file, `${slug}/`)
      if (!children.length) fail(file, 'folder needs at least one sub-tile')
      return { path, ...page, html: null, children }
    })
}

// WCAG contrast: black wins when the relative luminance is above 0.179
export function ink(hex) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000000' : '#ffffff'
}

const tile = (path, label, href, attributes = '') =>
  `<a class="tile" href="${href}" data-path="${path}" aria-label="${escape(label)}"${attributes}>` +
  `<span class="fill"></span><span class="label" aria-hidden="true">[ ${escape(label)} ]</span></a>`

export function render(template, site, sections) {
  const tiles = sections.flatMap(section => [
    tile(section.path, section.label, `#/${section.path}`, section.isNew ? ' data-new' : ''),
    ...section.children.map(child => tile(child.path, child.label, `#/${child.path}`, ` data-parent="${section.path}"`)),
  ])
  tiles.push(tile('@back', site.back, '#/', ' hidden'))
  const page = ({ path, label, html }) =>
    `<section id="/${path}" tabindex="-1" aria-label="${escape(label)}">\n<h2>${escape(label)}</h2>\n${html ?? ''}</section>`
  const values = {
    title: escape(site.title),
    palette: escape(JSON.stringify(site.palette.map(fill => [fill, ink(fill)]))),
    speed: site.speed,
    columns: site.columns,
    tiles: tiles.join('\n'),
    content: sections.flatMap(section => [section, ...section.children]).map(page).join('\n'),
  }
  return template.replace(/{{(\w+)}}/g, (_, key) => values[key])
}

export function build(root) {
  const html = render(readFileSync(join(root, 'src/index.html'), 'utf8'), loadSite(root), loadContent(join(root, 'content')))
  const dist = join(root, 'dist')
  rmSync(dist, { recursive: true, force: true })
  cpSync(join(root, 'src'), dist, { recursive: true })
  writeFileSync(join(dist, 'index.html'), html)
  cpSync(fileURLToPath(new URL('node_modules/animejs/dist/bundles/anime.esm.min.js', import.meta.url)), join(dist, 'anime.js'))
}

if (process.argv[1] && basename(process.argv[1]) === 'build.mjs') {
  try { build(import.meta.dirname) } catch (error) { console.error(`Build failed. ${error.message}`); process.exit(1) }
}
