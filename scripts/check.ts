// `npm run check`: validates everything in src/content/ in both languages, the UI strings
// (src/i18n/strings.ts), the HTML entries and the pixel art. Runs in plain Node (type
// stripping), no build step. CI runs it before every deploy. It first self-tests its rules on
// known-bad samples, and it prints its counts per language.
// `node scripts/check.ts --content-only` skips the art (and the character-key check).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Content } from '../src/content/types.ts';
import { assemble, CONTENT_FILES, TABLE_ID, translations, type ContentFile } from '../src/content/load.ts';
import { hashWord, PRIVATE_HASHES, privacyProblems, stamp, validateContent } from '../src/content/validate.ts';
import { checkSprite } from '../src/art/draw.ts';
import { FONT } from '../src/art/font.ts';
import { WORDMARK } from '../src/art/wordmark.ts';
import { PROPS, STYLES, TILE } from '../src/world/catalog.ts';
import { layoutWorld } from '../src/world/layout.ts';
import { SPEED } from '../src/game/movement.ts';
import { date, dirOf, readInitialLang, STORAGE_KEY } from '../src/i18n/lang.ts';
import { ar as AR, en as EN, s, SWITCH_LABEL_KEY, type StringKey, type Tr } from '../src/i18n/strings.ts';
import { PAGES, type PagePath } from '../plugins/directory.ts';
import { arabicIn, glossaryMisses, keysIn, latinIn, missingKeys, translationProblems, wrongMarks } from './i18n-rules.ts';

const contentOnly = process.argv.includes('--content-only');
const root = fileURLToPath(new URL('../', import.meta.url));
const read = (file: ContentFile): string => readFileSync(join(root, 'src/content', file), 'utf8');
const errors: string[] = [];

// ---------------------------------------------------------------- the glyph check (rule 8)

/** Characters drawText has no glyph for: it would draw them as blanks. A space is a blank on purpose. */
function glyphProblems(where: string, text: string): string[] {
  const missing = [...new Set([...text.toUpperCase()].filter((ch) => ch !== ' ' && !(ch in FONT.glyphs)))];
  return missing.length ? [`${where}: drawText has no glyph for ${missing.map((c) => JSON.stringify(c)).join(' ')} in "${text}"`] : [];
}

/** The source text of the call argument that starts at `at`, up to its closing comma or parenthesis. */
function argument(src: string, at: number): string {
  let depth = 0;
  let quote = '';
  for (let i = at; i < src.length; i++) {
    const c = src[i]!;
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = '';
    } else if (c === "'" || c === '"' || c === '`') quote = c;
    else if (c === '(' || c === '[' || c === '{') depth++;
    else if ((c === ')' || c === ']' || c === '}') && depth-- === 0) return src.slice(at, i).trim();
    else if (c === ',' && depth === 0) return src.slice(at, i).trim();
  }
  return src.slice(at).trim();
}

/**
 * What an expression draws: a string literal, the nearest const before it holding one (`before`
 * is the source up to the call), its .toUpperCase(), or CONTENT.site.name (the English content's
 * name: Arabic is never drawn with the pixel font, so contentFor('ar').site.name is not known).
 */
function resolve(expr: string, before: string, siteName: string, depth = 0): string | undefined {
  if (depth > 5) return undefined;
  const lit = /^(['"`])((?:\\.|(?!\1)[^\\])*)\1$/.exec(expr);
  if (lit && !lit[2]!.includes('${')) return lit[2]!.replace(/\\(.)/g, '$1');
  const upper = /^(.+)\.toUpperCase\(\)$/.exec(expr);
  if (upper) return resolve(upper[1]!, before, siteName, depth + 1)?.toUpperCase();
  if (expr === 'CONTENT.site.name') return siteName;
  if (/^\w+$/.test(expr)) {
    const defs = [...before.matchAll(new RegExp(`\\b(?:const|let)\\s+${expr}\\s*(?::[^=]+)?=\\s*([^;\\n]+)`, 'g'))];
    const def = defs.at(-1);
    if (def) return resolve(def[1]!.trim(), before.slice(0, def.index), siteName, depth + 1);
  }
  return undefined;
}

/** Rule 8 for one source file: every text passed to drawText must have a glyph for each character. */
function drawTextProblems(file: string, src: string, siteName: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/\bdrawText\(\s*[\w.]+\s*,\s*/g)) {
    const where = `${file}:${src.slice(0, m.index).split('\n').length}`;
    const expr = argument(src, m.index + m[0].length);
    const text = resolve(expr, src.slice(0, m.index), siteName);
    if (text === undefined) out.push(`${where}: can't tell what drawText draws ("${expr}"): pass a literal, a const holding one, or CONTENT.site.name`);
    else out.push(...glyphProblems(where, text));
  }
  return out;
}

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? sources(p) : p.endsWith('.ts') ? [p] : [];
  });
}

