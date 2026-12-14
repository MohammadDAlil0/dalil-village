// Types for everything in src/content/. The JSON files are checked against these
// rules by src/content/validate.ts (`npm run check`, which CI runs before every deploy).
import type { PropKind, StatusId, StyleId, TerrainKind } from '../world/catalog.ts';

/** A choice shown after a dialog's last page. It opens in a new tab, only when chosen. */
export interface Link {
  label: string;
  href: string;
}

/** One map character. Every character used in map.txt needs exactly one entry. */
export type LegendEntry =
  | { type: 'terrain'; terrain: TerrainKind; note?: string }
  | { type: 'prop'; prop: PropKind; on?: TerrainKind; note?: string }
  | { type: 'place'; id: string; on?: TerrainKind; note?: string }
  | { type: 'resident'; id: string; on?: TerrainKind; note?: string }
  | { type: 'spawn'; on?: TerrainKind; note?: string };

export type Legend = Record<string, LegendEntry>;

export interface District {
  id: string;
  name: string;
  /** One sentence for the directory page and the "Where is...?" list. */
  blurb: string;
}

export interface Resident {
  id: string;
  name: string;
  /**
   * Arabic only (src/content/ar/residents.json): the name after a preposition, where Arabic
   * declines it, as in «تحدّث مع أبي زهر» for أبو زهر. The "Talk to" prompt uses it; without it, name.
   */
  nameGen?: string;
  /** A few words: "Mohammad's personality", "the lookout". */
  role: string;
  /** Key of a character in src/art/characters.ts. */
  sprite: string;
  district: string;
  /** 1 to 3 pages, each a few short lines (at most 300 characters). Mostly first person. */
  pages: string[];
  links?: Link[];
  /** Which way the resident faces when idle; residents face the visitor while talking. Default 'down'. */
  facing?: 'down' | 'left' | 'right';
}

export interface Place {
  id: string;
  name: string;
  style: StyleId;
  district: string;
  /** For Work Street buildings: the slug of a case study in work.json. Its dialog is built from that entry. */
  work?: string;
  /**
   * Dialog for signs, doors and monuments (1 to 3 pages). Places without pages are scenery.
   * The Blueprint Table keeps "pages": [] here: its pages are written from log.json (load.ts).
   */
  pages?: string[];
  links?: Link[];
}

export interface Work {
  /** The case study's URL slug: https://mohammaddalil0.github.io/work/<slug>/ */
  slug: string;
  /** Position on the portfolio (1 = first). */
  order: number;
  /** The case study's exact title. */
  title: string;
  status: StatusId;
  period: string;
  /** One or two sentences, from the public case study, without naming the employer. */
  summary: string;
  /** One playful line about the building, true to the work. */
  flavor: string;
}

export interface LogEntry {
  /** The build's number: 1, 2, 3 and so on. */
  build: number;
  /** ISO date, e.g. 2026-12-13. */
  date: string;
  title: string;
  /** What was built, one short line each. */
  built: string[];
}

export interface Site {
  name: string;
  tagline: string;
  /** One line on what this is, for the title card and the page description. */
  about: string;
}

export interface Content {
  site: Site;
  map: string[];
  legend: Legend;
  districts: District[];
  residents: Resident[];
  places: Place[];
  work: Work[];
  log: LogEntry[];
}
