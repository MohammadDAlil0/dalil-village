// All village content in both languages, from the data files in this folder (English) and in
// ar/ (the Arabic overlays). Edit those files, never this one, to change what residents say.
// Both languages are bundled here; neither is loaded later.
import type { Content, Link, Place, Resident, Work } from './types.ts';
import { num, type Lang } from '../i18n/lang.ts';
import { s } from '../i18n/strings.ts';
import { assemble, type ContentFile } from './load.ts';
import { workHref } from './links.ts';
import { STATUS, type StatusId } from '../world/catalog.ts';

// CONTENT_FILES (load.ts), listed again because import.meta.glob takes only literals; npm run check
// compares the two lists. Only listed files are bundled: a stray draft in this folder never ships.
const files = import.meta.glob(
  [
    './site.json',
    './legend.json',
    './districts.json',
    './residents.json',
    './places.json',
    './work.json',
    './log.json',
    './map.txt',
    './ar/site.json',
    './ar/districts.json',
    './ar/residents.json',
    './ar/places.json',
    './ar/work.json',
    './ar/log.json',
  ],
  { eager: true, query: '?raw', import: 'default' },
);

const BY_LANG = assemble((file: ContentFile) => {
  const text = files[`./${file}`];
  if (text === undefined) throw new Error(`Dalil Village content: ${file} is missing`);
  return text;
});

/** The English content. The map, ids and places are the same in both languages. */
export const CONTENT: Content = BY_LANG.en;

/** The content in one language: Arabic is the English with every translated field replaced. */
export function contentFor(lang: Lang): Content {
  return BY_LANG[lang];
}

/** What a dialog shows: who is speaking, the pages, and the choices after the last page. */
export interface DialogScript {
  speaker: string;
  role?: string;
  status?: { label: string; color: string };
  pages: string[];
  links: Link[];
}

interface Lookup {
  residents: Map<string, Resident>;
  places: Map<string, Place>;
  work: Map<string, Work>;
}
const lookup = (c: Content): Lookup => ({
  residents: new Map(c.residents.map((r) => [r.id, r])),
  places: new Map(c.places.map((p) => [p.id, p])),
  work: new Map(c.work.map((w) => [w.slug, w])),
});
const LOOKUP: Record<Lang, Lookup> = { en: lookup(BY_LANG.en), ar: lookup(BY_LANG.ar) };

/** A case study's status, in words and as its light's colour. */
export function status(id: StatusId, lang: Lang): { label: string; color: string } {
  return { label: s(lang, `status.${id}`), color: STATUS[id].color };
}

export function scriptFor(kind: 'resident' | 'place', id: string, lang: Lang): DialogScript | null {
  const { residents, places, work } = LOOKUP[lang];
  if (kind === 'resident') {
    const r = residents.get(id);
    return r ? { speaker: r.name, role: r.role, pages: r.pages, links: r.links ?? [] } : null;
  }
  const p = places.get(id);
  if (!p) return null;
  if (p.work) {
    const w = work.get(p.work);
    if (!w) return null;
    const st = status(w.status, lang);
    return {
      speaker: w.title,
      role: s(lang, 'work.role', { n: num(w.order, lang), status: st.label, period: w.period }),
      status: st,
      pages: [w.summary, w.flavor],
      links: [{ label: s(lang, 'work.open'), href: workHref(w.slug) }],
    };
  }
  return { speaker: p.name, pages: p.pages ?? [], links: p.links ?? [] };
}

/** The short label in the "E" prompt. "Talk to" takes the name as Arabic says it after a preposition (nameGen). */
export function promptFor(kind: 'resident' | 'place', id: string, lang: Lang): string {
  const { residents, places, work } = LOOKUP[lang];
  if (kind === 'resident') {
    const r = residents.get(id);
    return r ? s(lang, 'prompt.talk', { name: r.nameGen ?? r.name }) : '';
  }
  const p = places.get(id);
  if (!p) return '';
  const w = p.work ? work.get(p.work) : undefined;
  return w ? s(lang, 'prompt.work', { n: num(w.order, lang), title: w.title }) : p.name;
}

/** The name "Where is…?" and the guide's notices use: a resident's name, a case study's title, or a place's name. */
export function nameFor(kind: 'resident' | 'place', id: string, lang: Lang): string {
  const { residents, places, work } = LOOKUP[lang];
  if (kind === 'resident') return residents.get(id)?.name ?? '';
  const p = places.get(id);
  if (!p) return '';
  return (p.work ? work.get(p.work)?.title : undefined) ?? p.name;
}

export function statusFor(placeId: string, lang: Lang): { label: string; color: string } | null {
  const { places, work } = LOOKUP[lang];
  const p = places.get(placeId);
  const w = p?.work ? work.get(p.work) : undefined;
  return w ? status(w.status, lang) : null;
}
