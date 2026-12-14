// The catalog: every kind of ground, prop and place style the village knows about.
// Pure data, no browser or Phaser APIs, so `npm run check` can import it in Node.
//
// Sizes: one tile is 16 x 16 px. A place's footprint is w x h tiles. Its art is
// (w * 16) px wide and (h * 16 + overhang) px tall: the overhang is drawn above the
// footprint (roofs, arches, tree tops) and the visitor can walk behind it.

export const TILE = 16;

export const TERRAINS = ['grass', 'flowers', 'road', 'plaza', 'water', 'bridge', 'hedge', 'fence', 'sand'] as const;
export type TerrainKind = (typeof TERRAINS)[number];

/** Ground that blocks the visitor. */
export const SOLID_TERRAIN: ReadonlySet<TerrainKind> = new Set<TerrainKind>(['water', 'hedge', 'fence']);

export interface PropDef {
  /** Blocks the visitor. */
  solid: boolean;
  /** Art size in px. The art's bottom edge sits on the tile's bottom edge, centred on the tile. */
  w: number;
  h: number;
  /** A light source at this offset from the art's top-left corner, if any. */
  light?: { x: number; y: number; radius: number; color: LightColor };
}

export type LightColor = 'teal' | 'warm' | 'green' | 'amber' | 'white';

export const PROPS = {
  lamp: { solid: true, w: 16, h: 32, light: { x: 8, y: 6, radius: 44, color: 'teal' } },
  bench: { solid: true, w: 16, h: 16 },
  barrel: { solid: true, w: 16, h: 16 },
  crate: { solid: true, w: 16, h: 16 },
  flowerbed: { solid: true, w: 16, h: 16 },
  bush: { solid: true, w: 16, h: 16 },
  rock: { solid: true, w: 16, h: 16 },
  mailbox: { solid: true, w: 16, h: 24 },
  well: { solid: true, w: 16, h: 24 },
  tree: { solid: true, w: 32, h: 40 },
  pine: { solid: true, w: 24, h: 40 },
  stump: { solid: true, w: 16, h: 16 },
  lantern: { solid: true, w: 16, h: 24, light: { x: 8, y: 9, radius: 30, color: 'warm' } },
} as const satisfies Record<string, PropDef>;
export type PropKind = keyof typeof PROPS;

export interface StyleDef {
  /** Footprint in tiles. */
  w: number;
  h: number;
  /** Px of art drawn above the footprint. */
  overhang: number;
  /** Door column (0-based) on the footprint's bottom row, or null for no door. */
  door: number | null;
  /** Optional mask, one string per footprint row: '#' blocks, '.' is walkable. Default: all blocking. */
  solid?: readonly string[];
  /** Animation frames painted side by side (default 1) and ms per frame. */
  frames?: number;
  frameMs?: number;
}

export const STYLES = {
  // Work Street: one building per case study.
  library: { w: 5, h: 4, overhang: 16, door: 2 },
  studio: { w: 5, h: 4, overhang: 16, door: 2 },
  'bridge-house': { w: 5, h: 4, overhang: 16, door: 2 },
  'power-plant': { w: 5, h: 4, overhang: 24, door: 2, frames: 2, frameMs: 700 },
  'water-tower': { w: 5, h: 4, overhang: 32, door: 2, frames: 2, frameMs: 600 },
  'mirror-shop': { w: 5, h: 4, overhang: 16, door: 2 },
  'market-stall': { w: 5, h: 4, overhang: 16, door: 2 },
  // Homes and the crew.
  house: { w: 5, h: 4, overhang: 16, door: 2 },
  workshop: { w: 6, h: 4, overhang: 16, door: 2 },
  'reading-room': { w: 5, h: 4, overhang: 16, door: 2 },
  locksmith: { w: 4, h: 4, overhang: 16, door: 1 },
  archive: { w: 5, h: 4, overhang: 16, door: 2 },
  watchtower: { w: 3, h: 3, overhang: 40, door: null },
  // Structures.
  gate: { w: 5, h: 1, overhang: 40, door: null, solid: ['#...#'] },
  fountain: { w: 3, h: 3, overhang: 8, door: null, frames: 3, frameMs: 260 },
  monument: { w: 2, h: 2, overhang: 24, door: null },
  'retired-bench': { w: 4, h: 1, overhang: 14, door: null },
  'blueprint-table': { w: 2, h: 1, overhang: 8, door: null },
  signpost: { w: 1, h: 1, overhang: 12, door: null },
  noticeboard: { w: 2, h: 1, overhang: 18, door: null },
} as const satisfies Record<string, StyleDef>;
export type StyleId = keyof typeof STYLES;

export function styleDef(id: StyleId): StyleDef {
  return STYLES[id];
}

/** True if the footprint cell (cx, cy) of a style blocks the visitor. */
export function styleCellSolid(def: StyleDef, cx: number, cy: number): boolean {
  if (!def.solid) return true;
  const row = def.solid[cy];
  return row ? row[cx] === '#' : true;
}

/** Where a case study stands: the colour of its sign's light. The words are in src/i18n/strings.ts (status.*). */
export const STATUS = {
  shipped: { color: '#4ade80' },
  'ab-test': { color: '#fbbf24' },
  scheduled: { color: '#2dd4bf' },
} as const;
export type StatusId = keyof typeof STATUS;

/** The only places a link may point to. Checked by `npm run check`. */
export const PORTFOLIO = 'https://mohammaddalil0.github.io/';
export const GITHUB_PROFILE = 'https://github.com/MohammadDAlil0';
export const ICPC_PROFILE = 'https://icpc.global/ICPCID/77OSMHNRBT7A';
export const PORTFOLIO_ANCHORS = ['about', 'work', 'timeline', 'skills', 'contact'] as const;
