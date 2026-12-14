# Architecture

Dalil Village is a static site: Phaser 4 (WebGL) for the world, plain DOM for every word on screen, and data files
for all content, in English and in Arabic. Vite builds it; GitHub Actions publishes it to GitHub Pages.

## Layout

```
index.html                 the game page (title, meta, Open Graph)
directory/index.html       the plain HTML directory in English, filled in at build time from src/content
ar/directory/index.html    the same directory in Arabic (lang="ar" dir="rtl")
src/
  main.ts                  owns the language: sets the page up in it before the UI, switches it (setLanguage)
                           and routes every key press, L first; shows the UI and title card at once, then
                           loads game/boot.ts
  i18n/                    the two languages (plain .ts, no DOM at import time, so Node can import it)
    lang.ts                Lang, dirOf, other; readInitialLang and storeLang; num, count and date, for every
                           number the code shows
    strings.ts             every word the code shows: the `en` table, the `ar` table with stamps, and s()
  content/                 ALL words and the map (see docs/WORLD.md)
    *.json, map.txt        the data, in English
    ar/*.json              the Arabic overlays: only the translated fields, each with the stamp of its English
    types.ts               the shape of the data
    load.ts                the one loader: CONTENT_FILES and assemble(), which gives one Content per language;
                           writes the Blueprint Table's pages from log.json; translations(), for the checker only
    glossary.ts            every name and term with its one Arabic form, and each resident's gender
    validate.ts            the rules `npm run check` enforces (links, limits per language, ids, the map,
                           privacy); stamp()
    index.ts               bundles both languages (the files in CONTENT_FILES); builds dialog scripts, prompts
                           and names in either
  world/
    catalog.ts             every ground kind, prop and place style, with sizes; allowed links; status colours
    layout.ts              map + legend -> ground, blockers, props, places, residents, talk spots
  art/                     all art, made in code (no image files)
    palette.ts, draw.ts    shared colours and pixel helpers
    characters.ts          the visitor and the residents (16 x 24 pixel grids)
    props.ts               lamps, trees, benches... (pixel grids)
    places.ts              buildings and structures (painter functions; the gate also paints an Arabic banner)
    terrain.ts             the ground (one painter for the whole map, 3 water frames)
    font.ts                a 5 x 7 pixel font, Latin only, for the title and the gate banner
    wordmark.ts            قرية دليل as a fixed pixel grid, for the Arabic gate banner and title card
  game/
    boot.ts                loaded with Phaser after the title is up: creates the game; window.dalil
    VillageScene.ts        the one Phaser scene: sprites, y-sorting, camera, talking, guide arrow
    textures.ts            turns the art into Phaser textures at boot, both gate banners included (placeKey)
    lighting.ts            day and night: a multiplied light map plus additive glows, fireflies
    movement.ts            walking with tile collisions (a small box at the feet), corner nudging
    input.ts               keyboard (physical keys, so W A S D and L work on any layout, Arabic included)
  ui/                      DOM over the canvas: title card, dialog, prompt, HUD, "Where is...?", the switch
    dom.ts                 el(), and rich() for UI strings with [Key] and {slot} marks
    ui.css                 every UI style, right to left included
  audio/sound.ts           WebAudio sounds made in code, muted until M
plugins/directory.ts       Vite plugins: PAGES (every HTML page, its language and kind); renders both
                           directories; at build adds each page's CSP meta tag, and bundles the content JSON
                           without its indentation
scripts/check.ts           `npm run check` (with `tsc --noEmit`): content and UI words in both languages, the
                           HTML pages, the map, glyphs and art; self-tests its rules first
scripts/i18n-rules.ts      the language rules as plain functions, shared by check.ts and size.ts
scripts/size.ts            `npm run size`: gzipped JS against the 500 kB budget, then checks on the built pages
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
   text goes to an `aria-live` region; the typewriter is decorative). Text always goes in through `textContent`, in
   the visitor's language.

## Two languages

The village is in English or in Arabic, never both at once. English is the source; every Arabic string records which
English it translates.

### Choosing at start

`main.ts` decides before anything is drawn. `readInitialLang` takes a valid `?lang=en` or `?lang=ar` first (it also
replaces the stored choice), then the choice stored under `dalil-village:lang`, then English. Every storage access is
wrapped in try/catch: the portfolio shares this origin's localStorage, and storage can throw. Without storage the
choice lasts for the visit. `applyDocument` then sets `<html lang dir>`, the tab title, the meta description and the
skip link (its words and the directory it opens), and only then does `createUI` build the UI, so the first paint is
already in that language. Both languages are bundled in `main-*.js`, so a stored Arabic choice never shows English
first. The HTML file itself stays English until `main.ts` runs, because the CSP allows no inline script; nothing is
on screen before then, except the English note for visitors without JavaScript.

### Where the words come from

- **Content**, what residents and places say: English in `src/content/*.json`; Arabic in `src/content/ar/*.json`,
  which holds only the translated fields, each as `{ "t": "the Arabic", "h": "the stamp of the English" }`.
  `load.ts` has the one list of files (`CONTENT_FILES`) and the one merge, `assemble(read)`, which returns
  `{ en, ar }`. The Arabic is the English with every translated field replaced: hrefs, ids, sprites, styles and
  districts always come from the English, and a missing translation falls back to the English (`npm run check`
  fails on it). The game reads the files through `import.meta.glob` (eager, raw, the same list written out, which
  `npm run check` compares); `npm run check` and the directory plugin read them from disk; all three call
  `assemble()`. `npm run check` also calls `translations(read)`: the same walk, which also returns every translated
  field and every problem with the overlays' shape (an id or field the English lacks, a list of another length or
  order). The game never calls it, so none of that is in its bundle. `npm run check` also fails on a `.json` or
  `.txt` file in `src/content`, or a `.json` file in `src/content/ar`, that is not on the list.
- **Arabic-only forms.** A resident's `nameGen` is the name after a preposition, where Arabic changes it: the "Talk
  to" prompt reads تحدّث مع أبي زهر. Elsewhere the name takes the case of its place in the sentence: أبو زهر as a
  subject or on its own (every line today), أبا زهر as an object, and أبي زهر after a preposition or a noun
  (طاولة أبي زهر); the glossary accepts all three. `nameGen` has no English; its stamp is the English name's.
- **The Blueprint Table** has no pages of its own (`"pages": []` in `places.json`): `assemble()` writes them from
  `log.json` in each language. Page 1 lists every build; the next two pages show the two newest builds' lines,
  newest first. A page that would run over the length limit keeps what fits and points to the directory.
- **Words in code** (the title card, the HUD, prompts, notices, "Where is…?", the dialog's hints and screen-reader
  text, statuses, the page titles and skip link, the directory template) are in `src/i18n/strings.ts`. `en` is the
  source, and `ar` is typed against its keys, so `tsc` fails on a missing one. `s(lang, key, vars)` fills the
  `{name}` placeholders. In the UI, `rich()` (`ui/dom.ts`) turns `[Key]` into `<kbd>` and `{slot}` into an element,
  such as a link; keys side by side, such as [W][A][S][D], stay one left-to-right group in keyboard order, in Arabic
  too.
- **Numbers and dates** made in code go through `num`, `count` ("1/3") and `date` in `lang.ts`: Western digits in
  both languages, and the Levantine month names in Arabic ("13 كانون الأول 2026").
- **Stamps.** `stamp(english)` (`validate.ts`) is the first 8 characters of a cyrb53 hash of the exact English
  string. Each Arabic string keeps the stamp of the English it was translated from. When the English changes, the
  stamps no longer match, and `npm run check` reports the Arabic as stale and prints the new stamp.
- **The glossary** (`content/glossary.ts`) gives every name and term one Arabic form, and each resident a
  grammatical gender. `npm run check` fails when an English string uses a term and its Arabic lacks that form or one
  of its other forms (`arAlso`). A name that is also an everyday word (`proper`: the Library, Shipped) counts only
  when capitalised.

### The switch

`setLanguage(next)` in `main.ts` is the one place the language changes. It stores the choice, applies the document
as above, then calls `ui.setLanguage` and `scene.setLanguage`. Last, it updates a `?lang=` in the address if there is
one (so a reload keeps the new language); browsers limit how often a page may do that, so a refusal there changes
nothing else. Three things call it directly, never through `scene.act`: the HUD button, the title card's button and
the L key.

- **Key routing.** `main.ts` has the only `Input.onPress` listener. It handles `'lang'` (L) first, so L works on the
  title card before the game has loaded, while a dialog types or waits at its choices, and with "Where is…?" open.
  Every other key goes to `VillageScene.act`, which passes it on to the dialog or "Where is…?" when one is open.
  Before the game is ready, a start key on the title card asks to start, and the card waits.
- **Each UI piece swaps its words in place and keeps its state:** the title card its loading or failure text and the
  focus; the HUD the sound state, and its directory link follows; "Where is…?" its selection, scrolled into view, and
  focus; the dialog the same subject, page and selected choice, shown whole, and the focus on a choice (it keeps who
  is talking as a kind and an id, and fetches their words again). Then the toast announces the switch in the new
  language; it shows above the title card too, and below the HUD when the HUD wraps onto two rows.
- **The scene** swaps the gate's texture: both banners are baked at start-up, and `placeKey(style, lang)` names the
  one to show. The prompt and notices use the new language from the next frame. The guide arrow keeps its
  destination as a kind and an id, and looks the name up when a notice shows.
- **The label** names the other language in its own script, "العربية" in English and "English" in Arabic, in its own
  element with `lang` and `dir`. It is the only Arabic script in English mode, apart from `og:title`: the link
  preview's title can't follow the switch.
- **Focus.** A mouse click on either switch leaves no focus behind (`noMouseFocus` in `overlay.ts`), so Enter goes on
  talking instead of pressing the switch again. While the title card is up, the HUD behind it is `inert`, so Tab
  goes from the skip link to the card's own controls.

### Right to left

- The direction is set from the language, never guessed: `lang` and `dir` go on `<html>`, `#ui`, the dialog's text
  and its screen-reader region, and the toast, and every directory paragraph has its own `dir`. There is no
  `dir=auto`, and the dialog text uses `unicode-bidi: isolate`, so an Arabic line that starts with a Latin name still
  runs right to left.
- Styling uses logical properties (`margin-inline-start`, `padding-inline`, `inset-inline-start`, `text-align: start`
  and `end`), `:lang(ar)` (normal letter spacing, no italics or capitals, a little more line height) and
  `[dir='rtl']`, all in `ui.css` and `directory.css`. Never `style` attributes or inline `<style>`: the build's CSP
  blocks inline styles.
- Direction glyphs are mirrored in Arabic: ▸ becomes ◂, ↗ becomes ↖, ← becomes →. In the dialog's row of choices, ←
  and → swap in Arabic, so ← always moves the highlight left on screen.
- The canvas, the walking keys and the guide arrow are never mirrored.
- Arabic types out a word at a time: a letter changes shape when the next one arrives, so letter by letter looks
  broken. With reduced motion every page shows whole, in both languages.

### Pixel lettering

The 5 x 7 font (`art/font.ts`) is Latin only, and Arabic is never drawn with `fillText`. The village's Arabic name is
a fixed pixel grid in `art/wordmark.ts` (`'#'` is ink), joined right to left. The gate's Arabic banner (`paintAr` in
`places.ts`) and the Arabic title card draw it. `npm run check` fails if any text passed to `drawText` has a
character with no glyph, and checks the wordmark's height and the gap between its two words.

### The directory pages

`PAGES` in `plugins/directory.ts` lists every HTML page with its language and kind: the game (`index.html`) and the
two directories. The kind decides the page's CSP (`CSP`, in the same file). The parts of a compact line are joined
with `dir.sep`: ` · ` in English, ` | ` in Arabic.
`renderDirectory(content, lang)` fills each directory from `assemble()` and `strings.ts`. Each directory links to the
game in its own language (`?lang=en`, `?lang=ar`) and to the other directory, and the game's links to the directory
follow the current language. Every link out of the village opens an English page, so in Arabic the code adds
"(بالإنجليزية)" and `hreflang="en"` to it; the labels in the content stay plain.

### Fonts

System fonts only, no web fonts (`font-src 'none'`). Arabic text uses "Segoe UI" and Tahoma (Windows), "Geeza Pro"
(Apple), "Noto Sans Arabic" and "Noto Naskh Arabic" (Linux and Android), then the system's default. So far only the
Linux fonts have been checked by eye.

## Rendering

- WebGL with `render.smoothPixelArt` (Phaser 4's mode for scaled pixel art: crisp texels, no shimmer while the
  camera glides). The canvas renders at device pixels (up to 2x) with the Scale Manager zoomed by `1 / dpr`.
- Camera zoom shows about 28 x 16 tiles, in half steps, never past the map's edge.
- Phaser's own keyboard, pointer and audio are off: input is `game/input.ts`, sound is `audio/sound.ts`.

## Budgets

- JS: at most 500 kB gzipped in total (`npm run size`, run in CI). Phaser is in its own chunk (`phaser-*.js`), so a
  content change does not invalidate the cached engine.
- First paint is the title card, from the small `main-*.js` (about 36 kB gzipped, the words and content of both
  languages included; the content JSON goes in without its indentation). The game (`boot-*.js`) and Phaser load
  behind it through a dynamic import that `main.ts` starts as soon as it runs; a start press made earlier waits
  ("Loading the village…"). `window.dalil.firstFrameMs()` reports the game's first frame.
- No page preloads the game (`npm run size` fails on a `modulepreload` hint). On a slow line the hints share the
  bandwidth with `main-*.js` and hold the title card back; `fetchpriority="low"` didn't change that. Measured on the
  production build (`vite preview`, HTTP/1.1) in headless Chrome with DevTools throttling at 150 ms round trip and
  200 kB/s, a fresh profile each load, the median of 9 loads (14 December 2026; the Build 2 row is from an earlier
  review, measured the same way):

  | Game page | Title card | Game's first frame |
  | --- | --- | --- |
  | Build 2, English only (`main-*.js` 19 kB gzipped) | about 0.67 s | about 3.2 s |
  | Build 3 with the two `modulepreload` hints | 0.95 s | 3.29 s |
  | the same, hints with `fetchpriority="low"` | 0.93 s | 3.24 s |
  | Build 3 with no hints (as built) | 0.57 s | 3.47 s |

  The game is ready about 0.2 s later, while the visitor reads the card. GitHub Pages serves HTTP/2, which wasn't
  measured; measure again before adding hints back.
- No third-party requests at runtime: no web fonts, analytics or CDNs. The CSP meta tag (added at build) enforces it.
- 60 fps on an ordinary laptop: one ground image, about 150 sprites, one light map, a few dozen glows.

## Checks after the build

`npm run size` also reads every built page: each has exactly one CSP meta tag, the policy that `CSP` in
`plugins/directory.ts` gives its kind, before every script, link and style; each has the right `lang` and `dir`; no
page has a `modulepreload` hint; the directory pages are rendered; English pages have no Arabic script except the
switch label and `og:title`; and the Arabic directory has no Latin outside the allow-list (`LATIN_ALLOWED` in
`scripts/i18n-rules.ts`) and the key names (`KEY_NAMES`), in its text and in the attributes a visitor sees or hears
(`title`, `aria-label`, `alt` and the meta description). Key names pass there because `npm run check` has already
matched each Arabic line's keys to its English.

## Known limits

- **Framing.** Any site can show these pages in a frame. `frame-ancestors` works only as an HTTP header, which GitHub
  Pages can't send; browsers ignore it in a meta tag and log an error, so don't add it to the CSP meta tag. Nothing on
  these pages is worth click-jacking. A host that can send `Content-Security-Policy: frame-ancestors 'none'` as a
  header would close this.
- **English until the script runs.** With Arabic stored, the tab title and `<html lang dir>` stay English until
  `main-*.js` runs, because the CSP allows no inline script (see "Choosing at start").

## Deploying

Push to `main`. `.github/workflows/deploy.yml` runs `npm ci`, `npm run check`, `npm run build`, `npm run size`, then
publishes `dist/` to GitHub Pages. Every action is pinned to a commit SHA. The site is
https://mohammaddalil0.github.io/dalil-village/ (Vite `base: '/dalil-village/'`).