/**
 * The one-list rules: every file in CONTENT_FILES is read (`used`), every content file on disk is
 * on the list, and the game's import.meta.glob list (src/content/index.ts) is the same list, in order.
 */
function fileListProblems(listed: readonly string[], used: ReadonlySet<string>, onDisk: readonly string[], glob: readonly string[]): string[] {
  const out: string[] = [];
  for (const file of listed) if (!used.has(file)) out.push(`src/content/load.ts: ${file} is in CONTENT_FILES but never read`);
  for (const file of onDisk) {
    if (!listed.includes(file)) out.push(`src/content/${file}: not in CONTENT_FILES (src/content/load.ts), so it is never checked or shipped`);
  }
  if (glob.join() !== listed.join()) {
    out.push('src/content/index.ts: its import.meta.glob list must be CONTENT_FILES (src/content/load.ts), in the same order');
  }
  return out;
}

/** Rule 2 for the content: English content has no Arabic script. */
function englishContentProblems(c: Content): string[] {
  return texts(c).flatMap(([where, text]) => arabicIn(text).map((w) => `en: ${where}: Arabic script "${w}" in English`));
}

/** The UI strings (src/i18n/strings.ts), both tables: rules 1-7, and the privacy rules in both languages. */
function uiStringProblems(enTable: Readonly<Record<string, string>>, arTable: Readonly<Record<string, Tr | undefined>>): string[] {
  const out = missingKeys(enTable, arTable);
  for (const [key, english] of Object.entries(enTable)) {
    const switchLabel = key === SWITCH_LABEL_KEY;
    if (!switchLabel) for (const w of arabicIn(english)) out.push(`strings: ${key}: Arabic script "${w}" in English`);
    out.push(...translationProblems(`strings: ${key}`, english, arTable[key], switchLabel));
    for (const [lang, text] of [['en', english], ['ar', arTable[key]?.t ?? '']] as const) {
      for (const p of privacyProblems(text)) out.push(`strings: ${key} (${lang}): ${p}`);
    }
  }
  return out;
}

// ---------------------------------------------------------------- self-test
// Known-bad samples each rule must catch, and good ones it must let through.

const T = (english: string, arabic: string) => ({ t: arabic, h: stamp(english) });

/** A tiny English village (one resident with two pages and two links) and an Arabic overlay for it. */
function fakeFiles(overlay: unknown): (file: ContentFile) => string {
  const files: Partial<Record<ContentFile, unknown>> = {
    'site.json': { name: 'Dalil Village', tagline: 'A guide', about: 'Dalil means guide.' },
    'districts.json': [{ id: 'the-gate', name: 'The Gate', blurb: 'Where it starts.' }],
    'residents.json': [
      {
        id: 'saeed',
        name: 'Saeed',
        role: 'The personality',
        sprite: 'saeed',
        district: 'the-gate',
        pages: ['Hello!', 'Saeed means happy.'],
        links: [
          { label: 'About', href: 'https://mohammaddalil0.github.io/#about' },
          { label: 'Work', href: 'https://mohammaddalil0.github.io/#work' },
        ],
      },
    ],
    'places.json': [],
    'work.json': [],
    'log.json': [],
    'ar/residents.json': overlay,
  };
  return (file) => (file === 'map.txt' ? '' : JSON.stringify(files[file] ?? {}));
}
const goodSaeed = {
  name: T('Saeed', 'سعيد'),
  role: T('The personality', 'الشخصية'),
  pages: [T('Hello!', 'أهلاً!'), T('Saeed means happy.', 'اسمي سعيد، ولي من اسمي نصيب.')],
  links: [T('About', 'نبذة'), T('Work', 'الأعمال')],
};
/** The problems the checker finds with a residents overlay (the fake site and district stay untranslated). */
function overlayProblems(overlay: unknown): string[] {
  const t = translations(fakeFiles(overlay));
  const fields = t.fields.filter((f) => f.file === 'ar/residents.json');
  return [...t.problems, ...fields.flatMap((f) => translationProblems(f.path, f.en, f.ar))];
}
function memoryStorage(value: string | null): Storage {
  const map = new Map<string, string>(value === null ? [] : [[STORAGE_KEY, value]]);
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => [...map.keys()][i] ?? null,
    removeItem: (k: string) => void map.delete(k),
    setItem: (k: string, v: string) => void map.set(k, v),
  };
}
const brokenStorage = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
} as unknown as Storage;
const ok = (pass: boolean): string[] => (pass ? [] : ['wrong result']);

