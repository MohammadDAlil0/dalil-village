# Contributing to Dalil Village

A small pixel village in the browser that is a living guide to Mohammad Saeed Dalil, in English or in Arabic, one at
a time. Phaser 4.3 + TypeScript + Vite 8, published to GitHub Pages by `.github/workflows/deploy.yml` on every push to
`main`. This repo is public.

Read first: [WORLD.md](WORLD.md) (the world: districts, legend, residents) and [ARCHITECTURE.md](ARCHITECTURE.md) (the
code, and how the two languages work).

## Conventions

- Content lives in data: `src/content/*.json` (English), `src/content/ar/*.json` (Arabic) and `src/content/map.txt`.
  Change what a resident says there, never in game code. `npm run check` validates it (types, ids, page limits, the
  map, reachability, links, art, and both languages). Every content file is on one list, `CONTENT_FILES` in
  `src/content/load.ts`, and the game bundles the same list (`src/content/index.ts`): `npm run check` fails on a file
  that is not on it, and on the two lists differing.
- Every word the code itself shows is in `src/i18n/strings.ts`, in both languages, and nowhere else in the code. Every
  number it shows goes through `num`, `count` or `date` in `src/i18n/lang.ts`.
- The map is an ASCII grid; every character needs a `legend.json` entry. Places fill exactly their style's footprint
  (`src/world/catalog.ts`). Doors need a walkable tile in front. Everyone must be reachable on foot from `@`.
