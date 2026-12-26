// anime.js runs every effect from one requestAnimationFrame loop.
import { animate, createTimeline, createTimer, utils } from './anime.js'

const { body } = document
const nav = document.getElementById('tiles')
const main = document.getElementById('content')
const palette = JSON.parse(body.dataset.palette)
const speed = Number(body.dataset.speed)
const narrow = matchMedia('(max-width: 479px)')
const still = matchMedia('(prefers-reduced-motion: reduce)')
const siteTitle = document.title

const SLIDE = 150 * speed
const FADE = 500 * speed
const TICK = 20 * speed
const HOVER = 180 * speed
// 40 steps of 0.7 per 20 ms in the original. Four rounds stay below the 5 second limit of WCAG 2.2.2.
const BLINK = 1143
const ROUNDS = 4
// The original character set. The dashes make the noise mostly quiet.
const NOISE = [...' '.repeat(9) + '-'.repeat(50) + "0123456789aábcdeéfghiíjklmnoóöőpqrstuúüűvwxyzAÁBCDEÉFGHIÍJKLMNOÓÖŐPQRSTUÚÜŰVWXYZ'+!%/=()@{}*" + '-'.repeat(78)]

const tiles = new Map([...nav.children].map(el => {
  const label = el.querySelector('.label')
  return [el.dataset.path, {
    el, label, fill: el.querySelector('.fill'), text: [...label.textContent], parent: el.dataset.parent ?? '', isNew: 'new' in el.dataset,
  }]
}))
const back = tiles.get('@back')
// The ids serve the page without JavaScript. Here they would make the browser scroll to the section.
const pages = new Map([...main.children].map(el => {
  const path = el.id.slice(1)
  el.removeAttribute('id')
  return [path, el]
}))

