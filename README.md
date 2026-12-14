# Dalil Village · قرية دليل

A small pixel village in the browser, and a living guide to Mohammad Saeed Dalil. Walk in, talk to the residents, and
find your way to Mohammad's work. "Dalil" (دليل) means guide.

The village speaks English or Arabic, one at a time and never mixed. Press L, or use the switch on the title card or
in the top bar; the choice is remembered.

| | English | Arabic |
| --- | --- | --- |
| **Play** | https://mohammaddalil0.github.io/dalil-village/ | https://mohammaddalil0.github.io/dalil-village/?lang=ar |
| **Read instead** | https://mohammaddalil0.github.io/dalil-village/directory/ | https://mohammaddalil0.github.io/dalil-village/ar/directory/ |

The residents stand for parts of Mohammad: the personality (Saeed), last month's news (Mike), the crew of Claude
helpers, the builder (Claude) and a retired helper who plays tawla by the pond (Old Timer). The seven buildings on Work
Street open the case studies on [Mohammad's portfolio](https://mohammaddalil0.github.io/). It keeps growing, a little
at a time.

## Controls

| Keys | What they do |
| --- | --- |
| W A S D or the arrows | walk (hold Shift to hurry) |
| E, Space or Enter | talk, read, go on |
| Esc | close |
| Q | "Where is...?": pick someone and an arrow points the way |
| M | sound on or off (off by default) |
| N | time of day: your clock, dusk, night, day |
| L | English or Arabic |

## Run it

Needs Node 20.19+ or 22.12+.

```bash
npm ci
npm run dev       # http://localhost:5173/dalil-village/ (add ?lang=ar for Arabic)
npm run check     # types, content and UI words in both languages, map and art rules
npm run build     # dist/
npm run size      # gzipped JS against the budget, and checks on the built pages
```

## Add a resident

1. Add them to `src/content/residents.json`: `id`, `name`, `role`, `sprite`, `district`, up to three short `pages`,
   and optional `links` (only the portfolio, the GitHub profile or the ICPC page are allowed).
2. Add their Arabic name to `src/content/glossary.ts`, then their Arabic to `src/content/ar/residents.json` under the
   same `id`: `name`, `role`, `pages` and the `links` labels, each as `{ "t": "the Arabic", "h": "" }`. Run
   `npm run check`: it prints the stamp to put in each `"h"`. See
   [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md#two-languages).
3. Give them a character in `src/art/characters.ts` (16 x 24 pixel frames with an idle loop), or reuse one.
4. Pick an unused lowercase letter, map it in `src/content/legend.json` (`{"type": "resident", "id": "..."}`), and put
   that letter on a free tile in `src/content/map.txt` with a walkable tile beside it.
5. Run `npm run check` and walk over to them with `npm run dev`; press L to read them in the other language.

Buildings work the same way with `places.json`, `ar/places.json` and a rectangle of one character the size of the
building's style (see `src/world/catalog.ts`). [docs/WORLD.md](docs/WORLD.md) is the world bible;
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains the code; [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) has the
rules, the two languages and the Arabic style.

## How it is made

Phaser 4, TypeScript and Vite, published by GitHub Actions to GitHub Pages. Every picture and sound is made in code:
no image files, no asset packs, no web fonts (Arabic uses the system's own fonts), nothing loaded from other sites.
Built by Claude, with Mohammad.
