// All village content, loaded from the data files in this folder.
// Edit the JSON and map.txt, never this file, to change what residents say.
import site from './site.json';
import legend from './legend.json';
import districts from './districts.json';
import residents from './residents.json';
import places from './places.json';
import work from './work.json';
import log from './log.json';
import mapText from './map.txt?raw';
import type { Content, Link } from './types.ts';
import { parseMap } from './parse.ts';
import { workHref } from './links.ts';
import { STATUS } from '../world/catalog.ts';

export const CONTENT = {
  site,
  map: parseMap(mapText),
  legend,
  districts,
  residents,
  places,
  work,
  log,
} as unknown as Content;

/** What a dialog shows: who is speaking, the pages, and the choices after the last page. */
export interface DialogScript {
  speaker: string;
  role?: string;
  status?: { label: string; color: string };
  pages: string[];
  links: Link[];
}

const residentById = new Map(CONTENT.residents.map((r) => [r.id, r]));
const placeById = new Map(CONTENT.places.map((p) => [p.id, p]));
const workBySlug = new Map(CONTENT.work.map((w) => [w.slug, w]));

export function scriptFor(kind: 'resident' | 'place', id: string): DialogScript | null {
  if (kind === 'resident') {
    const r = residentById.get(id);
    return r ? { speaker: r.name, role: r.role, pages: r.pages, links: r.links ?? [] } : null;
  }
  const p = placeById.get(id);
  if (!p) return null;
  if (p.work) {
    const w = workBySlug.get(p.work);
    if (!w) return null;
    const status = STATUS[w.status];
    return {
      speaker: w.title,
      role: `No. ${w.order} · ${status.label} · ${w.period}`,
      status: { label: status.label, color: status.color },
      pages: [w.summary, w.flavor],
      links: [{ label: 'Open case study', href: workHref(w.slug) }],
    };
  }
  return { speaker: p.name, pages: p.pages ?? [], links: p.links ?? [] };
}

/** The short label in the "E" prompt. */
export function promptFor(kind: 'resident' | 'place', id: string): string {
  if (kind === 'resident') {
    const r = residentById.get(id);
    return r ? `Talk to ${r.name}` : '';
  }
  const p = placeById.get(id);
  if (!p) return '';
  if (p.work) {
    const w = workBySlug.get(p.work);
    return w ? `No. ${w.order} · ${w.title}` : p.name;
  }
  return p.name;
}

export function statusFor(placeId: string): { label: string; color: string } | null {
  const p = placeById.get(placeId);
  const w = p?.work ? workBySlug.get(p.work) : undefined;
  return w ? STATUS[w.status] : null;
}
