// Checks all content before it ships. Run by `npm run check` (and so by CI before
// every deploy) and by the game in development. Any error fails the build.
import type { Content, Link } from './types.ts';
import type { Lang } from '../i18n/lang.ts';
import { GITHUB_PROFILE, ICPC_PROFILE, PORTFOLIO, PORTFOLIO_ANCHORS, STATUS, STYLES } from '../world/catalog.ts';
import { layoutWorld } from '../world/layout.ts';

export const LIMITS = {
  mapWidth: [40, 60],
  mapHeight: [30, 45],
  pages: 3,
  pageChars: 300,
  nameChars: 48,
  roleChars: 60,
  labelChars: 32,
  summaryChars: 320,
  flavorChars: 200,
  taglineChars: 80,
  aboutChars: 200,
  blurbChars: 200,
  placeNameChars: 80,
  titleChars: 90,
  periodChars: 40,
  logTitleChars: 80,
  builtChars: 160,
  noteChars: 80,
} as const;

export type TextLimits = Record<Extract<keyof typeof LIMITS, `${string}Chars`>, number>;

/**
 * The text limits for one language. Arabic gets 25% more room rather than fewer facts:
 * pageChars 375, nameChars 60, roleChars 75, labelChars 40, and so on.
 */
export function limitsFor(lang: Lang): TextLimits {
  const room = lang === 'ar' ? 1.25 : 1;
  const out = {} as TextLimits;
  for (const [k, v] of Object.entries(LIMITS)) {
    if (k.endsWith('Chars')) out[k as keyof TextLimits] = Math.round((v as number) * room);
  }
  return out;
}

/**
 * A tripwire, not a full review: every content change still needs a read against the content rules.
 * Some words and hosts must never appear in public text; they are kept here only as hashes
 * (`hashWord` of the lower-case word or host), so this public file does not spell them out.
 * Arabic text is read after normalizeArabic(), so the Arabic spellings of those words are hashed
 * in that form too (the privacy review supplies them; never write the words here).
 */
export const PRIVATE_HASHES: ReadonlySet<string> = new Set([
  ...['10ze3maskjz', '1dn5mpqy8gk', '7mxe3trx24', '21wukw92j0y', '1jgtiy8xoub', 'bewn13uvv1'],
  // Arabic spellings and other forms of those words, normalized.
  ...['qarzdcclvp', '1ui0hd4xn6o', '242g81sz5dh', 'tykekjoyjq', 'yy16n9bad5', '2a1w6yzpqhy', 'klsag06zzk'],
  ...['1h8jriohkmx', '1hapafk45sv'],
]);
/** Patterns that must never be public, and what each one is, for the message. */
const DENY: readonly [RegExp, string][] = [
  [/\b(?:africa|america|antarctica|arctic|asia|atlantic|australia|europe|indian|pacific|etc)\/[a-z_]/i, 'a time zone'],
  [/\b(?:utc|gmt)\s*[+\-−]\s*\d/i, 'a time zone offset'],
  [/mailto:/i, 'a mailto: link'],
  [/linkedin/i, 'LinkedIn'],
  [/youtube/i, 'YouTube'],
  [/\.pdf\b/i, 'a PDF'],
  [/\+?\d{3}[ -]?\d{3}[ -]?\d{3,4}\b/, 'a phone number'],
  [/[\w.+-]+@[\w-]+\.[\w.]+/, 'an e-mail address'],
];

/** cyrb53, a small 53-bit string hash (public domain), as base 36. */
export function hashWord(s: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/**
 * The short hash an Arabic string records of the English it was translated from: the first 8
 * characters of hashWord() of the exact English (not lower-cased). When the English changes, its
 * stamp no longer matches and the translation is stale.
 */
export function stamp(english: string): string {
  return hashWord(english).slice(0, 8);
}

/** Tashkeel: the Arabic vowel marks and other combining marks. */
const TASHKEEL = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED]/g;

/** Text as the privacy rules read it: Arabic-Indic digits as 0-9, and no tashkeel or tatweel. English is unchanged. */
export function normalizeArabic(text: string): string {
  return text
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(TASHKEEL, '')
    .replace(/\u0640/g, '');
}

/** The privacy tripwire for one text (either language): the deny patterns, then the hashed words. */
export function privacyProblems(text: string, hashes: ReadonlySet<string> = PRIVATE_HASHES): string[] {
  const t = normalizeArabic(text);
  const out: string[] = [];
  for (const [re, what] of DENY) if (re.test(t)) out.push(`contains ${what}, which must not be public`);
  for (const w of words(t)) if (hashes.has(hashWord(w))) out.push('contains a word that must not be public');
  return out;
}