/**
 * Each sample, and what its rule must say: a piece of the message it must give (so a sample that
 * another rule also catches still fails if its own rule breaks), or null if it must let it through.
 */
const SAMPLES: [name: string, run: () => string[], says: string | null][] = [
  ['Arabic in English', () => arabicIn('Saeed (سعيد) means happy.'), '(سعيد)'],
  ['an Arabic question mark in English', () => arabicIn('Want it in Arabic؟'), 'Arabic؟'],
  ['English with no Arabic', () => arabicIn('Saeed means happy.'), null],
  ['Arabic in English content', () => {
    const { en } = assemble(read);
    return englishContentProblems({ ...en, site: { ...en.site, about: 'Dalil (دليل) means guide.' } });
  }, 'en: site.about: Arabic script "(دليل)" in English'],
  ['Arabic in an English UI string', () => uiStringProblems({ x: 'Saeed (سعيد)' }, { x: T('Saeed (سعيد)', 'سعيد') }), 'strings: x: Arabic script "(سعيد)" in English'],
  ['a phone number in a UI string', () => uiStringProblems({ x: 'Call 012 345 6789.' }, { x: T('Call 012 345 6789.', 'اتصل على 012 345 6789.') }), 'strings: x (en): contains a phone number'],
  ['Latin in Arabic', () => latinIn('أهلاً بكم في Dalil Village'), 'Dalil'],
  ['"Go" letting "Google" through', () => latinIn('من Go إلى Google'), 'Google'],
  ['allowed Latin in Arabic', () => latinIn('من Python إلى Go بـTypeScript، واختبار A/B، واضغط [Enter] أو Q', ['Enter', 'Q']), null],
  ['a title the Arabic translates (CTO)', () => latinIn('أنا CTO القرية'), 'CTO'],
  ['a key letter where the English names no key', () => translationProblems('x', 'Walk on.', T('Walk on.', 'تابع المشي S')), 'x: Latin "S" in Arabic'],
  ['key names the English names', () => translationProblems('x', 'Press Q, then [Esc].', T('Press Q, then [Esc].', 'اضغط Q، ثم [Esc].')), null],
  ['the English article A, which names no key', () => translationProblems('x', 'A bench by the pond.', T('A bench by the pond.', 'مقعد A عند الغدير.')), 'x: Latin "A" in Arabic'],
  ['which keys an English line names', () => ok(keysIn('Walk with [W][A][S][D] or W A S D.').join() === 'W,A,S,D' && keysIn('A bench; a B.S. in 2020.').length === 0), null],
  ['keys after Press, in E.g. and in A/B', () => ok(keysIn('Press A to walk left.').join() === 'A' && keysIn('E.g. press Q.').join() === 'Q' && keysIn('Run an A/B test.').length === 0), null],
  ['a missing key', () => missingKeys({ a: 'A', b: 'B' }, { a: T('A', 'أ') }), 'strings: "b" has no Arabic'],
  ['a missing translation', () => overlayProblems({}), 'saeed.name: missing translation'],
  ['an overlay id the English lacks', () => overlayProblems({ saeed: goodSaeed, nobody: { name: T('Nobody', 'لا أحد') } }), '"nobody" is not in the English'],
  ['links where the English has none', () => {
    const files = fakeFiles({ saeed: goodSaeed });
    return translations((f) => (f === 'residents.json' ? files(f).replace(/,"links":\[[^\]]*\]/, '') : files(f))).problems;
  }, 'saeed.links: the English has none'],
  ['a complete translation', () => overlayProblems({ saeed: goodSaeed }), null],
  ['a stale hash', () => translationProblems('x', 'Hello.', { t: 'أهلاً.', h: stamp('Hello') }), 'x: stale translation'],
  ['a page-count mismatch', () => overlayProblems({ saeed: { ...goodSaeed, pages: [goodSaeed.pages[0]] } }), 'saeed.pages has 1 entry, the English has 2'],
  // Every page is translated and current: only the count rule sees the extra one.
  ['an extra page', () => overlayProblems({ saeed: { ...goodSaeed, pages: [...goodSaeed.pages, T('More.', 'المزيد.')] } }), 'saeed.pages has 3 entries, the English has 2'],
  ['links in another order', () => overlayProblems({ saeed: { ...goodSaeed, links: [...goodSaeed.links].reverse() } }), 'saeed.links is in a different order from the English'],
  ['a field the overlay has no place for', () => overlayProblems({ saeed: { ...goodSaeed, nickname: T('Saeed', 'سعيد') } }), 'saeed.nickname is not a translated field'],
  ['a stale name after a preposition', () => overlayProblems({ saeed: { ...goodSaeed, nameGen: T('Said', 'سعيد') } }), 'saeed.nameGen: stale translation'],
  ['a nameGen in the English', () => {
    const { en } = assemble(read);
    return validateContent({ ...en, residents: en.residents.map((r) => ({ ...r, nameGen: 'x' })) }, [], 'en');
  }, 'nameGen: Arabic only'],
  ['a glossary miss in a translated field', () => overlayProblems({ saeed: { ...goodSaeed, name: T('Saeed', 'الفرح') } }), 'saeed.name: glossary: "Saeed" needs سعيد'],
  ['a Latin comma in a translated field', () => overlayProblems({ saeed: { ...goodSaeed, role: T('The personality', 'الشخصية, المرحة') } }), 'saeed.role: "," (use ،)'],
  ['a missing placeholder', () => translationProblems('x', 'Talk to {name}', T('Talk to {name}', 'تحدّث')), 'x: placeholders or keys differ from the English'],
  ['an Arabic-Indic digit', () => wrongMarks('البناء ٣', 'ar'), 'the digit "٣" (use 0-9)'],
  ['a Latin question mark in Arabic', () => wrongMarks('هل أنت هنا?', 'ar'), '"?" (use ؟)'],
  ['a Latin comma in Arabic', () => wrongMarks('سعيد, ومايك', 'ar'), '"," (use ،)'],
  ['straight quotes in Arabic', () => wrongMarks('قال: "أهلاً"', 'ar'), '""" (use « »)'],
  ['a straight single quote in Arabic', () => wrongMarks("قال: 'أهلاً'", 'ar'), `"'" (use « »)`],
  ['curly single quotes in Arabic', () => wrongMarks('قال: ‘أهلاً’', 'ar'), '"‘" (use « »)'],
  ['a right single quote in Arabic', () => wrongMarks('قال: أهلاً’', 'ar'), '"’" (use « »)'],
  ['a low single quote in Arabic', () => wrongMarks('قال: ‚أهلاً', 'ar'), '"‚" (use « »)'],
  ['a low double quote in Arabic', () => wrongMarks('قال: „أهلاً', 'ar'), '"„" (use « »)'],
  ['Arabic punctuation', () => wrongMarks('أهلاً، هل أنت هنا؟ «نعم»؛ 2026', 'ar'), null],
  ['a glossary miss', () => glossaryMisses('Saeed means happy.', 'اسمي يعني الفرح.'), '"Saeed" needs سعيد'],
  ['a glossary hit with diacritics and prefixes', () => glossaryMisses('Saeed, by the Mirror Pool.', 'سَعيد، قرب بِركة المرآة.'), null],
  ['the longer glossary term winning', () => glossaryMisses("I'm the Portfolio Keeper.", 'أنا أمين.'), null],
  ['a numbered glossary term', () => glossaryMisses('No. 7 is here.', 'رقم 8 هنا.'), '"No. 7" needs رقم 7'],
  ['a village name, capitalised', () => glossaryMisses('The Library is on Work Street.', 'المبنى في شارع الأعمال.'), '"Library" needs المكتبة'],
  ['the same words as everyday words', () => glossaryMisses('We shipped a small Go library.', 'أطلقنا مكتبة Go صغيرة.'), null],
  ['Old Timer after a preposition', () => glossaryMisses('Talk to Old Timer', 'تحدّث مع أبي زهر'), null],
  ['a private word with tashkeel and tatweel', () => privacyProblems('هذه كَلِمـــة', new Set([hashWord('كلمة')])), 'contains a word that must not be public'],
  ['a private Arabic word after a proclitic', () => privacyProblems('مررتُ بالكَلمة وبكلمة', new Set([hashWord('كلمة')])), 'contains a word that must not be public'],
  ['the deny hashes, and ordinary words', () => ok([...PRIVATE_HASHES].length === 15 && privacyProblems('قرية دليل، بيت محمد، والمكتبة').length === 0), null],
  ['a longer word that starts like a private one', () => privacyProblems('كلمات وكلمتان', new Set([hashWord('كلمة')])), null],
  ['a phone number in Arabic-Indic digits', () => privacyProblems('اتصل على ٠١٢٣٤٥٦٧٨٩'), 'contains a phone number'],
  ['a time zone name', () => privacyProblems('Set to Europe/Paris.'), 'contains a time zone,'],
  ['a time zone offset', () => privacyProblems('Online at UTC-7, or GMT+11:00.'), 'contains a time zone offset'],
  ['a phone number in content', () => {
    const { en } = assemble(read);
    return validateContent({ ...en, site: { ...en.site, about: 'Call 012 345 6789.' } }, [], 'en');
  }, 'site.about: contains a phone number'],
  ['numbers that are no phone or time zone', () => privacyProblems('Build 3 · No. 3 · 13 Dec 2026'), null],
  ['a listed file nobody reads', () => fileListProblems(['a.json'], new Set(), [], ['a.json']), 'a.json is in CONTENT_FILES but never read'],
  ['a content file off the list', () => fileListProblems([], new Set(), ['ar/b.json'], []), 'src/content/ar/b.json: not in CONTENT_FILES'],
  ['a glob list in another order', () => fileListProblems(['a.json', 'b.json'], new Set(['a.json', 'b.json']), [], ['b.json', 'a.json']), 'must be CONTENT_FILES'],
  ['a missing glyph', () => glyphProblems('sample', 'قرية دليل'), 'drawText has no glyph for "ق"'],
  ['a drawText const with a missing glyph', () => drawTextProblems('sample.ts', "const word = 'café';\ndrawText(ctx, word, 0, 0, '#fff');", 'X'), 'no glyph for "É"'],
  ['the Arabic name drawn with the pixel font', () => drawTextProblems('sample.ts', "drawText(ctx, contentFor('ar').site.name, 0, 0, '#fff');", 'X'), "can't tell what drawText draws"],
  ['the English name drawn with the pixel font', () => drawTextProblems('sample.ts', "drawText(ctx, CONTENT.site.name.toUpperCase(), 0, 0, '#fff');", 'Dalil Village'), null],
  ['the glyphs the signs use', () => glyphProblems('sample', "DALIL VILLAGE · 0123456789 .,'-:!?/&<>+"), null],
  ['?lang=ar winning and being stored', () => {
    const st = memoryStorage('en');
    return ok(readInitialLang('?lang=ar', st) === 'ar' && st.getItem(STORAGE_KEY) === 'ar');
  }, null],
  ['a stored choice', () => ok(readInitialLang('', memoryStorage('ar')) === 'ar'), null],
  ['no storage and a bad ?lang', () => ok(readInitialLang('?lang=fr', brokenStorage) === 'en' && readInitialLang('?lang=ar', null) === 'ar'), null],
  ['dates in both languages', () => ok(date('2026-12-13', 'en') === '13 Dec 2026' && date('2026-12-13', 'ar') === '13 كانون الأول 2026'), null],
];

