# Contributing to Dalil Village

A small pixel village in the browser that is a living guide to Mohammad Saeed Dalil. Phaser 4.3 + TypeScript + Vite 8,
published to GitHub Pages by `.github/workflows/deploy.yml` on every push to `main`. This repo is public.

Read first: [WORLD.md](WORLD.md) (the world: districts, legend, residents) and [ARCHITECTURE.md](ARCHITECTURE.md) (the
code).

## Conventions

- Content lives in data: `src/content/*.json` and `src/content/map.txt`. Change what a resident says there, never in
  game code. `npm run check` validates it (types, ids, page limits, the map, reachability, links, art).
- The map is an ASCII grid; every character needs a `legend.json` entry. Places fill exactly their style's footprint
  (`src/world/catalog.ts`). Doors need a walkable tile in front. Everyone must be reachable on foot from `@`.
- Art is made in code (`src/art/`): pixel grids for characters and props, painter functions for places and the
  ground, the shared palette in `palette.ts`. No image files, asset packs or web fonts. Check art by eye with the
  dev-only gallery: `/dalil-village/gallery.html?only=characters|props|places|terrain|font`.
- Phaser 4, not 3: check APIs against `node_modules/phaser/types/phaser.d.ts` and the guides in
  `node_modules/phaser/skills/` (start with `v3-to-v4-migration`). No pipelines, preFX/postFX, BitmapMask or Geom.Point.
- TypeScript: relative imports end in `.ts`; erasable syntax only (no enums, namespaces or parameter properties), so
  `scripts/*.ts` run in plain Node. Text goes into the DOM with `textContent`, never `innerHTML`.
- One way of doing things: reuse the helpers that exist (`el()` for DOM, `stamp()`/`rect()` for art, `Walker` for
  movement) instead of adding a second way. New dependencies need a strong reason; Phaser is the only one at runtime.

## Content rules (everything here is public)

- Work facts only as Mohammad's portfolio (https://mohammaddalil0.github.io/) already states them, and never stronger.
  Prefer linking to the case study over restating it. Dialog never names the employer.
- Never: internal system, project or repository names; vendors the portfolio does not name; internal numbers or
  metrics; incidents; colleagues; links to company repositories; e-mail, phone, address, photos, time zones.
- Mohammad's agents only introduce themselves: what kind of helper each one is, in their own manner. Never their
  schedules, output or limits, the crew's history, or what they found.
- Refer to Mohammad by name, never by a pronoun.
- Links may go only to the portfolio (and its case-study pages and anchors), the GitHub profile
  https://github.com/MohammadDAlil0, or the ICPC profile. `npm run check` fails on anything else.
- When in doubt, leave it out.

## Budgets

- At most 500 kB of gzipped JS in total (`npm run size`, enforced in CI); Phaser stays in its own chunk.
- 60 fps on an ordinary laptop; first playable frame in about 2 s on broadband.
- Nothing loaded from third parties at runtime (the build adds a CSP meta tag).
- Keyboard first; Esc always closes; respect `prefers-reduced-motion`.

## Deploying

- `npm run check && npm run build && npm run size` must pass locally; CI runs the same before publishing.
- Commit with this repository's own local git identity (personal), never a global or work identity, and push to
  `main`. No force-pushes. Pull requests are not used here.
- After a push, the Actions run publishes to https://mohammaddalil0.github.io/dalil-village/ in about a minute.
- Add an entry to `src/content/log.json` for each build, so Claude's construction log stays current. Say what was
  built in kind; never list what was removed.