/** Every word, host and host suffix in the text, lower-cased: "x@a.example.com" gives x, a, example, com, example.com... */
function words(text: string): Set<string> {
  const out = new Set<string>();
  for (const [token] of text.toLowerCase().matchAll(/[\p{L}\p{N}]+(?:[.@/_-][\p{L}\p{N}]+)*/gu)) {
    for (const piece of token.split(/[@/]/)) {
      const parts = piece.split('.');
      for (let i = 0; i < parts.length; i++) out.add(parts.slice(i).join('.'));
      for (const w of piece.split(/[._-]/)) {
        out.add(w);
        for (const bare of withoutProclitics(w)) out.add(bare);
      }
    }
  }
  return out;
}

/** Arabic joins و ف ب ك ل and ال to the next word (بكلمة, والكلمة); these are the word without them. */
const PROCLITICS = /^(?:[وف]?(?:[بكل]?ال|لل|[بكل])|[وف])/u;
function withoutProclitics(word: string): string[] {
  const out: string[] = [];
  let w = word;
  for (let i = 0; i < 2; i++) {
    const m = PROCLITICS.exec(w);
    if (!m || w.length - m[0].length < 3) break;
    w = w.slice(m[0].length);
    out.push(w);
  }
  return out;
}

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** True if href is one of the allowed destinations. */
export function allowedHref(href: string, workSlugs: ReadonlySet<string>): boolean {
  if (href === PORTFOLIO || href === GITHUB_PROFILE || href === ICPC_PROFILE) return true;
  for (const a of PORTFOLIO_ANCHORS) if (href === `${PORTFOLIO}#${a}`) return true;
  const m = /^https:\/\/mohammaddalil0\.github\.io\/work\/([a-z0-9-]+)\/$/.exec(href);
  return !!m && workSlugs.has(m[1]!);
}

/**
 * Checks one language's content. Arabic is English with the translated fields replaced, so the
 * map, the legend and the ids are checked with the English only.
 */
