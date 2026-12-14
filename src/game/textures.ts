// Turns the code-made art into Phaser textures at boot. No image files are loaded.
import type Phaser from 'phaser';
import type { PixelSprite } from '../art/types.ts';
import { stamp } from '../art/draw.ts';
import { CHARACTERS, VISITOR } from '../art/characters.ts';
import { PROP_ART } from '../art/props.ts';
import { PLACE_ART } from '../art/places.ts';
import { paintTerrain } from '../art/terrain.ts';
import { STYLES, TILE, type StyleId, type TerrainKind } from '../world/catalog.ts';
import type { Lang } from '../i18n/lang.ts';

export const TERRAIN_FRAMES = 3;

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

/** A sprite sheet with one named frame per PixelSprite frame. */
function addSprite(scene: Phaser.Scene, key: string, sprite: PixelSprite): void {
  const names = Object.keys(sprite.frames);
  const [c, ctx] = makeCanvas(sprite.w * names.length, sprite.h);
  names.forEach((n, i) => stamp(ctx, sprite, n, i * sprite.w, 0));
  const tex = scene.textures.addCanvas(key, c)!;
  names.forEach((n, i) => tex.add(n, 0, i * sprite.w, 0, sprite.w, sprite.h));
}

/** A place style's frames side by side, as a texture with the frames "0", "1"... */
function addPlace(scene: Phaser.Scene, key: string, style: StyleId, paint: (ctx: CanvasRenderingContext2D, frame: number) => void): void {
  const def = STYLES[style];
  const frames = 'frames' in def ? def.frames : 1;
  const fw = def.w * TILE;
  const fh = def.h * TILE + def.overhang;
  const [c, ctx] = makeCanvas(fw * frames, fh);
  for (let f = 0; f < frames; f++) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(f * fw, 0, fw, fh);
    ctx.clip();
    paint(ctx, f);
    ctx.restore();
  }
  const tex = scene.textures.addCanvas(key, c)!;
  for (let f = 0; f < frames; f++) tex.add(String(f), 0, f * fw, 0, fw, fh);
}

/** The texture of a place style in one language: lettered places (the gate) have an Arabic one. */
export function placeKey(style: StyleId, lang: Lang): string {
  return lang === 'ar' && PLACE_ART[style].paintAr ? `place:${style}:ar` : `place:${style}`;
}

export function buildTextures(scene: Phaser.Scene, terrain: TerrainKind[][]): void {
  addSprite(scene, 'visitor', VISITOR);
  for (const [key, art] of Object.entries(CHARACTERS)) addSprite(scene, `char:${key}`, art);
  for (const [kind, art] of Object.entries(PROP_ART)) addSprite(scene, `prop:${kind}`, art);

  for (const style of Object.keys(STYLES) as StyleId[]) {
    const art = PLACE_ART[style];
    addPlace(scene, `place:${style}`, style, (ctx, f) => art.paint(ctx, f));
    // Both languages are baked now, so switching only swaps the texture.
    const ar = art.paintAr;
    if (ar) addPlace(scene, placeKey(style, 'ar'), style, (ctx, f) => ar.call(art, ctx, f));
  }

  const w = (terrain[0]?.length ?? 0) * TILE;
  const h = terrain.length * TILE;
  for (let f = 0; f < TERRAIN_FRAMES; f++) {
    const [c, ctx] = makeCanvas(w, h);
    paintTerrain(ctx, terrain, f);
    scene.textures.addCanvas(`terrain:${f}`, c);
  }

  // A soft round glow for lights (tinted per colour), and a dot for fireflies and status lamps.
  {
    const size = 64;
    const [c, ctx] = makeCanvas(size, size);
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.15)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    scene.textures.addCanvas('glow', c)?.setSmoothPixelArt(false);
  }
  {
    const [c, ctx] = makeCanvas(3, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillRect(0, 1, 3, 1);
    ctx.fillRect(1, 0, 1, 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(1, 1, 1, 1);
    scene.textures.addCanvas('dot', c);
  }
}