const childrenOf = parent => [...tiles].filter(([path, tile]) => path !== '@back' && tile.parent === parent).map(([path]) => path)
const depth = path => path ? path.split('/').length : 0
const shuffle = list => {
  const copy = [...list]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

const columnCount = () => narrow.matches ? 2 : Number(body.dataset.columns)
const homeRows = () => Math.max(3, Math.ceil(childrenOf('').length / columnCount()))

// Which tiles a view shows, and the [column, row] of each.
function layout(path) {
  const columns = columnCount()
  if (!path) return new Map(childrenOf('').map((p, i) => [p, [i % columns, Math.floor(i / columns)]]))
  const { parent } = tiles.get(path)
  if (parent) return new Map([[parent, [0, 0]], [path, [0, 1]], ['@back', narrow.matches ? [1, 0] : [0, 2]]])
  const subs = childrenOf(path)
  const rows = Math.max(homeRows(), Math.ceil(subs.length / (columns - 1)))
  return new Map([
    [path, [0, 0]],
    ...subs.map((p, i) => [p, narrow.matches ? [i % 2, 1 + Math.floor(i / 2)] : [1 + Math.floor(i / rows), i % rows]]),
    ['@back', narrow.matches ? [1, 0] : [0, 1]],
  ])
}

function scramble(tile) {
  tile.noise?.cancel()
  const { label, text } = tile
  if (still.matches) {
    label.textContent = text.join('')
    return
  }
  const order = shuffle(text.keys())
  let shown = -1
  const draw = timer => {
    const count = Math.floor(timer.currentTime / TICK)
    if (count === shown) return
    shown = count
    const out = [...text]
    order.forEach((position, i) => {
      if (count < i + 5) out[position] = NOISE[Math.floor(Math.random() * NOISE.length)]
    })
    label.textContent = out.join('')
  }
  tile.noise = createTimer({ duration: (text.length + 5) * TICK, onUpdate: draw, onComplete: draw })
}

// Moves the colour layer to its lit or resting level. A resting new tile then blinks.
function colour(tile) {
  const { el, fill, isNew } = tile
  const on = el.classList.contains('on')
  tile.glow?.cancel()
  if (still.matches) {
    utils.set(fill, { opacity: on ? 1 : isNew ? .25 : .1 })
    return
  }
  const blink = () => {
    tile.glow = createTimer({
      duration: BLINK * ROUNDS,
      onUpdate: ({ currentTime }) => utils.set(fill, { opacity: currentTime % BLINK < BLINK / 2 ? .1 : .4 }),
      onComplete: () => utils.set(fill, { opacity: .1 }),
    })
  }
  tile.glow = animate(fill, { opacity: on ? 1 : .1, duration: HOVER, ease: 'linear', onComplete: () => { if (isNew && !on) blink() } })
}

function light(tile) {
  const { el } = tile
  const on = el.classList.contains('moving') || (tile.hover && !el.hidden) || el.matches(':focus-visible')
  if (el.classList.contains('on') === on) return
  el.classList.toggle('on', on)
  scramble(tile)
  colour(tile)
}

let view = null
let cells = new Map()
let motion = null

// The module keeps the size of the home grid. On a phone it is only as tall as the view, with the text below it.
function size() {
  const used = 1 + Math.max(...[...cells.values()].map(([, row]) => row))
  body.style.setProperty('--rows', narrow.matches ? used : Math.max(homeRows(), used))
}

// Puts every tile in its final place for the current view.
function place() {
  for (const [path, tile] of tiles) {
    const cell = cells.get(path)
    tile.el.hidden = !cell
    if (!cell) tile.hover = false
    else utils.set(tile.el, { translateX: `${cell[0] * 100}%`, translateY: `${cell[1] * 100}%`, opacity: 1 })
    tile.el.classList.remove('moving')
    light(tile)
  }
}

function paint(paths, kept) {
  const used = kept.map(path => tiles.get(path).colour)
  const free = shuffle(palette.filter(colour => !used.includes(colour)))
  const pool = free.length ? free : shuffle(palette)
  paths.forEach((path, i) => {
    const tile = tiles.get(path)
    tile.colour = pool[i % pool.length]
    tile.el.style.setProperty('--colour', tile.colour[0])
    tile.el.style.setProperty('--ink', tile.colour[1])
  })
}

function go() {
  const hash = location.hash.slice(2)
  const next = tiles.has(hash) && hash !== '@back' ? hash : ''
  if (next === view) return

  // Finish a slide that is still running, so that the new one starts from a known place.
  motion?.cancel()
  if (view !== null) place()

  const first = view === null
  const previous = view ?? ''
  const before = cells
  view = next
  cells = layout(view)
  const deeper = depth(view) > depth(previous)
  const kept = [...cells.keys()].filter(path => before.has(path))
  const arriving = [...cells.keys()].filter(path => !before.has(path))
  const page = pages.get(view)
  const hasText = view && !childrenOf(view).length

  paint(arriving, kept)
  back.el.href = `#/${view && tiles.get(view).parent}`
  document.title = view ? `${tiles.get(view).el.ariaLabel} – ${siteTitle}` : siteTitle
  for (const [path, { el }] of tiles) {
    el.hidden = !kept.includes(path)
    if (path === view || path === tiles.get(view)?.parent) el.setAttribute('aria-current', 'true')
    else el.removeAttribute('aria-current')
  }
  main.querySelector('.open')?.classList.remove('open')
  main.hidden = true
  size()
  scrollTo(0, 0)

  const reveal = () => {
    for (const path of arriving) {
      tiles.get(path).el.hidden = false
      colour(tiles.get(path))
    }
    for (const path of kept) {
      tiles.get(path).el.classList.remove('moving')
      light(tiles.get(path))
    }
    if (hasText) {
      page.classList.add('open')
      main.hidden = false
      main.scrollTop = 0
    }
    if (first) return
    const origin = [previous, tiles.get(previous)?.parent].find(path => path !== view && cells.has(path))
    const target = !deeper && origin ? tiles.get(origin).el : hasText ? page : tiles.get(childrenOf(view)[0]).el
    target.focus({ preventScroll: true })
  }

  if (still.matches) {
    place()
    reveal()
    return
  }

  // One tile at a time, one axis at a time. Going in: back tile first, up then left. Going out: the reverse.
  motion = createTimeline({ onComplete: place })
  let time = 0
  const movers = kept.sort((a, b) => ((b === '@back') - (a === '@back')) * (deeper ? 1 : -1))
  for (const path of movers) {
    const { el } = tiles.get(path)
    const from = before.get(path)
    const to = cells.get(path)
    for (const axis of deeper ? [1, 0] : [0, 1]) {
      if (from[axis] === to[axis]) continue
      el.classList.add('moving')
      motion.add(el, {
        [axis ? 'translateY' : 'translateX']: [`${from[axis] * 100}%`, `${to[axis] * 100}%`],
        duration: SLIDE,
        ease: 'outBack(1.4)',
      }, time)
      time += SLIDE
    }
    light(tiles.get(path))
  }
  if (arriving.length) {
    const els = arriving.map(path => tiles.get(path).el)
    utils.set(els, { opacity: 0 })
    for (const path of arriving) {
      const [column, row] = cells.get(path)
      utils.set(tiles.get(path).el, { translateX: `${column * 100}%`, translateY: `${row * 100}%` })
    }
    motion.add(els, { opacity: [0, 1], duration: FADE, ease: 'linear' }, time)
  }
  motion.call(reveal, time)
}

for (const tile of tiles.values()) {
  const { el } = tile
  // Touch has no hover: a tap lights the tile while it moves.
  el.addEventListener('pointerenter', event => { tile.hover = event.pointerType !== 'touch'; light(tile) })
  el.addEventListener('pointerleave', () => { tile.hover = false; light(tile) })
  el.addEventListener('focus', () => light(tile))
  el.addEventListener('blur', () => light(tile))
}
addEventListener('hashchange', go)
addEventListener('keydown', event => {
  if (event.key === 'Escape' && view) location.hash = back.el.hash
})
narrow.addEventListener('change', () => {
  motion?.complete()
  cells = layout(view)
  size()
  place()
})
history.scrollRestoration = 'manual'
body.classList.add('ready')
go()
