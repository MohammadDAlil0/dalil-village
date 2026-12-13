// Turns the ASCII map and its legend into a world: ground, blockers, props, places,
// residents and the visitor's spawn. Pure (no browser APIs): the game and
// `npm run check` both use it.
import type { Content, LegendEntry, Place, Resident } from '../content/types.ts';
import {
  PROPS,
  SOLID_TERRAIN,
  STYLES,
  TERRAINS,
  TILE,
  styleCellSolid,
  type PropKind,
  type StyleDef,
  type TerrainKind,
} from './catalog.ts';

export interface PlacedProp {
  kind: PropKind;
  x: number;
  y: number;
}

export interface PlacedPlace {
  place: Place;
  def: StyleDef;
  /** Footprint top-left tile. */
  x: number;
  y: number;
}

export interface PlacedResident {
  resident: Resident;
  x: number;
  y: number;
}

/** Something the visitor can talk to or read: anchor in px, reach radius in px. */
export interface Interactable {
  kind: 'resident' | 'place';
  id: string;
  ax: number;
  ay: number;
  radius: number;
}

export interface World {
  width: number;
  height: number;
  terrain: TerrainKind[][];
  solid: boolean[][];
  props: PlacedProp[];
  places: PlacedPlace[];
  residents: PlacedResident[];
  spawn: { x: number; y: number };
  interactables: Interactable[];
  errors: string[];
}

const NEIGHBOURS = [
  [-1, -1], [0, -1], [1, -1],
  [-1, 0], [1, 0],
  [-1, 1], [0, 1], [1, 1],
] as const;