for (const [name, run, says] of SAMPLES) {
  let got: string[];
  try {
    got = run();
  } catch (e) {
    errors.push(`self-test: "${name}" threw ${String(e)}`);
    continue;
  }
  if (says === null && got.length) errors.push(`self-test: "${name}" was flagged: ${got[0]}`);
  if (says !== null && !got.some((m) => m.includes(says))) {
    errors.push(`self-test: "${name}" was not caught with "${says}"${got.length ? `; got: ${got.join(' | ')}` : ''}`);
  }
}

// ---------------------------------------------------------------- content, both languages

// CONTENT_FILES is the one list: every file on it is read, the game bundles exactly these (the
// literal list in src/content/index.ts), and nothing else in src/content would ever be checked.
const used = new Set<string>();
const { en, ar } = assemble((file) => (used.add(file), read(file)));
const tr = translations(read);
const onDisk = [
  ...readdirSync(join(root, 'src/content')).filter((n) => /\.(json|txt)$/.test(n)),
  ...readdirSync(join(root, 'src/content/ar')).filter((n) => n.endsWith('.json')).map((n) => `ar/${n}`),
];
const glob = /import\.meta\.glob\(\s*\[([^\]]*)\]/.exec(readFileSync(join(root, 'src/content/index.ts'), 'utf8'))?.[1] ?? '';
errors.push(...fileListProblems(CONTENT_FILES, used, onDisk, [...glob.matchAll(/'\.\/([^']+)'/g)].map((m) => m[1]!)));

/** Every text in one language's content, with where it is. */
function texts(c: Content): [string, string][] {
  const out: [string, string][] = [];
  const add = (where: string, v: string | undefined) => void (v !== undefined && out.push([where, v]));
  add('site.name', c.site.name);
  add('site.tagline', c.site.tagline);
  add('site.about', c.site.about);
  for (const d of c.districts) {
    add(`districts.${d.id}.name`, d.name);
    add(`districts.${d.id}.blurb`, d.blurb);
  }
  for (const r of c.residents) {
    add(`residents.${r.id}.name`, r.name);
    add(`residents.${r.id}.role`, r.role);
    r.pages.forEach((p, i) => add(`residents.${r.id}.pages[${i}]`, p));
    r.links?.forEach((l, i) => add(`residents.${r.id}.links[${i}]`, l.label));
  }
  for (const p of c.places) {
    add(`places.${p.id}.name`, p.name);
    p.pages?.forEach((t, i) => add(`places.${p.id}.pages[${i}]`, t));
    p.links?.forEach((l, i) => add(`places.${p.id}.links[${i}]`, l.label));
  }
  for (const w of c.work) {
    for (const k of ['title', 'period', 'summary', 'flavor'] as const) add(`work.${w.slug}.${k}`, w[k]);
  }
  for (const e of c.log) {
    add(`log.${e.build}.title`, e.title);
    e.built.forEach((b, i) => add(`log.${e.build}.built[${i}]`, b));
  }
  for (const [ch, e] of Object.entries(c.legend)) add(`legend ${JSON.stringify(ch)}.note`, e.note);
  return out;
}

// The Blueprint Table's pages are written from log.json; places.json keeps "pages": [] for it, and only for it.
const rawTable = (JSON.parse(read('places.json')) as { id: string; pages?: unknown[] }[]).find((p) => p.id === TABLE_ID);
if (!rawTable) errors.push(`places.json: "${TABLE_ID}" is missing`);
else if (rawTable.pages?.length) errors.push(`places.json: ${TABLE_ID} keeps "pages": [] (its pages are written from log.json)`);

let characterKeys = en.residents.map((r) => r.sprite);
if (!contentOnly) characterKeys = Object.keys((await import('../src/art/characters.ts')).CHARACTERS);
errors.push(...validateContent(en, characterKeys, 'en').map((e) => `en: ${e}`));
errors.push(...validateContent(ar, characterKeys, 'ar').map((e) => `ar: ${e}`));

// Rule 2: English content has no Arabic script.
errors.push(...englishContentProblems(en));

// Rules 1, 3-7 on every translated field; missing translations are listed per file.
errors.push(...tr.problems);
const missing = new Map<string, string[]>();
for (const f of tr.fields) {
  if (f.ar) errors.push(...translationProblems(`${f.file}: ${f.path}`, f.en, f.ar));
  else missing.set(f.file, [...(missing.get(f.file) ?? []), f.path]);
}
// The Arabic Blueprint Table, once the log is translated: written from ar/log.json and the strings.
if (!missing.has('ar/log.json')) {
  const english = en.places.find((p) => p.id === TABLE_ID)?.pages ?? [];
  for (const [i, page] of (ar.places.find((p) => p.id === TABLE_ID)?.pages ?? []).entries()) {
    for (const w of latinIn(page, keysIn(english[i] ?? ''))) errors.push(`ar: ${TABLE_ID}.pages[${i}]: Latin "${w}" in Arabic text`);
    for (const m of wrongMarks(page, 'ar')) errors.push(`ar: ${TABLE_ID}.pages[${i}]: ${m}`);
  }
}

// ---------------------------------------------------------------- UI strings and the HTML entries

errors.push(...uiStringProblems(EN, AR));

const unescapeHtml = (t: string) =>
  t.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
for (const [path, { lang, kind }] of Object.entries(PAGES) as [PagePath, (typeof PAGES)[PagePath]][]) {
  const html = readFileSync(join(root, path), 'utf8');
  const tag = /<html\b[^>]*>/.exec(html)?.[0] ?? '';
  if (!tag.includes(`lang="${lang}"`) || !tag.includes(`dir="${dirOf(lang)}"`)) {
    errors.push(`${path}: needs <html lang="${lang}" dir="${dirOf(lang)}">`);
  }
  const want: [string, StringKey, RegExp][] = [
    ['<title>', kind === 'game' ? 'page.title' : 'dir.title', /<title>([^<]*)<\/title>/],
    ['description', kind === 'game' ? 'page.description' : 'dir.description', /<meta name="description" content="([^"]*)"/],
  ];
  if (kind === 'game') want.push(['skip link', 'page.skip', /<a class="sr-only" href="[^"]*">([^<]*)<\/a>/]);
  for (const [what, key, re] of want) {
    const found = unescapeHtml(re.exec(html)?.[1] ?? '');
    if (found !== s(lang, key)) errors.push(`${path}: the ${what} must be the "${key}" string in ${lang}: "${s(lang, key)}"`);
  }
  if (kind === 'directory' && !html.includes('<!--directory-->')) errors.push(`${path}: needs the <!--directory--> marker`);
}

// ---------------------------------------------------------------- glyphs and art

for (const file of sources(join(root, 'src'))) {
  if (file.endsWith(join('art', 'font.ts'))) continue;
  const src = readFileSync(file, 'utf8');
  if (src.includes('drawText(')) errors.push(...drawTextProblems(relative(root, file), src, en.site.name));
}

if (!contentOnly) {
  const { CHARACTERS, VISITOR } = await import('../src/art/characters.ts');
  const { PROP_ART } = await import('../src/art/props.ts');
  const { PLACE_ART } = await import('../src/art/places.ts');
  await import('../src/art/terrain.ts');

  for (const [key, sprite] of Object.entries(CHARACTERS)) {
    errors.push(...checkSprite(`characters.${key}`, sprite));
    for (const f of sprite.idle.frames) if (!(f in sprite.frames)) errors.push(`characters.${key}.idle: no frame "${f}"`);
    if (sprite.w !== 16 || sprite.h !== 24) errors.push(`characters.${key}: frames must be 16 x 24`);
  }
  errors.push(...checkSprite('visitor', VISITOR));
  for (const f of ['down0', 'down1', 'down2', 'up0', 'up1', 'up2', 'side0', 'side1', 'side2']) {
    if (!(f in VISITOR.frames)) errors.push(`visitor: missing frame "${f}"`);
  }
  for (const [kind, def] of Object.entries(PROPS)) {
    const art = PROP_ART[kind as keyof typeof PROPS];
    if (!art) {
      errors.push(`props: no art for "${kind}"`);
      continue;
    }
    errors.push(...checkSprite(`props.${kind}`, art));
    if (!('a' in art.frames)) errors.push(`props.${kind}: needs a frame "a"`);
    if (art.w !== def.w || art.h !== def.h) {
      errors.push(`props.${kind}: art is ${art.w} x ${art.h}, the catalog says ${def.w} x ${def.h}`);
    }
  }
  for (const style of Object.keys(STYLES)) {
    if (!PLACE_ART[style as keyof typeof STYLES]) errors.push(`places: no art for style "${style}"`);
  }
}
for (const [ch, rows] of Object.entries(FONT.glyphs)) {
  if (rows.length !== FONT.h || rows.some((r) => r.length !== FONT.w)) errors.push(`font: glyph "${ch}" is not 5 x 7`);
}
// The Arabic wordmark (Arabic is never drawn with the font): one line, 11-13 px so the dots and tails fit.
if (WORDMARK.h < 11 || WORDMARK.h > 13) errors.push(`wordmark: ${WORDMARK.h} px tall, expected 11 to 13`);
WORDMARK.rows.forEach((row, i) => {
  if (row.length !== WORDMARK.w || /[^.#]/.test(row)) errors.push(`wordmark: row ${i} must be ${WORDMARK.w} characters of "." and "#"`);
  if (row[WORDMARK.split] !== '.') errors.push(`wordmark: row ${i} has ink in column ${WORDMARK.split}, the space between the words`);
});

// ---------------------------------------------------------------- report

for (const [file, paths] of missing) {
  const shown = paths.slice(0, 6).join(', ');
  errors.push(`${file}: ${paths.length} missing translation(s): ${shown}${paths.length > 6 ? ` and ${paths.length - 6} more` : ''}`);
}

const uiKeys = Object.keys(EN) as StringKey[];
// Arabic-only forms (nameGen) are checked like the rest, but not counted: no English string asks for them.
const required = tr.fields.filter((f) => !f.optional);
const done = required.filter((f) => f.ar).length;
console.log(
  `npm run check${contentOnly ? ' (content only)' : ''} · map ${en.map[0]?.length} x ${en.map.length} · self-test ${SAMPLES.length} samples\n` +
    `  en: ${en.residents.length} residents · ${en.places.length} places · ${en.work.length} case studies · ` +
    `${en.log.length} builds · ${required.length} content strings · ${uiKeys.length} UI strings\n` +
    `  ar: ${done} of ${required.length} content strings translated · ` +
    `${uiKeys.filter((k) => AR[k]).length} of ${uiKeys.length} UI strings translated`,
);
if (errors.length) {
  console.error(`\nnpm run check: ${errors.length} problem(s)\n`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

// Walking distances, for the brief's "end to end in about 30-40 s" (4-way steps along walkable tiles).
const world = layoutWorld(en);
const far = (from: { x: number; y: number }) => {
  const dist = world.solid.map((line) => line.map(() => -1));
  dist[from.y]![from.x] = 0;
  const queue = [from];
  let best = { x: from.x, y: from.y, d: 0 };
  for (let i = 0; i < queue.length; i++) {
    const { x, y } = queue[i]!;
    const d = dist[y]![x]!;
    if (d > best.d) best = { x, y, d };
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
      if (nx < 0 || ny < 0 || nx >= world.width || ny >= world.height) continue;
      if (world.solid[ny]![nx] || dist[ny]![nx]! >= 0) continue;
      dist[ny]![nx] = d + 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return best;
};
const seconds = (tiles: number) => Math.round((tiles * TILE) / SPEED);
const a = far(world.spawn);
const b = far(a);
console.log(`npm run check: ok`);
console.log(
  `walking: start to farthest point ${a.d} tiles (~${seconds(a.d)} s) · longest walk end to end ${b.d} tiles (~${seconds(b.d)} s)`,
);
