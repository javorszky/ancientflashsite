# Tile-grid site Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A static tile-grid site, built from Markdown, with the interface of `easaen.swf`.

**Architecture:** `build.mjs` turns `content/` and `site.json` into one HTML page. `src/app.js` reads the tiles from that page and moves them with anime.js. Cloudflare serves `dist/` as static assets.

**Tech Stack:** Node 22+, `marked` 18, `animejs` 5, `wrangler` 4 (development only), `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-26-tile-grid-site-design.md`

## Global Constraints

- Motion changes only `transform` and `opacity`. 150 ms for each axis. 20 ms scramble tick.
- No third-party request from the page. No server code.
- Leave `easaen.swf` and `index.md` unchanged.
- Commit only when the user asks.

## Review Focus

- Windows line endings in a content file: the file builds normally.
- A quoted label, or a label with `&`, `<`, `$&` or `:`: the label shows exactly as written.
- `.DS_Store` in `content/`: ignored.
- A click during a slide, or browser back during a slide: the final view matches the address.
- A window resize across 480 px with a section open: tiles move to the correct places.

## Task 1: Content build

**Files:** Create `package.json`, `.gitignore`, `site.json`, `build.mjs`, `build.test.mjs`, `src/index.html`, `wrangler.jsonc`. Modify `_config.yml`.

**Produces:**
- `loadSite(root) -> {title, back, columns, palette, speed}`
- `loadContent(dir) -> [{path, label, isNew, html, children}]`; `html` is null for a folder
- `render(template, site, sections) -> string`
- `build(root)` writes `dist/`
- HTML contract: `a.tile[data-path][href="#/path"]` containing `.fill` and `.label`; `[data-parent]` on sub-tiles; `[data-new]`; `a.tile[data-path="@back"]`; `[id="/path"]` for each section; `body[data-palette]` as `[[fill, ink], ...]`; `body[data-speed]`; `body[data-columns]`

- [x] Write tests for order, nesting, escaping, quoted labels, CRLF, dotfiles, ink contrast, and each build error in the spec
- [ ] Run `npm test`: fails, because `build.mjs` is absent (skipped: the tests and the build were written together)
- [x] Implement, then run `npm test`: passes

## Task 2: Interface

**Files:** Create `src/style.css`, `src/app.js`.

**Consumes:** the HTML contract from Task 1.

- [x] `layout(view) -> Map<path, [col, row]>` for home, section and sub-tile, for wide and narrow
- [x] `go()`: completes the current motion, moves kept tiles one axis at a time, fades in new tiles, shows content, moves focus
- [x] `scramble(tile)`: tick `n` shows the final letter at shuffled position `i` when `n >= i + 5`

## Task 3: Sample content

**Files:** Create `content/`: 12 sections, 16 sub-tiles, original labels, short text from the SWF. `info`, `workshop` and `programs` are new.

- [x] `npm run build` makes 28 content tiles

## Task 4: Browser checks

- [x] Each browser check in the spec, and the last two Review Focus items
- [x] Frame rate during a slide is 60 fps or more
