// Checks all content before it ships. Run by `npm run check` (and so by CI before
// every deploy) and by the game in development. Any error fails the build.
import type { Content, Link } from './types.ts';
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
} as const;

/**
 * A tripwire, not a full review: every content change still needs a read against the content rules.
 * Some words and hosts must never appear in public text; they are kept here only as hashes
 * (`hashWord` of the lower-case word or host), so this public file does not spell them out.
 */
const PRIVATE_HASHES = new Set(['10ze3maskjz', '1dn5mpqy8gk', '7mxe3trx24', '21wukw92j0y', '1jgtiy8xoub']);
const DENY = [
  /asia\//i, // time zone names
  /mailto:/i,
  /linkedin/i,
  /youtube/i,
  /\.pdf\b/i,
  /\+?\d{3}[ -]?\d{3}[ -]?\d{3,4}\b/, // phone-like numbers
  /[\w.+-]+@[\w-]+\.[\w.]+/, // e-mail addresses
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

/** Every word, host and host suffix in the text, lower-cased: "x@a.example.com" gives x, a, example, com, example.com... */
function words(text: string): Set<string> {
  const out = new Set<string>();
  for (const [token] of text.toLowerCase().matchAll(/[\p{L}\p{N}]+(?:[.@/_-][\p{L}\p{N}]+)*/gu)) {
    for (const piece of token.split(/[@/]/)) {
      const parts = piece.split('.');
      for (let i = 0; i < parts.length; i++) out.add(parts.slice(i).join('.'));
      for (const w of piece.split(/[._-]/)) out.add(w);
    }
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

export function validateContent(c: Content, characterKeys: readonly string[]): string[] {
  const errors: string[] = [];
  const err = (msg: string) => errors.push(msg);
  const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

  const text = (where: string, v: unknown, max: number) => {
    if (!isStr(v)) return err(`${where}: missing text`);
    if (v.length > max) err(`${where}: ${v.length} characters, at most ${max}`);
    if (/[<>]/.test(v)) err(`${where}: no HTML ("<" or ">") in content`);
    for (const re of DENY) if (re.test(v)) err(`${where}: contains a word that must not be public (${re})`);
    for (const w of words(v)) if (PRIVATE_HASHES.has(hashWord(w))) err(`${where}: contains a word that must not be public`);
  };
  const workSlugs = new Set((c.work ?? []).map((w) => w.slug));
  const links = (where: string, v: Link[] | undefined) => {
    if (v === undefined) return;
    if (!Array.isArray(v)) return err(`${where}.links: must be a list`);
    v.forEach((l, i) => {
      text(`${where}.links[${i}].label`, l?.label, LIMITS.labelChars);
      if (!isStr(l?.href) || !allowedHref(l.href, workSlugs)) {
        err(`${where}.links[${i}]: "${l?.href}" is not allowed (only the portfolio, the GitHub profile or the ICPC page)`);
      }
    });
  };
  const pages = (where: string, v: unknown, required: boolean) => {
    if (v === undefined && !required) return;
    if (!Array.isArray(v) || v.length === 0) return err(`${where}.pages: needs 1 to ${LIMITS.pages} pages`);
    if (v.length > LIMITS.pages) err(`${where}.pages: ${v.length} pages, at most ${LIMITS.pages}`);
    v.forEach((p, i) => text(`${where}.pages[${i}]`, p, LIMITS.pageChars));
  };

  // Site.
  if (!c.site) err('site.json is missing');
  else {
    text('site.name', c.site.name, LIMITS.nameChars);
    text('site.nameAr', c.site.nameAr, LIMITS.nameChars);
    text('site.tagline', c.site.tagline, 80);
    text('site.about', c.site.about, 200);
  }

  // Districts.
  const districts = new Set<string>();
  (c.districts ?? []).forEach((d, i) => {
    const w = `districts[${i}]`;
    if (!isStr(d.id) || !ID.test(d.id)) err(`${w}.id: use lowercase-with-dashes`);
    if (districts.has(d.id)) err(`${w}.id: duplicate "${d.id}"`);
    districts.add(d.id);
    text(`${w}.name`, d.name, LIMITS.nameChars);
    text(`${w}.blurb`, d.blurb, 200);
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
    text(`${w}.name`, r.name, LIMITS.nameChars);
    text(`${w}.role`, r.role, LIMITS.roleChars);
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
    text(`${w}.name`, p.name, 80);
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
    text(`${w}.title`, wk.title, 90);
    if (!(wk.status in STATUS)) err(`${w}.status: one of ${Object.keys(STATUS).join(', ')}`);
    text(`${w}.period`, wk.period, 40);
    text(`${w}.summary`, wk.summary, LIMITS.summaryChars);
    text(`${w}.flavor`, wk.flavor, LIMITS.flavorChars);
    const n = workUse.get(wk.slug) ?? 0;
    if (n !== 1) err(`${w}: needs exactly one Work Street building (found ${n})`);
  });
  if (workSlugs.size !== (c.work ?? []).length) err('work.json: duplicate slugs');

  let lastSunday = 0;
  (c.log ?? []).forEach((e, i) => {
    const w = `log[${i}]`;
    if (!Number.isInteger(e.sunday) || e.sunday <= lastSunday) err(`${w}.sunday: whole numbers, in order`);
    lastSunday = e.sunday;
    if (!isStr(e.date) || !DATE.test(e.date)) err(`${w}.date: use YYYY-MM-DD`);
    text(`${w}.title`, e.title, 80);
    if (!Array.isArray(e.built) || e.built.length === 0) err(`${w}.built: list what was built`);
    else e.built.forEach((b, j) => text(`${w}.built[${j}]`, b, 160));
  });

  // Legend notes are public too (they are in the repo).
  for (const [ch, e] of Object.entries(c.legend ?? {})) {
    if ([...ch].length !== 1) err(`legend key ${JSON.stringify(ch)}: one character per entry`);
    if (ch === ' ' || ch === '\t') err('legend: spaces and tabs cannot be map characters');
    if (e.note !== undefined) text(`legend ${JSON.stringify(ch)}.note`, e.note, 80);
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
