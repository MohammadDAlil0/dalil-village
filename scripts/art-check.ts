// Checks one art module on its own: `node scripts/art-check.ts characters|props|places|terrain`.
// (`npm run check` checks everything together.)
import { checkSprite } from '../src/art/draw.ts';
import { PROPS, STYLES } from '../src/world/catalog.ts';

const which = process.argv[2];
const errors: string[] = [];

if (which === 'characters') {
  const { CHARACTERS, VISITOR } = await import('../src/art/characters.ts');
  for (const [key, s] of Object.entries(CHARACTERS)) {
    errors.push(...checkSprite(`characters.${key}`, s));
    if (s.w !== 16 || s.h !== 24) errors.push(`characters.${key}: frames must be 16 x 24`);
    for (const f of s.idle.frames) if (!(f in s.frames)) errors.push(`characters.${key}.idle: no frame "${f}"`);
  }
  errors.push(...checkSprite('visitor', VISITOR));
  for (const f of ['down0', 'down1', 'down2', 'up0', 'up1', 'up2', 'side0', 'side1', 'side2']) {
    if (!(f in VISITOR.frames)) errors.push(`visitor: missing frame "${f}"`);
  }
  console.log(`characters: ${Object.keys(CHARACTERS).join(', ')}`);
} else if (which === 'props') {
  const { PROP_ART } = await import('../src/art/props.ts');
  for (const [kind, def] of Object.entries(PROPS)) {
    const art = PROP_ART[kind as keyof typeof PROPS];
    if (!art) {
      errors.push(`props: no art for "${kind}"`);
      continue;
    }
    errors.push(...checkSprite(`props.${kind}`, art));
    if (!('a' in art.frames)) errors.push(`props.${kind}: needs a frame "a"`);
    if (art.w !== def.w || art.h !== def.h) errors.push(`props.${kind}: art is ${art.w} x ${art.h}, catalog says ${def.w} x ${def.h}`);
  }
} else if (which === 'places') {
  const { PLACE_ART } = await import('../src/art/places.ts');
  for (const style of Object.keys(STYLES)) {
    const art = PLACE_ART[style as keyof typeof STYLES];
    if (!art) errors.push(`places: no art for style "${style}"`);
    else if (typeof art.paint !== 'function' || !Array.isArray(art.lights)) errors.push(`places.${style}: needs paint() and lights`);
  }
} else if (which === 'terrain') {
  const { paintTerrain } = await import('../src/art/terrain.ts');
  if (typeof paintTerrain !== 'function') errors.push('terrain: export paintTerrain');
} else {
  console.error('usage: node scripts/art-check.ts characters|props|places|terrain');
  process.exit(2);
}

if (errors.length) {
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(`${which}: ok`);