- Art is made in code (`src/art/`): pixel grids for characters and props, painter functions for places and the
  ground, the shared palette in `palette.ts`. No image files, asset packs or web fonts. Check art by eye with the
  dev-only gallery: `/dalil-village/gallery.html?only=characters|props|places|terrain|font` (`places` also shows the
  gate's Arabic banner, and `font` the Arabic wordmark). Arabic is never drawn with the pixel font or `fillText`: the
  village's Arabic name is the pixel grid in `src/art/wordmark.ts`.
- Phaser 4, not 3: check APIs against `node_modules/phaser/types/phaser.d.ts` and the guides in
  `node_modules/phaser/skills/` (start with `v3-to-v4-migration`). No pipelines, preFX/postFX, BitmapMask or Geom.Point.
- TypeScript: relative imports end in `.ts`; erasable syntax only (no enums, namespaces or parameter properties), so
  `scripts/*.ts` run in plain Node. Text goes into the DOM with `textContent`, never `innerHTML`.
- Right to left: set `lang` and `dir` from the language, never `dir=auto`. Style it with logical properties,
  `:lang(ar)` and `[dir='rtl']` in `src/ui/ui.css` and `directory/directory.css`, never with `style` attributes or an
  inline `<style>` (the build's CSP blocks them). Never mirror the canvas, the walking keys or the guide arrow.
- One way of doing things: reuse the helpers that exist (`el()` and `rich()` for DOM, `s()` for words, `num()`,
  `count()` and `date()` for numbers, `stamp()` and `rect()` in `art/draw.ts` for art, `Walker` for movement) instead
  of adding a second way. New dependencies need a strong reason; Phaser is the only one at runtime.

## Content rules (everything here is public)

- Work facts only as Mohammad's portfolio (https://mohammaddalil0.github.io/) already states them, and never stronger.
  Prefer linking to the case study over restating it. Dialog never names the employer.
- Never: internal system, project or repository names; vendors the portfolio does not name; internal numbers or
  metrics; incidents; colleagues; links to company repositories; e-mail, phone, address, photos, time zones.
- Mohammad's agents only introduce themselves: what kind of helper each one is, in their own manner. Never their
  schedules, output or limits, the crew's history, or what they found.
- Refer to Mohammad by name, never by a pronoun, in either language. In Arabic this covers attached pronouns too (see
  "Arabic style").
- Links may go only to the portfolio (and its case-study pages and anchors), the GitHub profile
  https://github.com/MohammadDAlil0, or the ICPC profile. `npm run check` fails on anything else.
- Both languages say the same things: the Arabic never says more than the English, or says it more strongly.
- When in doubt, leave it out.

## Two languages

The whole village is in English or in Arabic, never both at once: English text has no Arabic script, and Arabic text
has no Latin except the names on the allow-list below, and a key name where the English names the same key. English
is the source: write or change the English first, then the Arabic. Every Arabic string keeps the stamp (`"h"`) of
the English it says, so `npm run check` can tell when the English has moved on. A missing or stale translation fails
the check, and so the deploy.

### Add or change content, step by step

1. Write the English in `src/content/<file>.json`.
2. Write the Arabic in the overlay of the same name, `src/content/ar/<file>.json`, under the same key: the `id` for
   districts, residents and places, the `slug` for work, the build number for the log (`site.json` has no key). Each
   translated field is `{ "t": "the Arabic", "h": "" }`. Pages, link labels and the log's `built` lines are lists, in
   the same number and order as the English. Only these fields are translated:

   | Overlay | Fields |
   | --- | --- |
   | `ar/site.json` | `name`, `tagline`, `about` |
   | `ar/districts.json` | `name`, `blurb` |
   | `ar/residents.json` | `name`, `role`, `pages`, and `links` (the labels) if the English has links; `nameGen` |
   | `ar/places.json` | `name`, and `pages` and `links` where the English has them |
   | `ar/work.json` | `title`, `period`, `summary`, `flavor` |
   | `ar/log.json` | `title`, `built` |

   Hrefs, ids, sprites, styles, districts, statuses, orders and dates never go in an overlay: they come from the
   English. A link has one href for both languages; only its label is translated. `nameGen` is Arabic only, for a
   name that changes after a preposition: Old Timer's is أبي زهر (تحدّث مع أبي زهر), and the "Talk to" prompt uses it.
   It has no English of its own, so its `"h"` is the stamp of the English `name`.
3. Run `npm run check`. For each new or changed string it says `stale translation (… set "h": "<stamp>")`: put that
   stamp in `"h"`. It also lists the missing translations, file by file.
4. Run `npm run check` again until it passes. Then `npm run dev`, walk to the change and press L to read it in both
   languages.

**Refreshing stamps.** Any change to an English string, even a comma, makes its Arabic stale, and `npm run check`
prints the new stamp. Read the Arabic against the new English and fix it if the meaning moved; only then set the new
stamp. A stamp means "this Arabic says what this English says", so never refresh one without reading the Arabic.
(It is `stamp(english)` in `src/content/validate.ts`: the first 8 characters of a hash of the exact English.)

**Words in code.** Add the key and the English to `en` in `src/i18n/strings.ts`, and the same key to `ar` as
`{ t: 'the Arabic', h: '' }`: `tsc` fails until it is there, and `npm run check` gives the stamp. Keep the
placeholders (`{name}`) and the key marks (`[Key]`) the same in both languages. The page titles, the descriptions and
the skip link are in the HTML files too: `page.title`, `page.description` and `page.skip` in `index.html`;
`dir.title` and `dir.description` in `directory/index.html` and `ar/directory/index.html`. `npm run check` compares
them.

**A new name or term.** Add it to `src/content/glossary.ts` first: the English, its one Arabic form, a gender (`m` or
`f`) for a resident, and a note if it helps. From then on `npm run check` fails when an English string uses the term
and its Arabic lacks that form. Other forms that also count go in `arAlso` (indefinite, plural, or after a
preposition: أبي زهر). A name that is also an everyday word (the Library, the Workshop, Shipped) gets `proper: true`,
so only the capitalised name counts: "a small Go library" needs no المكتبة.

**A new build.** Add the entry to `src/content/log.json` and its Arabic to `src/content/ar/log.json`, keyed by the
build number. The Blueprint Table and both directories read the log; there is nothing else to update.

### What the checks enforce

`npm run check` fails on:

1. a missing translation, in the content or in `strings.ts`;
2. Arabic script in English text (`\p{Script_Extensions=Arabic}`, which also covers ، ؛ ؟ and the Arabic-Indic
   digits), except the switch's label, which names Arabic in its own script;
3. Latin in Arabic text outside the allow-list, and a key name (W, Q, Esc…) unless the English names the same key.
   Only translated fields are tested, never hrefs, ids, slugs, sprites, styles or districts. Allowed terms match as
   whole words in their exact case, so "Go" doesn't let "Google" through;
4. a list (pages, link labels, the log's `built` lines) with another number of entries than the English, or in
   another order; an overlay id the English doesn't have, or a field that isn't translated;
5. a stale translation: an `"h"` that isn't the stamp of the current English;
6. Arabic-Indic digits (٠-٩ or ۰-۹) anywhere, and `?`, `,`, `;` or quotes, double or single (`"`, `“`, `”`, `„`,
   `'`, `‘`, `’`, `‚`), in Arabic;
7. a glossary miss: an English string uses a glossary term, and its Arabic lacks the term's Arabic form or one of its
   other forms (case ignored, except for a `proper` name; Arabic diacritics ignored);
8. a character with no glyph in a text drawn with the pixel font.

It also runs the privacy rules on the Arabic, after turning Arabic-Indic digits into 0-9 and removing tashkeel and
tatweel; checks each HTML page's `lang`, `dir`, title and description; and first self-tests its rules on known-bad
samples. After the build, `npm run size` checks the built pages (see [ARCHITECTURE.md](ARCHITECTURE.md)).

## Arabic style

- Clear, simple Modern Standard Arabic, warm rather than stiff. Each character keeps their own voice.
- The same facts as the English, never stronger, and nothing added.
- **Approved phrases, kept exactly as they are:** قرية دليل، دليل، أهلاً وسهلاً، أهلاً، سعيد، خير الكلام ما قلّ ودلّ,
  and بالعربي؟, which is colloquial on purpose (don't "correct" it to بالعربية؟).
- **Write fresh, don't translate,** the lines that explain an Arabic word to English readers ("Dalil means guide",
  "Saeed means happy", "Want it in Arabic?"). Translated, they say nothing. Wordplay on the names is welcome.
- **Names and terms** always take their one form from `src/content/glossary.ts`: محمد سعيد دليل، سعيد، مايك، كلود, and
  the Arabic names of the crew and Old Timer. The directory is فهرس القرية, never دليل القرية, which reads almost like
  قرية دليل. Keep apart what the English keeps apart: the crew of Claude agents is طاقم (ركن الطاقم) and Mohammad's
  team at work is فريق العمل; the pond by the Retired Bench is الغدير and the Mirror Pool is بركة المرآة.
- **Digits:** Western digits, 0-9, in both languages.
- **Dates:** day, month, year, with the Levantine month names: كانون الثاني، شباط، آذار، نيسان، أيار، حزيران، تموز،
  آب، أيلول، تشرين الأول، تشرين الثاني، كانون الأول. For example: 13 كانون الأول 2026. Dates made in code go through
  `date()`; write dates in content the same way.
- **Punctuation:** the Arabic comma ، semicolon ؛ and question mark ؟. The full stop, the colon and the exclamation
  mark are the same as in English.
- **Separators:** ` | ` between the parts of a compact line, such as a building's number, status and dates, and the
  Arabic comma in running text. Never the middle dot ` · ` in Arabic: in Arabic fonts it looks like the Arabic-Indic
  zero ٠. English keeps ` · `.
- **Quotes:** « », never `"`, `“ ”` or single quotes (`'`, `‘ ’`).
- **Shadda** on every letter doubled inside a word (كلّ، مرّة، خطّ، متّجه، محلّي، إلّا، ثمّ), never on the nisba
  ending ـي or ـية (حجري، إضافي، الشخصية); the month names stay as written above. Other vowel marks only where a word
  would be misread without them, such as وجدتَ on a sign that speaks to the visitor.
- **Latin in Arabic**, as Arabic tech writing keeps it, and only these: Elasticsearch, Solr, Python, Go, Vertex AI,
  GPU, LLM, A/B, ICPC, ACPC, WeCP, GitHub, Node.js, TypeScript, REST, API and Stone Steed. The list is
  `LATIN_ALLOWED` in `scripts/i18n-rules.ts`; add a product or technology name to it only if the English already uses
  it. The key names (W A S D E Q M N L, Shift, Esc, Enter and Space, `KEY_NAMES`) appear only as keys, where the
  English names the same key: اضغط Q for "Press Q". Everything else is written in Arabic: Claude is كلود, and each of
  the crew has an Arabic name. A Latin name stands bare, with no article and no tatweel: صيغة استجابة API, never
  الـ API.
- **Links:** every link opens an English page. Keep the labels in the content plain: in Arabic, the code adds
  (بالإنجليزية) and the arrow.
- **Length limits:** Arabic gets 25% more room rather than fewer facts (`limitsFor` in `src/content/validate.ts`): a
  page 375 characters (300 in English), a name 60 (48), a role 75 (60), a link label 40 (32), a summary 400 (320), a
  log line 200 (160), and so on for every limit. Both languages have at most 3 pages. The "(بالإنجليزية)" after a
  link label is added by the code and doesn't count.
- **Mohammad in Arabic:** no pronouns, separate or attached. Prefer forms that need no agreement:
  residents speaking in the first person, verbal nouns, the name repeated. Flag any sentence that needs agreement when
  it goes for review.
- Before new Arabic ships, have it read for fluency, and read back against the English, claim by claim.

## Budgets

- At most 500 kB of gzipped JS in total (`npm run size`, enforced in CI); Phaser stays in its own chunk. Both
  languages are bundled; neither is loaded later.
- 60 fps on an ordinary laptop; first playable frame in about 2 s on broadband.
- Nothing loaded from third parties at runtime (the build adds a CSP meta tag).
- Keyboard first; Esc always closes; respect `prefers-reduced-motion`.

## Deploying

- `npm run check && npm run build && npm run size` must pass locally; CI runs the same before publishing.
- Commit with this repository's own local git identity (personal), never a global or work identity, and push to
  `main`. No force-pushes. Pull requests are not used here.
- After a push, the Actions run publishes to https://mohammaddalil0.github.io/dalil-village/ in about a minute.
- Add an entry to `src/content/log.json`, and its Arabic to `src/content/ar/log.json`, for each build, so Claude's
  construction log stays current in both languages. Say what was built in kind, with the date and no day of the
  week; never list what was removed.
