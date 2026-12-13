# Architecture

Dalil Village is a static site: Phaser 4 (WebGL) for the world, plain DOM for every word on screen, and data files
for all content. Vite builds it; GitHub Actions publishes it to GitHub Pages.

## Layout

```
index.html                 the game page (title, meta, Open Graph)
directory/index.html       the plain HTML directory, filled in at build time from src/content
src/
  main.ts                  shows the UI and title card at once, then loads game/boot.ts
  content/                 ALL words and the map (see docs/WORLD.md)
    *.json, map.txt        the data
    types.ts               the shape of the data
    validate.ts            the rules `npm run check` enforces (links, limits, ids, the map)
    index.ts               loads the data; builds dialog scripts
  world/
    catalog.ts             every ground kind, prop and place style, with sizes; allowed links
    layout.ts              map + legend -> ground, blockers, props, places, residents, talk spots
  art/                     all art, made in code (no image files)
    palette.ts, draw.ts    shared colours and pixel helpers
    characters.ts          the visitor and the residents (16 x 24 pixel grids)
    props.ts               lamps, trees, benches... (pixel grids)
    places.ts              buildings and structures (painter functions)
    terrain.ts             the ground (one painter for the whole map, 3 water frames)
    font.ts                a 5 x 7 pixel font for the title and the gate banner
  game/
    boot.ts                loaded with Phaser after the title is up: creates the game; window.dalil
    VillageScene.ts        the one Phaser scene: sprites, y-sorting, camera, talking, guide arrow
    textures.ts            turns the art into Phaser textures at boot
    lighting.ts            day and night: a multiplied light map plus additive glows, fireflies
    movement.ts            walking with tile collisions (a small box at the feet), corner nudging
    input.ts               keyboard (physical keys, so W A S D work on any layout)
  ui/                      DOM over the canvas: title card, dialog, prompt, HUD, "Where is...?"
  audio/sound.ts           WebAudio sounds made in code, muted until M
plugins/directory.ts       Vite plugins: renders the directory page; at build adds the CSP meta tag and
                           modulepreload hints for the game and Phaser chunks
scripts/check.ts           `npm run check` (with `tsc --noEmit`): content, map and art rules
scripts/size.ts            `npm run size`: gzipped JS against the 500 kB budget
scripts/art-check.ts       checks one art module on its own
gallery.html               dev-only art gallery (never built): /dalil-village/gallery.html?only=places
```

## How a frame comes together

1. **Boot** (`VillageScene.create`): `layoutWorld` reads `map.txt` with `legend.json`. Every map character is ground,
   a prop, a place (a rectangle the size of its style), a resident, or the spawn. The ground under objects is inferred
   from their neighbours. `buildTextures` paints all art to canvases and registers them with Phaser.
2. **Depth**: everything is y-sorted by the bottom edge of its footprint, so the visitor walks behind roofs, trees and
   the gate's arch, and in front of them when south of them.
3. **Movement** (`Walker`): the visitor's feet are a 10 x 6 px box. It moves one axis at a time against the blocking
   grid (water, hedges, fences, props, places, residents) and slides along walls. Speed 64 px/s, 1.6x with Shift.
   Diagonals are normalised. Delta time is capped at 50 ms.
4. **Talking**: `layout.ts` gives every resident, door and sign an anchor and a reach radius. Each frame the nearest one
   in reach (with a bonus for the one the visitor faces) shows the "E" prompt; E, Space or Enter opens the dialog.
   Doors are interacted with from the tile in front of them.
5. **Light**: `lighting.ts` paints a light map (ambient colour plus a glow at every light) to a canvas, multiplies it
   over the world, and adds soft additive glows. It follows the local clock (N cycles clock, dusk, night, day) and
   repaints only when the sky changes.
6. **UI** is DOM: crisp at any zoom, Arabic shaped by the browser, and readable by screen readers (the dialog's full
   text goes to an `aria-live` region; the typewriter is decorative). Text always goes in through `textContent`.

## Rendering

- WebGL with `render.smoothPixelArt` (Phaser 4's mode for scaled pixel art: crisp texels, no shimmer while the
  camera glides). The canvas renders at device pixels (up to 2x) with the Scale Manager zoomed by `1 / dpr`.
- Camera zoom shows about 28 x 16 tiles, in half steps, never past the map's edge.
- Phaser's own keyboard, pointer and audio are off: input is `game/input.ts`, sound is `audio/sound.ts`.

## Budgets

- JS: at most 500 kB gzipped in total (`npm run size`, run in CI). Phaser is in its own chunk (`phaser-*.js`), so a
  content change does not invalidate the cached engine.
- First paint is the title card, from the small `main-*.js` (about 20 kB gzipped). The game (`boot-*.js`) and Phaser
  load behind it through a dynamic import that `modulepreload` hints start at once; a start press made earlier waits
  ("Loading the village…"). `window.dalil.firstFrameMs()` reports the game's first frame.
- No third-party requests at runtime: no web fonts, analytics or CDNs. The CSP meta tag (added at build) enforces it.
- 60 fps on an ordinary laptop: one ground image, about 150 sprites, one light map, a few dozen glows.

## Deploying

Push to `main`. `.github/workflows/deploy.yml` runs `npm ci`, `npm run check`, `npm run build`, `npm run size`, then
publishes `dist/` to GitHub Pages. Every action is pinned to a commit SHA. The site is
https://mohammaddalil0.github.io/dalil-village/ (Vite `base: '/dalil-village/'`).
