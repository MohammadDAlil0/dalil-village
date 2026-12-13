// `npm run check`: validates everything in src/content/ and the pixel art.
// Runs in plain Node (type stripping), no build step. CI runs it before every deploy.
// `node scripts/check.ts --content-only` skips the art (and the character-key check).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Content } from '../src/content/types.ts';
import { validateContent } from '../src/content/validate.ts';
import { parseMap } from '../src/content/parse.ts';
import { checkSprite } from '../src/art/draw.ts';
import { FONT } from '../src/art/font.ts';
import { PROPS, STYLES, TILE } from '../src/world/catalog.ts';
import { layoutWorld } from '../src/world/layout.ts';
import { SPEED } from '../src/game/movement.ts';

const contentOnly = process.argv.includes('--content-only');
const dir = fileURLToPath(new URL('../src/content/', import.meta.url));
const json = (name: string): unknown => JSON.parse(readFileSync(dir + name, 'utf8'));

const content = {
  site: json('site.json'),
  map: parseMap(readFileSync(dir + 'map.txt', 'utf8')),
  legend: json('legend.json'),
  districts: json('districts.json'),
  residents: json('residents.json'),
  places: json('places.json'),
  work: json('work.json'),
  log: json('log.json'),
} as Content;

const errors: string[] = [];

if (contentOnly) {
  const sprites = content.residents.map((r) => r.sprite);
  errors.push(...validateContent(content, sprites));
} else {
  const { CHARACTERS, VISITOR } = await import('../src/art/characters.ts');
  const { PROP_ART } = await import('../src/art/props.ts');
  const { PLACE_ART } = await import('../src/art/places.ts');
  await import('../src/art/terrain.ts');

  errors.push(...validateContent(content, Object.keys(CHARACTERS)));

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

if (errors.length) {
  console.error(`npm run check: ${errors.length} problem(s)\n`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
// Walking distances, for the brief's "end to end in about 30-40 s" (4-way steps along walkable tiles).
const world = layoutWorld(content);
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

console.log(
  `npm run check: ok${contentOnly ? ' (content only)' : ''} · map ${content.map[0]?.length} x ${content.map.length} · ` +
    `${content.residents.length} residents · ${content.places.length} places · ${content.work.length} case studies`,
);
console.log(
  `walking: start to farthest point ${a.d} tiles (~${seconds(a.d)} s) · longest walk end to end ${b.d} tiles (~${seconds(b.d)} s)`,
);
