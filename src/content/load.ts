// The one loader for every content file, in both languages. The game (src/content/index.ts,
// through import.meta.glob), `npm run check` and the directory plugin (both from disk) all
// call assemble() with a function that reads a file by its name in CONTENT_FILES.
//
// English lives in the JSON files next to this one; Arabic is an overlay in ar/ that holds only
// the translated fields, each as { "t": Arabic, "h": stamp(English) }. Arabic content is the
// English with every translated field replaced: hrefs, ids, sprites, styles and districts always
// come from the English. A missing translation falls back to the English (npm run check fails on it).
// The game only merges; translations(), for `npm run check`, walks the same way and also checks
// the overlays' shape, so none of that ships to visitors.
import type { Content, District, Link, LogEntry, Place, Resident, Site, Work } from './types.ts';
import { date, num, type Lang } from '../i18n/lang.ts';
import { s, type Tr } from '../i18n/strings.ts';
import { parseMap } from './parse.ts';
import { limitsFor, stamp } from './validate.ts';

/** Every content file: the only ones the game bundles (src/content/index.ts) and `npm run check` reads. */
export const CONTENT_FILES = [
  'site.json',
  'legend.json',
  'districts.json',
  'residents.json',
  'places.json',
  'work.json',
  'log.json',
  'map.txt',
  'ar/site.json',
  'ar/districts.json',
  'ar/residents.json',
  'ar/places.json',
  'ar/work.json',
  'ar/log.json',
] as const;
export type ContentFile = (typeof CONTENT_FILES)[number];
export type OverlayFile = Extract<ContentFile, `ar/${string}`>;

/** The place whose pages are written from log.json, in each language (its places.json entry keeps "pages": []). */
export const TABLE_ID = 'blueprint-table';

/** One translatable English string and its Arabic entry, if the overlay has one. */
export interface Field {
  file: OverlayFile;
  /** Where in the overlay file, e.g. "saeed.pages[1]". */
  path: string;
  en: string;
  ar: Tr | undefined;
  /** An Arabic-only form with no English string of its own (a resident's nameGen): checked when there, never missing. */
  optional?: true;
}

export interface Translations {
  /** Every translatable field, in file order. */
  fields: Field[];
  /** Overlay entries that don't fit the English: unknown ids, wrong shapes, other page or link counts. */
  problems: string[];
}

/** Parses every content file and returns one Content per language. */
export function assemble(read: (file: ContentFile) => string): { en: Content; ar: Content } {
  return merge(read);
}

/** For `npm run check`: every translatable field with its Arabic, and the overlays' shape problems. */
export function translations(read: (file: ContentFile) => string): Translations {
  const fields: Field[] = [];
  const problems: string[] = [];
  merge(read, {
    file(file, raw, ids) {
      if (!isObject(raw)) return void problems.push(`${file}: must be a JSON object`);
      if (!ids) return;
      for (const [id, v] of Object.entries(raw)) {
        if (!ids.includes(id)) problems.push(`${file}: "${id}" is not in the English`);
        else if (!isObject(v)) problems.push(`${file}: "${id}" must be an object`);
      }
    },
    entry(file, id, entry, allowed) {
      for (const k of Object.keys(entry)) if (!allowed.includes(k)) problems.push(`${file}: ${id}.${k} is not a translated field`);
    },
    field(file, path, en, v, optional) {
      const ar = asTr(v);
      if (v !== undefined && !ar) problems.push(`${file}: ${path} must be { "t": Arabic, "h": stamp of the English }`);
      if (optional && !ar) return;
      const f: Field = { file, path, en, ar };
      if (optional) f.optional = true;
      fields.push(f);
    },
    list(file, path, english, v) {
      if (v === undefined) return;
      if (!Array.isArray(v)) return void problems.push(`${file}: ${path} must be a list`);
      if (v.length !== english.length) {
        problems.push(`${file}: ${path} has ${v.length} ${v.length === 1 ? 'entry' : 'entries'}, the English has ${english.length}`);
      }
      // Same count, but the stamps fit the English in another order: the entries were reordered.
      const stamps = english.map(stamp);
      const order = v.map((x) => stamps.indexOf(asTr(x)?.h ?? ''));
      if (order.some((j, i) => j !== -1 && j !== i && stamps[i] !== stamps[j])) {
        problems.push(`${file}: ${path} is in a different order from the English`);
      }
    },
    extra(file, path) {
      problems.push(`${file}: ${path}: the English has none`);
    },
  });
  return { fields, problems };
}

// ------------------------------------------------------------------ merging

type Entry = Record<string, unknown>;

