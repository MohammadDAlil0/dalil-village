# Dalil Village · قرية دليل

A small pixel village in the browser, and a living guide to Mohammad Saeed Dalil. Walk in, talk to the residents, and
find your way to Mohammad's work. "Dalil" (دليل) means guide.

**Play:** https://mohammaddalil0.github.io/dalil-village/ · **Read instead:**
https://mohammaddalil0.github.io/dalil-village/directory/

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

## Run it

Needs Node 20.19+ or 22.12+.

```bash
npm ci
npm run dev       # http://localhost:5173/dalil-village/
npm run check     # types, content, map and art rules
npm run build     # dist/
npm run size      # gzipped JS against the budget
```

## Add a resident

1. Add them to `src/content/residents.json`: `id`, `name`, `role`, `sprite`, `district`, up to three short `pages`,
   and optional `links` (only the portfolio, the GitHub profile or the ICPC page are allowed).
2. Give them a character in `src/art/characters.ts` (16 x 24 pixel frames with an idle loop), or reuse one.
3. Pick an unused lowercase letter, map it in `src/content/legend.json` (`{"type": "resident", "id": "..."}`), and put
   that letter on a free tile in `src/content/map.txt` with a walkable tile beside it.
4. Run `npm run check` and walk over to them with `npm run dev`.

Buildings work the same way with `places.json` and a rectangle of one character the size of the building's style (see
`src/world/catalog.ts`). [docs/WORLD.md](docs/WORLD.md) is the world bible; [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
explains the code.

## How it is made

Phaser 4, TypeScript and Vite, published by GitHub Actions to GitHub Pages. Every picture and sound is made in code:
no image files, no asset packs, no web fonts, nothing loaded from other sites. Built by Claude, with Mohammad.