export function validateContent(c: Content, characterKeys: readonly string[], lang: Lang = 'en'): string[] {
  const errors: string[] = [];
  const err = (msg: string) => errors.push(msg);
  const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
  const L = limitsFor(lang);

  const text = (where: string, v: unknown, max: number) => {
    if (!isStr(v)) return err(`${where}: missing text`);
    if (v.length > max) err(`${where}: ${v.length} characters, at most ${max}`);
    if (/[<>]/.test(v)) err(`${where}: no HTML ("<" or ">") in content`);
    for (const p of privacyProblems(v)) err(`${where}: ${p}`);
  };
  const workSlugs = new Set((c.work ?? []).map((w) => w.slug));
  const links = (where: string, v: Link[] | undefined) => {
    if (v === undefined) return;
    if (!Array.isArray(v)) return err(`${where}.links: must be a list`);
    v.forEach((l, i) => {
      text(`${where}.links[${i}].label`, l?.label, L.labelChars);
      if (!isStr(l?.href) || !allowedHref(l.href, workSlugs)) {
        err(`${where}.links[${i}]: "${l?.href}" is not allowed (only the portfolio, the GitHub profile or the ICPC page)`);
      }
    });
  };
  const pages = (where: string, v: unknown, required: boolean) => {
    if (v === undefined && !required) return;
    if (!Array.isArray(v) || v.length === 0) return err(`${where}.pages: needs 1 to ${LIMITS.pages} pages`);
    if (v.length > LIMITS.pages) err(`${where}.pages: ${v.length} pages, at most ${LIMITS.pages}`);
    v.forEach((p, i) => text(`${where}.pages[${i}]`, p, L.pageChars));
  };

  // Site.
  if (!c.site) err('site.json is missing');
  else {
    text('site.name', c.site.name, L.nameChars);
    text('site.tagline', c.site.tagline, L.taglineChars);
    text('site.about', c.site.about, L.aboutChars);
  }

  // Districts.
  const districts = new Set<string>();
  (c.districts ?? []).forEach((d, i) => {
    const w = `districts[${i}]`;
    if (!isStr(d.id) || !ID.test(d.id)) err(`${w}.id: use lowercase-with-dashes`);
    if (districts.has(d.id)) err(`${w}.id: duplicate "${d.id}"`);
    districts.add(d.id);
    text(`${w}.name`, d.name, L.nameChars);
    text(`${w}.blurb`, d.blurb, L.blurbChars);
  });

  // Ids are shared by residents and places (both are things you can talk to).
  const ids = new Set<string>();
  const claimId = (where: string, id: unknown) => {
    if (!isStr(id) || !ID.test(id)) return err(`${where}.id: use lowercase-with-dashes`);
    if (ids.has(id)) err(`${where}.id: duplicate "${id}"`);
    ids.add(id);
  };

  (c.residents ?? []).forEach((r, i) => {
    const w = `residents[${i}] (${r.id})`;
    claimId(w, r.id);
    text(`${w}.name`, r.name, L.nameChars);
    if (r.nameGen !== undefined) {
      if (lang === 'en') err(`${w}.nameGen: Arabic only (src/content/ar/residents.json)`);
      else text(`${w}.nameGen`, r.nameGen, L.nameChars);
    }
    text(`${w}.role`, r.role, L.roleChars);
    if (!characterKeys.includes(r.sprite)) err(`${w}.sprite: unknown character "${r.sprite}"`);
    if (!districts.has(r.district)) err(`${w}.district: unknown district "${r.district}"`);
    if (r.facing !== undefined && !['down', 'left', 'right'].includes(r.facing)) err(`${w}.facing: down, left or right`);
    pages(w, r.pages, true);
    links(w, r.links);
  });

  const workUse = new Map<string, number>();
  (c.places ?? []).forEach((p, i) => {
    const w = `places[${i}] (${p.id})`;
    claimId(w, p.id);
    text(`${w}.name`, p.name, L.placeNameChars);
    if (!(p.style in STYLES)) err(`${w}.style: unknown style "${p.style}"`);
    if (!districts.has(p.district)) err(`${w}.district: unknown district "${p.district}"`);
    if (p.work !== undefined) {
      if (!workSlugs.has(p.work)) err(`${w}.work: unknown case study "${p.work}"`);
      workUse.set(p.work, (workUse.get(p.work) ?? 0) + 1);
      if (p.pages !== undefined) err(`${w}: a Work Street building gets its dialog from work.json; remove "pages"`);
    }
    pages(w, p.pages, false);
    links(w, p.links);
  });

  const orders = new Set<number>();
  (c.work ?? []).forEach((wk, i) => {
    const w = `work[${i}] (${wk.slug})`;
    if (!isStr(wk.slug) || !ID.test(wk.slug)) err(`${w}.slug: use lowercase-with-dashes`);
    if (!Number.isInteger(wk.order) || wk.order < 1) err(`${w}.order: a whole number from 1`);
    if (orders.has(wk.order)) err(`${w}.order: duplicate ${wk.order}`);
    orders.add(wk.order);
    text(`${w}.title`, wk.title, L.titleChars);
    if (!(wk.status in STATUS)) err(`${w}.status: one of ${Object.keys(STATUS).join(', ')}`);
    text(`${w}.period`, wk.period, L.periodChars);
    text(`${w}.summary`, wk.summary, L.summaryChars);
    text(`${w}.flavor`, wk.flavor, L.flavorChars);
    const n = workUse.get(wk.slug) ?? 0;
    if (n !== 1) err(`${w}: needs exactly one Work Street building (found ${n})`);
  });
  if (workSlugs.size !== (c.work ?? []).length) err('work.json: duplicate slugs');

  let lastBuild = 0;
  (c.log ?? []).forEach((e, i) => {
    const w = `log[${i}]`;
    if (!Number.isInteger(e.build) || e.build <= lastBuild) err(`${w}.build: whole numbers, in order`);
    lastBuild = e.build;
    if (!isStr(e.date) || !DATE.test(e.date)) err(`${w}.date: use YYYY-MM-DD`);
    text(`${w}.title`, e.title, L.logTitleChars);
    if (!Array.isArray(e.built) || e.built.length === 0) err(`${w}.built: list what was built`);
    else e.built.forEach((b, j) => text(`${w}.built[${j}]`, b, L.builtChars));
  });

  if (lang !== 'en') return errors;

  // Legend notes are public too (they are in the repo).
  for (const [ch, e] of Object.entries(c.legend ?? {})) {
    if ([...ch].length !== 1) err(`legend key ${JSON.stringify(ch)}: one character per entry`);
    if (ch === ' ' || ch === '\t') err('legend: spaces and tabs cannot be map characters');
    if (e.note !== undefined) text(`legend ${JSON.stringify(ch)}.note`, e.note, L.noteChars);
  }

  // The map.
  const world = layoutWorld(c);
  errors.push(...world.errors);
  const [minW, maxW] = LIMITS.mapWidth;
  const [minH, maxH] = LIMITS.mapHeight;
  if (world.width < minW || world.width > maxW) err(`map: ${world.width} columns, expected ${minW} to ${maxW}`);
  if (world.height < minH || world.height > maxH) err(`map: ${world.height} rows, expected ${minH} to ${maxH}`);

  return errors;
}
