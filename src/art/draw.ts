// Small drawing helpers shared by every painter. Pixel-precise only: integer
// coordinates, solid colours, no anti-aliasing.
import type { PixelSprite } from './types.ts';

/** Fills a w x h block of pixels. */
export function rect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** Sets one pixel. */
export function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

/** Draws one frame of a PixelSprite with its top-left corner at (x, y). */
export function stamp(
  ctx: CanvasRenderingContext2D,
  sprite: PixelSprite,
  frame: string,
  x: number,
  y: number,
  flipX = false,
): void {
  const rows = sprite.frames[frame];
  if (!rows) throw new Error(`stamp: unknown frame "${frame}"`);
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r]!;
    for (let c = 0; c < row.length; c++) {
      const ch = row[c]!;
      if (ch === '.' || ch === ' ') continue;
      const color = sprite.palette[ch];
      if (!color) throw new Error(`stamp: no palette entry for "${ch}"`);
      px(ctx, x + (flipX ? row.length - 1 - c : c), y + r, color);
    }
  }
}

/** A small deterministic random generator, so the art is the same on every visit. */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

/** A stable hash of tile coordinates, for per-tile variation without state. */
export function hash2(x: number, y: number, seed = 0): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Checks a PixelSprite: every frame has h rows of w characters, all in the palette. */
export function checkSprite(name: string, sprite: PixelSprite): string[] {
  const errors: string[] = [];
  for (const [frame, rows] of Object.entries(sprite.frames)) {
    if (rows.length !== sprite.h) errors.push(`${name}.${frame}: ${rows.length} rows, expected ${sprite.h}`);
    rows.forEach((row, i) => {
      if (row.length !== sprite.w) errors.push(`${name}.${frame} row ${i}: ${row.length} chars, expected ${sprite.w}`);
      for (const ch of row) {
        if (ch !== '.' && ch !== ' ' && !(ch in sprite.palette)) {
          errors.push(`${name}.${frame} row ${i}: "${ch}" is not in the palette`);
        }
      }
    });
  }
  return errors;
}