export function layoutWorld(content: Pick<Content, 'map' | 'legend' | 'places' | 'residents'>): World {
  const errors: string[] = [];
  const rows = content.map;
  const height = rows.length;
  const width = rows.reduce((m, r) => Math.max(m, r.length), 0);
  rows.forEach((r, i) => {
    if (r.length !== width) errors.push(`map row ${i + 1} has ${r.length} characters, expected ${width}`);
  });

  const cell = (x: number, y: number): string => rows[y]?.[x] ?? '';
  const entry = (ch: string): LegendEntry | undefined => content.legend[ch];

  // Unknown characters.
  const unknown = new Set<string>();
  for (const r of rows) for (const ch of r) if (!entry(ch)) unknown.add(ch);
  for (const ch of unknown) errors.push(`map character ${JSON.stringify(ch)} has no legend entry`);

  // Ground: terrain cells first, then infer the ground under everything else.
  const terrain: TerrainKind[][] = [];
  for (let y = 0; y < height; y++) {
    const line: TerrainKind[] = [];
    for (let x = 0; x < width; x++) {
      const e = entry(cell(x, y));
      line.push(e?.type === 'terrain' ? e.terrain : 'grass');
    }
    terrain.push(line);
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const e = entry(cell(x, y));
      if (!e || e.type === 'terrain') continue;
      if (e.on) {
        terrain[y]![x] = e.on;
        continue;
      }
      const counts = new Map<TerrainKind, number>();
      for (const [dx, dy] of NEIGHBOURS) {
        const n = entry(cell(x + dx, y + dy));
        if (n?.type === 'terrain' && !SOLID_TERRAIN.has(n.terrain)) {
          counts.set(n.terrain, (counts.get(n.terrain) ?? 0) + 1);
        }
      }
      let best: TerrainKind = 'grass';
      let bestCount = 0;
      for (const [t, c] of counts) if (c > bestCount) [best, bestCount] = [t, c];
      terrain[y]![x] = best;
    }
  }

  const solid: boolean[][] = terrain.map((line) => line.map((t) => SOLID_TERRAIN.has(t)));
  const props: PlacedProp[] = [];
  const residents: PlacedResident[] = [];
  const places: PlacedPlace[] = [];
  let spawn: { x: number; y: number } | null = null;

  const placeById = new Map(content.places.map((p) => [p.id, p]));
  const residentById = new Map(content.residents.map((r) => [r.id, r]));
  const seenPlaceChars = new Set<string>();
  const residentCells = new Map<string, number>();

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const ch = cell(x, y);
      const e = entry(ch);
      if (!e) continue;
      switch (e.type) {
        case 'terrain':
          if (!(TERRAINS as readonly string[]).includes(e.terrain)) {
            errors.push(`legend ${JSON.stringify(ch)}: unknown terrain "${e.terrain}"`);
          }
          break;
        case 'prop': {
          const def = PROPS[e.prop];
          if (!def) {
            errors.push(`legend ${JSON.stringify(ch)}: unknown prop "${e.prop}"`);
            break;
          }
          props.push({ kind: e.prop, x, y });
          if (def.solid) solid[y]![x] = true;
          break;
        }
        case 'resident': {
          const resident = residentById.get(e.id);
          if (!resident) {
            errors.push(`legend ${JSON.stringify(ch)}: unknown resident "${e.id}"`);
            break;
          }
          residentCells.set(e.id, (residentCells.get(e.id) ?? 0) + 1);
          residents.push({ resident, x, y });
          solid[y]![x] = true;
          break;
        }
        case 'spawn':
          if (spawn) errors.push(`the spawn character ${JSON.stringify(ch)} appears more than once`);
          spawn = { x, y };
          break;
        case 'place': {
          if (seenPlaceChars.has(ch)) break;
          seenPlaceChars.add(ch);
          const place = placeById.get(e.id);
          if (!place) {
            errors.push(`legend ${JSON.stringify(ch)}: unknown place "${e.id}"`);
            break;
          }
          const def: StyleDef | undefined = STYLES[place.style];
          if (!def) {
            errors.push(`place "${place.id}": unknown style "${place.style}"`);
            break;
          }
          // The character must fill exactly one w x h rectangle starting here.
          let count = 0;
          for (const r of rows) for (const c of r) if (c === ch) count++;
          let ok = count === def.w * def.h;
          for (let dy = 0; dy < def.h && ok; dy++) {
            for (let dx = 0; dx < def.w && ok; dx++) if (cell(x + dx, y + dy) !== ch) ok = false;
          }
          if (!ok) {
            errors.push(
              `place "${place.id}" (${JSON.stringify(ch)}) must fill one ${def.w} x ${def.h} rectangle ` +
                `(style "${place.style}"); found ${count} cells starting at column ${x + 1}, row ${y + 1}`,
            );
            break;
          }
          places.push({ place, def, x, y });
          for (let dy = 0; dy < def.h; dy++) {
            for (let dx = 0; dx < def.w; dx++) if (styleCellSolid(def, dx, dy)) solid[y + dy]![x + dx] = true;
          }
          break;
        }
      }
    }
  }

  for (const [id, n] of residentCells) if (n > 1) errors.push(`resident "${id}" appears ${n} times on the map`);
  for (const r of content.residents) if (!residentCells.has(r.id)) errors.push(`resident "${r.id}" is not on the map`);
  const placed = new Set(places.map((p) => p.place.id));
  for (const p of content.places) if (!placed.has(p.id)) errors.push(`place "${p.id}" is not on the map`);
  if (!spawn) {
    errors.push('the map has no spawn point');
    spawn = { x: 0, y: 0 };
  }

  // What the visitor can interact with, and from where.
  const interactables: Interactable[] = [];
  for (const r of residents) {
    interactables.push({ kind: 'resident', id: r.resident.id, ax: r.x * TILE + 8, ay: r.y * TILE + 8, radius: 22 });
  }
  for (const p of places) {
    const talks = !!p.place.work || (p.place.pages?.length ?? 0) > 0;
    if (!talks) continue;
    if (p.def.door !== null) {
      const fx = p.x + p.def.door;
      const fy = p.y + p.def.h;
      if (fy >= height || solid[fy]?.[fx]) {
        errors.push(`place "${p.place.id}": the tile in front of its door (column ${fx + 1}, row ${fy + 1}) must be walkable`);
      }
      interactables.push({ kind: 'place', id: p.place.id, ax: fx * TILE + 8, ay: fy * TILE + 6, radius: 14 });
    } else {
      interactables.push({
        kind: 'place',
        id: p.place.id,
        ax: (p.x + p.def.w / 2) * TILE,
        ay: (p.y + p.def.h / 2) * TILE,
        radius: Math.max(p.def.w, p.def.h) * 8 + 14,
      });
    }
  }

  // Everything that talks must be reachable on foot from the spawn.
  const reach = reachable(solid, spawn, width, height);
  const near = (tx: number, ty: number) => reach[ty]?.[tx] === true;
  for (const r of residents) {
    if (![[0, -1], [0, 1], [-1, 0], [1, 0]].some(([dx, dy]) => near(r.x + dx!, r.y + dy!))) {
      errors.push(`resident "${r.resident.id}" cannot be reached on foot from the spawn`);
    }
  }
  for (const p of places) {
    const talks = !!p.place.work || (p.place.pages?.length ?? 0) > 0;
    if (!talks) continue;
    let ok = false;
    if (p.def.door !== null) ok = near(p.x + p.def.door, p.y + p.def.h);
    else {
      for (let dx = -1; dx <= p.def.w && !ok; dx++) {
        for (let dy = -1; dy <= p.def.h && !ok; dy++) {
          const edge = dx === -1 || dy === -1 || dx === p.def.w || dy === p.def.h;
          const inside = dx >= 0 && dy >= 0 && dx < p.def.w && dy < p.def.h;
          if ((edge || (inside && !styleCellSolid(p.def, dx, dy))) && near(p.x + dx, p.y + dy)) ok = true;
        }
      }
    }
    if (!ok) errors.push(`place "${p.place.id}" cannot be reached on foot from the spawn`);
  }

  return { width, height, terrain, solid, props, places, residents, spawn, interactables, errors };
}

function reachable(solid: boolean[][], from: { x: number; y: number }, w: number, h: number): boolean[][] {
  const seen = solid.map((line) => line.map(() => false));
  const queue: [number, number][] = [[from.x, from.y]];
  seen[from.y]![from.x] = true;
  while (queue.length) {
    const [x, y] = queue.shift()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen[ny]![nx] || solid[ny]![nx]) continue;
      seen[ny]![nx] = true;
      queue.push([nx, ny]);
    }
  }
  return seen;
}