/** What a walk over the overlays tells translations() on the way; the game's walk (assemble) has none. */
interface Audit {
  /** An overlay file as parsed, and the English ids it may use (null: site.json, a single entry). */
  file(file: OverlayFile, raw: unknown, ids: readonly string[] | null): void;
  /** An overlay entry, and the fields it may hold. */
  entry(file: OverlayFile, id: string, entry: Entry, allowed: readonly string[]): void;
  /** A translatable field: its English and its overlay value, if any. Optional: an Arabic-only form. */
  field(file: OverlayFile, path: string, en: string, v: unknown, optional?: true): void;
  /** A list of fields (pages, link labels, built lines), before its items are read one by one. */
  list(file: OverlayFile, path: string, english: readonly string[], v: unknown): void;
  /** An overlay value (pages or links) where the English has none. */
  extra(file: OverlayFile, path: string): void;
}

function merge(read: (file: ContentFile) => string, audit?: Audit): { en: Content; ar: Content } {
  const json = (file: ContentFile): unknown => {
    try {
      return JSON.parse(read(file));
    } catch (e) {
      throw new Error(`src/content/${file}: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  const base = {
    site: json('site.json') as Site,
    map: parseMap(read('map.txt')),
    legend: json('legend.json') as Content['legend'],
    districts: json('districts.json') as District[],
    residents: json('residents.json') as Resident[],
    places: json('places.json') as Place[],
    work: json('work.json') as Work[],
    log: json('log.json') as LogEntry[],
  } satisfies Content;

  // One overlay file: its entries by id (site.json is a single entry, "site").
  const overlay = (file: OverlayFile, ids: readonly string[] | null): Record<string, Entry> => {
    const raw = json(file);
    audit?.file(file, raw, ids);
    if (!isObject(raw)) return {};
    if (ids === null) return { site: raw };
    return Object.fromEntries(Object.entries(raw).filter((e): e is [string, Entry] => isObject(e[1])));
  };
  // One entry of an overlay (or none), and the fields it may hold.
  const entry = (file: OverlayFile, entries: Record<string, Entry>, id: string, allowed: readonly string[]): Entry => {
    const o = entries[id] ?? {};
    audit?.entry(file, id, o, allowed);
    return o;
  };
  // A field's Arabic; the English stands in where it is missing.
  const one = (file: OverlayFile, path: string, english: string, v: unknown): string => {
    audit?.field(file, path, english, v);
    return asTr(v)?.t ?? english;
  };
  // An Arabic-only form, stamped with the English it stands for: checked where there is one, never missing.
  const optional = (file: OverlayFile, path: string, english: string, v: unknown): string | undefined => {
    audit?.field(file, path, english, v, true);
    return asTr(v)?.t;
  };
  // A list of fields (pages, link labels, built lines), in the English's order.
  const list = (file: OverlayFile, path: string, english: readonly string[], v: unknown): string[] => {
    audit?.list(file, path, english, v);
    const arr: unknown[] = Array.isArray(v) ? v : [];
    return english.map((e, i) => one(file, `${path}[${i}]`, e, arr[i]));
  };
  // Links: one href for both languages; only the labels are translated, in order.
  const links = (file: OverlayFile, path: string, english: Link[] | undefined, v: unknown): Link[] | undefined => {
    if (!english?.length) {
      if (v !== undefined) audit?.extra(file, path);
      return english;
    }
    const labels = list(file, path, english.map((l) => l.label), v);
    return english.map((l, i) => ({ ...l, label: labels[i]! }));
  };

  // site.json
  const siteO = entry('ar/site.json', overlay('ar/site.json', null), 'site', ['name', 'tagline', 'about']);
  const site: Site = {
    name: one('ar/site.json', 'name', base.site.name, siteO.name),
    tagline: one('ar/site.json', 'tagline', base.site.tagline, siteO.tagline),
    about: one('ar/site.json', 'about', base.site.about, siteO.about),
  };

  // districts.json
  const districtsO = overlay('ar/districts.json', base.districts.map((d) => d.id));
  const districts = base.districts.map((d): District => {
    const o = entry('ar/districts.json', districtsO, d.id, ['name', 'blurb']);
    return {
      ...d,
      name: one('ar/districts.json', `${d.id}.name`, d.name, o.name),
      blurb: one('ar/districts.json', `${d.id}.blurb`, d.blurb, o.blurb),
    };
  });

  // residents.json
  const residentsO = overlay('ar/residents.json', base.residents.map((r) => r.id));
  const residents = base.residents.map((r): Resident => {
    const f = 'ar/residents.json';
    const o = entry(f, residentsO, r.id, ['name', 'nameGen', 'role', 'pages', 'links']);
    return {
      ...r,
      name: one(f, `${r.id}.name`, r.name, o.name),
      // The name after a preposition, only where Arabic declines it (أبو زهر, أبي زهر).
      nameGen: optional(f, `${r.id}.nameGen`, r.name, o.nameGen),
      role: one(f, `${r.id}.role`, r.role, o.role),
      pages: list(f, `${r.id}.pages`, r.pages, o.pages),
      links: links(f, `${r.id}.links`, r.links, o.links),
    };
  });

  // places.json (the Blueprint Table's pages are written below, from the log)
  const placesO = overlay('ar/places.json', base.places.map((p) => p.id));
  const places = base.places.map((p): Place => {
    const f = 'ar/places.json';
    const o = entry(f, placesO, p.id, ['name', 'pages', 'links']);
    const out: Place = { ...p, name: one(f, `${p.id}.name`, p.name, o.name) };
    if (p.pages?.length) out.pages = list(f, `${p.id}.pages`, p.pages, o.pages);
    else if (o.pages !== undefined) audit?.extra(f, `${p.id}.pages`);
    if (p.links !== undefined) out.links = links(f, `${p.id}.links`, p.links, o.links);
    else if (o.links !== undefined) audit?.extra(f, `${p.id}.links`);
    return out;
  });

  // work.json
  const workO = overlay('ar/work.json', base.work.map((w) => w.slug));
  const work = base.work.map((w): Work => {
    const f = 'ar/work.json';
    const o = entry(f, workO, w.slug, ['title', 'period', 'summary', 'flavor']);
    return {
      ...w,
      title: one(f, `${w.slug}.title`, w.title, o.title),
      period: one(f, `${w.slug}.period`, w.period, o.period),
      summary: one(f, `${w.slug}.summary`, w.summary, o.summary),
      flavor: one(f, `${w.slug}.flavor`, w.flavor, o.flavor),
    };
  });

  // log.json, keyed by build number
  const logO = overlay('ar/log.json', base.log.map((e) => String(e.build)));
  const log = base.log.map((e): LogEntry => {
    const f = 'ar/log.json';
    const o = entry(f, logO, String(e.build), ['title', 'built']);
    return {
      ...e,
      title: one(f, `${e.build}.title`, e.title, o.title),
      built: list(f, `${e.build}.built`, e.built, o.built),
    };
  });

  const en: Content = { ...base, places: withTable(base.places, base.log, 'en') };
  const ar: Content = { ...base, site, districts, residents, places: withTable(places, log, 'ar'), work, log };
  return { en, ar };
}

function isObject(v: unknown): v is Entry {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function asTr(v: unknown): Tr | undefined {
  return isObject(v) && typeof v.t === 'string' && typeof v.h === 'string' ? { t: v.t, h: v.h } : undefined;
}

// ------------------------------------------------------------------ the Blueprint Table

function withTable(places: Place[], log: LogEntry[], lang: Lang): Place[] {
  return places.map((p) => (p.id === TABLE_ID ? { ...p, pages: tablePages(log, lang) } : p));
}

/**
 * The construction log as the Blueprint Table shows it: page 1 lists every build, then one page
 * per build with what was built, newest first, at most 3 pages. A page that would run over the
 * length limit keeps the lines that fit and points to the directory for the rest.
 */
export function tablePages(log: readonly LogEntry[], lang: Lang): string[] {
  const room = limitsFor(lang).pageChars;
  const more = s(lang, 'table.more');
  const lines = log.map((e) =>
    s(lang, 'table.line', { n: num(e.build, lang), date: date(e.date, lang), title: e.title }),
  );
  const pages = [page(s(lang, 'table.heading'), lines, room, more, true)];
  for (const e of [...log].reverse().slice(0, 2)) {
    pages.push(page(s(lang, 'table.build', { n: num(e.build, lang) }), e.built, room, more, false));
  }
  return pages;
}

/** A heading and its lines, within room characters; newest keeps the last lines rather than the first. */
function page(head: string, lines: readonly string[], room: number, more: string, newest: boolean): string {
  const whole = [head, ...lines].join('\n');
  if (whole.length <= room) return whole;
  const kept: string[] = [];
  let used = head.length + 1 + more.length;
  for (const line of newest ? [...lines].reverse() : lines) {
    if (used + line.length + 1 > room) break;
    kept.push(line);
    used += line.length + 1;
  }
  if (newest) kept.reverse();
  return [head, ...kept, more].join('\n');
}
