# Tile-grid site: design

Date: 2026-12-26. Status: approved, with the motion changes from the review.

## Intent

Rebuild the interface of `easaen.swf` (EASA 2006, Flash 8) with current web tools.
The interface is the product: colours, grid, labels, and how content appears.
The content is sample data and must be easy to replace.

Items marked **(call)** are builder decisions that nobody requested. Change them freely.

## Goals

- Recognisably the same interface as the original.
- Add, remove, rename or reorder sections by editing files in `content/`. No code change.
- A fully static result on Cloudflare.

## Non-goals

- Recovery of the 2006 content, the external XML files, or the old downloads.
- The countdown, the custom scrollbar, the banner, and the special list pages for workshops, lectures and events.
- An admin page, server code, a framework, a dark theme.

## Failure conditions

- The site looks like a generic card grid.
- An animation blocks input, or leaves a tile in the wrong place.
- A content edit needs a JavaScript or CSS edit.

## Approaches

| Approach | Trade-off | Result |
|---|---|---|
| A. One JSON file | No build, but long text is difficult to edit | Rejected |
| B. Markdown folder, small config, one build step | Easy to edit, Git history; needs a build and one Markdown library | **Chosen by the user** |
| C. Browser editor with KV or D1 | Edits without a commit; needs login and server code | Rejected |

## Content

```
site.json
content/
  01-blog.md               tile
  02-info/
    index.md               tile with sub-tiles; front matter only
    01-what-is-easa.md     sub-tile
```

- The numeric prefix sets the order. The rest of the name is the URL slug.
- Front matter has two keys: `label` (required) and `new` (optional, `true` makes the tile blink).
- `new` applies to top-level tiles only, as in the original.
- One level of nesting. The original has the same limit.
- As in the original, a section with sub-tiles shows no text of its own.
- Markdown is trusted, because only repository authors write it. Labels and the title are HTML-escaped.

The build stops with the file name in the message for: a missing or empty `label`, an unknown key,
a duplicate slug, a name without a numeric prefix, a folder without `index.md` or without sub-tiles,
body text in `index.md`, deeper nesting, or an invalid `site.json`.

`site.json`:

```json
{
  "title": "EASA 006",
  "back": "back",
  "columns": 4,
  "palette": ["#d21312", "#c1d9ed", "#65abe3", "#fcfbfb", "#93924e", "#f5b316"],
  "speed": 1
}
```

The palette is the original one. `speed` multiplies all animation durations.
The sample content is 12 sections and 16 sub-tiles with the original labels, and short text from the SWF.

## Interface

Home:

```
+-----------+-----------+-----------+-----------+
| [ blog ]  | [ info ]  | [ accom ] | [ faq ]   |
+-----------+-----------+-----------+-----------+
| [ work ]  | [ prog ]  | [ comp ]  | [ cont ]  |
+-----------+-----------+-----------+-----------+
| [ spons ] | [ appl ]  | [ press ] | [ down ]  |
+-----------+-----------+-----------+-----------+
```

Section with sub-tiles, then an open sub-tile:

```
+-----------+-----------+-----------------------+
| [ info ]  | [ what ]  |                       |
+-----------+-----------+                       |
| [ back ]  | [ buda ]  |                       |
+-----------+-----------+                       |
|           | [ prac ]  |                       |
+-----------+-----------+-----------------------+

+-----------+-----------------------------------+
| [ info ]  |  Heading                          |
+-----------+                                   |
| [ what ]  |  Content, scrolls in this pane    |
+-----------+                                   |
| [ back ]  |                                   |
+-----------+-----------------------------------+
```

A section without sub-tiles opens its content in the same right-hand pane, with `[ back ]` below its tile.

- **Layout:** tiles are square. The module fills the window in one direction and is centred in the other. Extra tiles add rows, so the tiles get smaller; below 120 px they stop, and the page scrolls. More than three sub-tiles continue in the next column, as in the original.
- **Type:** Verdana with system fallbacks, as in the original **(call)**. Labels sit top left as `[ label ]`.
- **Colour:** white page. Each view shuffles the palette, and repeats it when there are more tiles than colours. A tile rests at 10% colour and goes to 100%.
- **Tile edges:** a thin line separates tiles, because one palette colour is almost white **(call)**.
- **Label contrast:** resting labels are darker than the original `#aaaaaa`. Active labels are black or white, whichever has more contrast with the tile **(call)**.

### Motion

Timings come from the ActionScript. The original ran at 50 fps. The rebuild runs at 60 fps or more:
motion follows the display refresh rate and changes only `transform` and `opacity`, so the browser
does no layout work for each frame. The scramble keeps its own 20 ms tick.
One `requestAnimationFrame` loop (the anime.js engine) drives every effect, with no CSS transitions or `setInterval`.

| Event | Original | Rebuild |
|---|---|---|
| Hover or focus | 10% to 100% in about 180 ms | Same |
| Label scramble | Random characters; letters settle in random order, about `length + 9` ticks | Same rule, same character set |
| Tiles appear | Fade in over about 500 ms | Same |
| New tile | Blinks between 10% and 40% | Same, but stops after 5 seconds **(call, accessibility)** |
| Open | Tile moves up, then left; about 150 ms for each axis, with a small overshoot | Same path and overshoot, 150 ms for each axis |
| Open sub-tile | Back moves down, then the sub-tile moves up or down, then left | Same order |
| Back | The reverse path | Same |

The latest input wins. A click during an animation completes the current one at once, then starts the next.

### Navigation

- URLs are `#/info` and `#/info/what-is-easa`. Browser back and forward work.
- A direct link shows its view without the slide. An unknown address shows the grid.
- Tiles are real links. Focus acts like hover. Escape does the same as `[ back ]`.
- After opening, focus moves to the content. After back, focus returns to the tile.
- Screen readers get the plain label, not the scrambled text.
- With `prefers-reduced-motion`, views change at once: no slide, scramble or blink.
- Without JavaScript, the page shows all sections as readable text with links.

### Small screens

- Below 480 px, the grid has two columns of square tiles, fills the width, and scrolls.
- An open view shows the section tile and back side by side. Sub-tiles or the open sub-tile follow in the next row, then content at full width.
- Touch has no hover. A tap opens the tile, which goes to full colour as it moves.

## Implementation

```
build.mjs        content/ + site.json + src/ -> dist/
build.test.mjs   node:test
src/             index.html, style.css, app.js
wrangler.jsonc   static assets from dist/
```

- One HTML page contains all content. `app.js` reads it from the page, so there is no second data format.
- Dependencies: `animejs` 5 (motion) and `marked` 18 (Markdown). `wrangler` 4 is a development dependency.
- The anime.js file is copied into `dist/`, so the site makes no third-party request.
- The scramble is a small function in `app.js`.
- Commands: `npm run build`, `npm test`, `npm run dev`, `npm run deploy`. The user runs the deploy.
- The SWF, `index.md` and the GitHub Pages site stay. `_config.yml` excludes the new files from Jekyll **(call)**.

## Checks

- Frame rate during slides: 60 fps.
- Automated: order, nesting, escaping, and each build error above.
- In a browser: home, open, sub-tile, back, fast repeated clicks, direct links, browser history, keyboard, reduced motion, phone width, no JavaScript, and a new Markdown file that appears as a tile.

## Left to the builder

Exact easing curves, spacing, type sizes, and the structure inside `app.js`.
