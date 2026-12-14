# Dalil Village: the world

Dalil Village (قرية دليل) is a small pixel village in the browser and a living guide to Mohammad Saeed Dalil. "Dalil"
(دليل) means guide. Every resident stands for a part of Mohammad: Saeed is the personality, Mike knows last month's
news, the crew are Mohammad's Claude agents, Old Timer is a retired helper, and Claude builds the village. The seven
buildings on Work Street are the case studies on [Mohammad's portfolio](https://mohammaddalil0.github.io/). The
village keeps growing, a little at a time. It speaks English or Arabic, one at a time and never mixed: L, or the
switch on the title card or in the top bar, changes every word, the gate's sign included. This file says where
everything is, who lives here, and how to add more without breaking the walk.

All words and the map live in `src/content/`: English in the JSON files, Arabic in `src/content/ar/` (see
[ARCHITECTURE.md](ARCHITECTURE.md) for the code, and [CONTRIBUTING.md](CONTRIBUTING.md#two-languages) for writing in
both languages). Change what someone says there, never in game code, and run `npm run check` after every change.

## The walk, district by district

The village is one serpentine walk: in through the Gate, west along Memory Lane through the years, across Town
Square, up the river path, east along Work Street past the seven case studies, up the hill to Crew Corner, and west
again to the Workshop, where the village is still being built. Times are walking times from the Gate at 4 tiles a
second (`npm run check` prints the far end).

| # | District (`id`) | What is there | From the Gate |
| --- | --- | --- | --- |
| 1 | The Gate (`the-gate`) | The village sign; a signpost to the portfolio for visitors in a hurry. | 0 s |
| 2 | Memory Lane (`memory-lane`) | Signposts from university to now, the ICPC monument, a bridge, the Retired Bench by the pond, with Old Timer. | 1-6 s |
| 3 | Town Square (`town-square`) | Saeed by the Mirror Pool, Mike on the bench, the noticeboard, Mohammad's house, the old well. | 9-12 s |
| 4 | Work Street (`work-street`) | Seven case studies in portfolio order, the Portfolio Keeper, lot 8 for the next one. | 14-26 s |
| 5 | Crew Corner (`crew-corner`) | Up the hill: the watchtower, the reading room, the locksmith, the archive, the quiet corner. | 25-32 s |
| 6 | The Workshop (`the-workshop`) | Claude at the blueprint table, the Scribe, the Courier, the Workshop, the empty lot. | 33-38 s |

The empty lot is the far end: 157 tiles, about 39 s. Keep the far end between 30 and 40 seconds (120-160 tiles).
District ids are also the section anchors on the directory page, so they must never equal a resident or place id.

## The map

`src/content/map.txt` is 56 columns x 40 rows (the limits are 40-60 x 30-45). One character per tile, no spaces.
Rows and columns below count from 1, as `npm run check` does; they are as of Build 3, so find things by their
character in `map.txt` rather than trusting a number.

```
row  2-3   forest edge (scenery)                          | glade, quiet corner Z
row  5-8   empty lot L, Workshop W, yard, archive V, locksmith K, reading room R | watchtower S
row  9-10  Crew street ======================================== top of the hill
row 14-17  Work Street 1 2 3 4 5 6 7 X  hill path  lot 8 (Y)
row 18-19  Work Street ======================================================
row 22-25  river path | Mohammad's house M, noticeboard N | the pond | meadow
row 26-34  Town Square, Mirror Pool F | Memory Lane D E C bridge B I A ======= gate road
row 35-40  south meadows                                      spawn @, signpost P, the Gate G
```

- The river runs down the west edge; hedges close the other three sides.
- Roads are 2 tiles wide (the gate road is 3): Memory Lane rows 33-34, the river path columns 3-4, Work Street rows
  18-19, the hill path columns 47-48, the Crew street rows 9-10.
- The spawn `@` is on the gate road, 3 rows inside the Gate, so the Gate's prompt is up the moment the visitor
  arrives. Further than 3 rows and the prompt is lost; any closer and the Gate's banner hides the visitor.

## Legend: every character

Terrain (walkable unless noted):

| Char | Meaning | Char | Meaning |
| --- | --- | --- | --- |
| `.` | grass | `~` | water: the river, the pond, the brook (blocks) |
| `,` | wild flowers | `+` | bridge: the Memory Lane bridge and the pier |
| `=` | road | `#` | hedge (blocks) |
| `:` | plaza paving, Town Square | `-` | fence round the empty lot (blocks) |
| `_` | sand: the empty lot and the pond beach | | |

Props (every prop blocks the way): `T` tree (the one capital that is not a place), `^` pine, `!` teal street lamp,
`$` warm lantern, `*` flowerbed, `&` bush, `%` rock, `'` stump (the empty lot's corner stakes), `;` bench, `?` well,
`[` mailbox, `]` crate, `(` barrel.

Places (each fills exactly its style's footprint, see `src/world/catalog.ts`):

| Char | Place (`id`), style | Char | Place (`id`), style |
| --- | --- | --- | --- |
| `G` | The Gate (`gate`), gate 5 x 1 | `1` | No. 1, the Library (`solr-to-elasticsearch`) |
| `P` | Signpost to the portfolio (`portfolio-signpost`) | `2` | No. 2, the Studio (`multimodal-embeddings`) |
| `A` | Signpost: university days (`lane-university`) | `3` | No. 3, the Bridge House (`python-to-go`) |
| `I` | The ICPC Monument (`icpc-monument`), monument 2 x 2 | `4` | No. 4, the Power Plant (`vertex-ai-pipelines`) |
| `B` | Signpost: freelance years (`lane-freelance`) | `5` | No. 5, the Water Tower (`search-index-freshness`) |
| `C` | Signpost: October 2025 (`lane-2025`) | `6` | No. 6, the Mirror Shop (`similar-products`) |
| `E` | The Retired Bench (`retired-bench`), 4 x 1 | `7` | No. 7, the Market Stall (`frequently-bought-together`) |
| `D` | Signpost: now (`lane-now`) | `Y` | Lot 8 (`lot-8`), signpost on the lot's door tile |
| `F` | The Mirror Pool (`mirror-pool`), fountain 3 x 3 | `X` | Signpost: Crew Corner (`crew-corner-sign`) |
| `M` | Mohammad's House (`mohammads-house`), house 5 x 4 | `S` | The Watchtower (`watchtower`), 3 x 3, scenery |
| `N` | The Noticeboard (`noticeboard`), 2 x 1 | `R` | The Reading Room (`reading-room`), 5 x 4 |
| `J` | Signpost: Work Street (`work-street-sign`) | `K` | The Locksmith (`locksmith`), 4 x 4 |
| `W` | The Workshop (`workshop`), 6 x 4 | `V` | The Archive (`archive`), 5 x 4 |
| `Q` | The Blueprint Table (`blueprint-table`), 2 x 1 | `Z` | The Quiet Corner (`quiet-corner`), signpost |
| `L` | The Empty Lot (`next-lot`), signpost | | |

Work Street buildings are 5 x 4 with the door in the middle of the bottom row; their digits follow the portfolio's
order. Signposts are 1 x 1.

Residents (lowercase, one tile each): `s` Saeed, `m` Mike, `k` Portfolio Keeper, `w` Sentry Watch, `i` Idea Brief,
`e` Exposure Check, `t` Memory Tidy, `q` Scribe (q for quill), `h` Courier (h for handoff), `c` Claude, `r` Old Timer
(r for retired). `@` is the spawn.

Free for later builds: capitals `H` and `U` (avoid `O`, it reads as zero); digits `8` (the building on lot 8), `9`
and `0`; lowercase `a b d f g j l n o p u v x y z`; punctuation `/ | { } )`. Never use a space, `"`, `\`, `<`,
`>`, a backtick or any non-ASCII character in the map. When capitals run short, propose a contract change (for
example signposts placed by coordinates) rather than a second character scheme.

## Layout rules to keep

- **Rooms and roads.** Each district is a room joined to the next by a 2-3 tile road. Hedges stop shortcuts: the
  thicket at the west end between Work Street and the Crew street keeps the walk a serpentine.
- **Door lane, verge lane.** Whatever stands on a road's north side (doors, the residents beside them, Memory
  Lane's signposts) is in reach from the road's upper row; whatever stands on the south verge (the Work Street sign,
  the Keeper) from its lower row.
- **Light means something.** Teal lamps `!` follow the roads, one every 6-8 tiles. Warm lanterns `$` stand next to
  someone you can talk to (or a sign worth reading). Work Street signs carry a status light: green shipped, amber
  in an A/B test, teal scheduled in production.
- **A sign at every turn.** The Gate, the end of Memory Lane, the foot of Work Street, the foot of the hill path,
  the noticeboard's village map.
- **Gaps and roofs.** Leave a 1-tile gap between buildings. Roofs and the watchtower draw over the tiles north of
  them: fill those tiles with bushes so nobody can walk in behind and vanish.
- **Trees** never stand where their canopy (about 1.5 tiles up) would cover a road, a lamp or anyone you talk to.
- **Residents** never stand on a road, always have a walkable tile beside them, and face the way visitors come.

## Residents

| Resident (`id`) | In Arabic | Where | Stands for | Talks about | Link |
| --- | --- | --- | --- | --- | --- |
| Saeed (`saeed`) | سعيد | Town Square, by the Mirror Pool | Mohammad's personality (Saeed is the middle name, "happy") | three short points on how Mohammad works, then a fourth; a proverb | About Mohammad |
| Mike (`mike`) | مايك | Town Square, beside the bench | what Mohammad did last month | The Monthly Dalil: work news, a little game, this village | the newest case study |
| Portfolio Keeper (`portfolio-keeper`) | أمين | Work Street, south verge by No. 7 | the agent that keeps the portfolio true and current | tending the portfolio gently, measuring twice, Mohammad decides, lot 8 | all case studies |
| Sentry Watch (`sentry-watch`) | يقظان | Crew Corner, by the watchtower | the agent that watches the live app for errors | saying each thing once, never crying wolf | none |
| Idea Brief (`idea-brief`) | نُبذة | Crew Corner, by the reading room | the agent that brings ideas from outside | short summaries, Arabic on request | none |
| Exposure Check (`exposure-check`) | كتوم | Crew Corner, by the locksmith | the agent that checks for leaked secrets | never opens or fixes, Mohammad decides | none |
| Memory Tidy (`memory-tidy`) | ذكرى | Crew Corner, by the archive | the agent that tidies Claude's out-of-date notes | changes only what is approved, files old notes gently | none |
| Scribe (`scribe`) | الكاتب | The Workshop yard | the helper that drafts commit messages | drafts, never commits or pushes | none |
| Courier (`courier`) | الساعي | The Workshop yard | the helper that writes handoff notes | packing long talks into short notes, nothing sensitive | none |
| Claude (`claude`) | كلود | The Workshop, at the blueprint table | the builder | Mohammad as partner, Claude as CTO, briefs for builder sessions, the lamps | GitHub |
| Old Timer (`old-timer`) | أبو زهر | Memory Lane, beside the Retired Bench | a retired helper | who he is, that he is retired, his tawla board | none |

The crew introduce themselves: who they are and what kind of helper each one is, in their own manner, with their
privacy lines and "Mohammad decides" (see Content rules). Old Timer just introduces himself; he/him is fine for him.

In Arabic every resident has one name, from `src/content/glossary.ts`, which also gives each a grammatical gender.
The crew's Arabic names are ordinary words that fit the job: يقظان (wakeful), نُبذة (a brief), كتوم (tight-lipped),
ذكرى (a memory) and أمين (trustworthy, and a keeper). Old Timer is أبو زهر: zahr are the tawla dice.

## Places

- **The Gate** shows the village sign, what "Dalil" means and the way in; Q is mentioned for lost visitors. Its
  banner reads DALIL VILLAGE in English and قرية دليل in Arabic, drawn as a pixel grid (`src/art/wordmark.ts`). The
  **signpost to the portfolio** beside it is the fast exit.
- **Memory Lane**, walked from the Gate: university (B.S. Informatics Engineering, Aleppo University), the **ICPC
  Monument** (worded exactly as the portfolio states it, linking the ICPC profile), the freelance years, a bridge
  ("things change on the other side"), October 2025, the **Retired Bench** (a short line from its brass plate, with
  Old Timer and his tawla board beside it), and **Now**, which links the portfolio timeline.
- **Town Square**: the **Mirror Pool** (everyone here reflects a part of Mohammad), **Mohammad's House** (nobody
  home, a note pointing to Mike and Work Street, a link to get in touch), the **Noticeboard** (village map, a
  found-and-wanted notice).
- **Work Street**: the **Work Street sign**, the seven case-study buildings, and **Lot 8**.
- **Crew Corner**: the **Crew Corner sign** at the foot of the hill, the **Reading Room**, the **Locksmith**, the
  **Archive** (one page each), the **Watchtower** (scenery: no pages, so no prompt) and the hidden **Quiet Corner**
  in the north-east glade, which links Mohammad's GitHub.
- **The Workshop**: the **Workshop** door, the **Blueprint Table** (the construction log: the table reads
  `log.json`, in each language) and **The Empty Lot**, reserved for what comes next.

## How dialog and links work

- A resident or place talks if it has `pages` (or, for Work Street, a `work` slug). The prompt reads "Talk to
  *name*" for residents and the place's name for places; Work Street prompts show the case study's title with its
  status colour.
- Up to 3 pages, up to 300 characters each (375 in Arabic). `\n` starts a new line. Residents speak in the first
  person, short lines, and refer to Mohammad by name.
- `links` appear as choices after the last page. Only these are allowed: the portfolio home and its `#about`,
  `#work`, `#timeline`, `#skills`, `#contact` anchors, the seven case-study pages, the GitHub profile and the ICPC
  profile. `npm run check` rejects anything else. Every one opens an English page, so in Arabic the dialog and the
  directory add (بالإنجليزية) after the label.
- Work Street buildings have no `pages` or `links` in `places.json`: their dialog is built from `work.json` (title,
  status and period, the summary, the flavor line) and always ends with "Open case study".
- "Where is...?" (Q) lists every resident and every place that talks, by district; picking one shows an arrow. The
  two directory pages, `directory/` in English and `ar/directory/` in Arabic, render the same files as plain text,
  so end every line with punctuation (Arabic punctuation in Arabic): lines are joined there.
- Each language is whole: English text never holds Arabic script, and Arabic keeps Latin only for a short list of
  product names and key names. Lines that explain an Arabic word to English readers (the Gate's "Dalil means guide",
  Saeed's name, Idea Brief's offer) are written fresh in Arabic, not translated; Saeed's proverb is in his Arabic:
  خير الكلام ما قلّ ودلّ. The direction comes from the language, never from a line's first letter, so an Arabic line
  may start with a Latin name. See [CONTRIBUTING.md](CONTRIBUTING.md#arabic-style).

## How to add things

Everything below is written twice: the English first, then its Arabic in the overlay of the same name in
`src/content/ar/`, with stamps ([CONTRIBUTING.md](CONTRIBUTING.md#add-or-change-content-step-by-step) has the steps).
A new name goes into `src/content/glossary.ts` first.

**A resident.** Add an entry to `residents.json` (`id` equal to the `sprite` key, `name`, `role`, `district`,
`pages`, optional `links` and `facing`) and its Arabic to `ar/residents.json` (`name`, `role`, `pages` and the link
labels), draw the character in `src/art/characters.ts` if it is new, pick a free lowercase letter, add it to
`legend.json` with `"on"` set to the ground it stands on, and put it on the map beside a road (the Workshop yard, the
square and the glade at the top of the hill still have room), with a lantern `$` next to it. Run `npm run check`,
then walk there.

**A place or building.** Pick a style and its footprint from `src/world/catalog.ts` and a free capital. Fill exactly
that rectangle; the tile in front of a door must be walkable. Keep a 1-tile gap to other buildings and bushes on the
tiles its roof hides. Add the place to `places.json` (`id`, `name`, `style`, `district`, `pages`, optional `links`)
and its Arabic to `ar/places.json` (`name`, and `pages` and link labels if it has them), and the character to
`legend.json`. A place with no pages is scenery, but its name is still translated. Lettering drawn on a place's art
needs an Arabic version too (`paintAr`, as the gate has), never Arabic in the pixel font.

**A new case study (No. 8).** Lot 8 waits past the hill path, on Work Street's north side, the same 5 x 4 as the
other buildings. Add the case study to `work.json` (exact title, status and period from the portfolio, a
third-person summary from its public summary, a flavor line, `order` 8) and its Arabic to `ar/work.json` (`title`,
`period`, `summary`, `flavor`); add the building to `places.json` (`id` and `work` = the slug) and its name to
`ar/places.json`; replace the lot's flowerbeds, flowers, stakes and `Y` with `8`; add `8` to `legend.json`; remove
`lot-8` and `Y`, in `places.json` and `ar/places.json`. Keep the rows above the lot free of residents (the new roof
covers them). Then update the Work Street sign, the Keeper's last page and the next edition of Mike's paper, in both
languages. For case studies 9 and up: run a road south from Work Street's east end through the hedge, along a second
row in the meadow east of the pond (buildings on its north side), and hedge that meadow off from Memory Lane first so
it never becomes a shortcut from the Gate.

**A new build.** Add an entry to `log.json` (the next `build` number, the date, a title, and what was built, said in
kind) and its Arabic to `ar/log.json`, keyed by the build number. The Blueprint Table writes its pages from the log in
each language: page 1 lists every build, then the two newest builds get a page each. The directories list them all.

## Things that go stale

- Mike's three pages, in both languages: a new issue of The Monthly Dalil every month (the month just gone; dates
  without a time zone).
- Not the Blueprint Table: it reads `log.json`, shows the two newest builds in full, and leaves the older ones'
  lines to the directories.
- The Portfolio Keeper's last page and the Work Street sign: the newest case study, lot 8.
- The crew's lines, Old Timer and the Retired Bench: when the crew changes. They stay introductions.
- The Empty Lot's sign: once something is built there, give the next lot the sign.
- Every Arabic string, whenever its English changes: `npm run check` lists it as stale until it is read again,
  fixed and re-stamped.

## Room to grow

- **The empty lot** (5 x 4 of sand at the Crew street's west end) for the next building, and **lot 8** on Work
  Street for the next case study.
- **The north-east glade** around the watchtower, **the meadow east of the pond** (Work Street's second row) and
  **the south meadows** below Memory Lane are kept free of anything that talks.
- The map can grow to 60 x 45. Add columns or rows only through stretches that hold ground and props (never a place,
  a resident or `@`), never between the spawn and the Gate, and check the far end again.

## Content rules (everything here is public)

- Work facts only as the portfolio already states them, never stronger; prefer a link to the case study.
- Dialog never names the employer, internal systems, projects or repositories, vendors the portfolio does not name,
  internal numbers, incidents or colleagues, and never links to company repositories.
- No photos, phone, address, e-mail or time zones.
- Mohammad's agents only introduce themselves: what kind of helper each one is, in their own manner. Never their
  schedules, output or limits, the crew's history, or what they found.
- Refer to Mohammad by name, never by a pronoun (in Arabic, attached pronouns included; see
  [CONTRIBUTING.md](CONTRIBUTING.md#arabic-style)).
- Both languages say the same things: the Arabic never says more than the English, or says it more strongly.
- All art and sound are made in code; nothing is downloaded or loaded from other sites.
- When in doubt, leave it out.
