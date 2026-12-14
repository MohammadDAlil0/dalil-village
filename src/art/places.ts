// Art for every place style: Work Street's seven case-study buildings, the crew's
// homes and the village's structures. Everything is painted in code with
// pixel-precise rects and small decals: light from the top-left, 1 px darker
// outlines, dusk colours, and bright lit windows and lamps (the game darkens the
// world at night and adds a glow at every light listed here).
//
// Each painter works in one frame's local coordinates; `framed` shifts it to the
// frame's slot. Footprint rows are the bottom h * 16 px, the overhang sits above.
import type { StyleId } from '../world/catalog.ts';
import type { ArtLight, PixelSprite, PlaceArt } from './types.ts';
import { hash2, px, rect, rng, stamp } from './draw.ts';
import { drawText, textWidth } from './font.ts';
import { drawWordmark, WORDMARK } from './wordmark.ts';
import { P } from './palette.ts';

type Ctx = CanvasRenderingContext2D;
type Span = readonly [number, number];
type Painter = (ctx: Ctx, frame: number) => void;

// ------------------------------------------------------------------ tones

/** One material in five tones: outline, dark, mid, light, highlight. */
interface Tone {
  o: string;
  d: string;
  m: string;
  l: string;
  h: string;
}
const tone = (o: string, d: string, m: string, l: string, h: string): Tone => ({ o, d, m, l, h });

const WOOD = tone('#1b140f', P.wood1, P.wood2, P.wood3, P.wood4);
const DARKWOOD = tone('#120d0a', P.wood0, P.wood1, P.wood2, P.wood3);
const SHINGLE = tone('#1a120c', '#4a3526', '#5e4432', '#735540', '#8a6a50');
const STONE = tone('#16181d', P.stone1, P.stone2, P.stone3, P.stone4);
const PALE = tone('#22252c', P.stone2, P.stone3, P.stone4, '#878e9c');
const PLASTER = tone('#2b2620', P.plaster0, P.plaster1, P.plaster2, P.plaster3);
const SLATE = tone('#0e121b', P.slate0, P.slate1, P.slate2, '#46597c');
const CLAY = tone('#2a1411', P.clay0, P.clay1, P.clay2, '#ad6450');
const TEAL = tone('#0a1d1b', P.teal0, P.teal1, P.teal2, '#33968a');
const COPPER = tone('#0c1d1a', '#2a5c53', '#346e63', '#3f8275', '#539a8b');
const MOSS = tone('#0e1c14', P.moss0, P.moss1, '#3a6349', '#4b7a5a');
const PLUM = tone('#1a1220', '#3a2a48', '#4a375c', '#5c4670', '#735b8c');
const THATCH = tone('#241b0e', '#54421f', '#6b5629', '#846c34', '#9e8441');
const SIDING = tone('#1c2129', '#4a5563', '#5b6878', '#6d7b8c', '#8696a8');
const SAGE = tone('#141d17', '#3c5245', '#4a6354', '#587464', '#6a8877');
const METAL = tone('#111318', '#2f343d', '#3c424d', '#4c535f', '#666e7c');
const GOLD = tone('#3d2a0c', '#a8781c', '#d29e32', '#f0c75a', '#fff0a8');
const SILVER = tone('#23262d', '#7d8592', '#a2a9b5', '#c8ced8', '#eef2f7');
const LEAF = tone('#0c1f17', P.leaf1, P.leaf2, P.leaf3, P.leaf4);
const BRICK = { mortar: '#3a2b27', a: '#6e3a2f', b: '#7d4536', c: '#8a5140', hi: '#a0624f' };
const BOOKS = ['#a84848', '#4369a8', '#43896a', '#c49a42', '#7656a0', '#2f9082', '#b56c3c', '#5f84a8'];
const PAPER = '#ece3cf';
const SHADOW = '#0b0c0f80';
const SHADOW_SOFT = '#0b0c0f40';

const warm = (x: number, y: number, radius = 20): ArtLight => ({ x, y, radius, color: 'warm' });

// ------------------------------------------------------------------ primitives

function hl(ctx: Ctx, x: number, y: number, w: number, c: string): void {
  rect(ctx, x, y, w, 1, c);
}
function vl(ctx: Ctx, x: number, y: number, h: number, c: string): void {
  rect(ctx, x, y, 1, h, c);
}
/** A filled rectangle with a 1 px edge. */
function box(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string, edge: string): void {
  rect(ctx, x, y, w, h, edge);
  if (w > 2 && h > 2) rect(ctx, x + 1, y + 1, w - 2, h - 2, fill);
}
/** A 1 px line (Bresenham). */
function line(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, c: string): void {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    px(ctx, x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

// Shapes are lists of [left, right) spans, one per row.
function full(w: number, h: number): Span[] {
  return Array.from({ length: h }, (): Span => [0, w]);
}
function roundTop(w: number, h: number): Span[] {
  const r = w / 2;
  return Array.from({ length: h }, (_, i): Span => {
    if (i >= r) return [0, w];
    const dy = r - i - 0.5;
    const l = Math.round(r - Math.sqrt(Math.max(0, r * r - dy * dy)));
    return [l, w - l];
  });
}
function oval(w: number, h: number): Span[] {
  const rx = w / 2;
  const ry = h / 2;
  return Array.from({ length: h }, (_, i): Span => {
    const dy = (ry - i - 0.5) / ry;
    const l = Math.round(rx - rx * Math.sqrt(Math.max(0, 1 - dy * dy)));
    return [l, w - l];
  });
}
/** Calls `color` for every pixel of a shape; `edge` is true on its 1 px rim. */
function paintIn(
  ctx: Ctx,
  x: number,
  y: number,
  s: readonly Span[],
  color: (cx: number, cy: number, edge: boolean) => string | null,
): void {
  const inside = (cx: number, cy: number): boolean => {
    const r = s[cy];
    return !!r && cx >= r[0] && cx < r[1];
  };
  for (let cy = 0; cy < s.length; cy++) {
    const [l, r] = s[cy]!;
    for (let cx = l; cx < r; cx++) {
      const edge = !inside(cx - 1, cy) || !inside(cx + 1, cy) || !inside(cx, cy - 1) || !inside(cx, cy + 1);
      const c = color(cx, cy, edge);
      if (c) px(ctx, x + cx, y + cy, c);
    }
  }
}
function shape(ctx: Ctx, x: number, y: number, s: readonly Span[], fill: string, edge?: string): void {
  paintIn(ctx, x, y, s, (_cx, _cy, e) => (e && edge ? edge : fill));
}
/** A ball or blob lit from the top-left. */
function ball(ctx: Ctx, x: number, y: number, w: number, h: number, t: Tone): void {
  paintIn(ctx, x, y, oval(w, h), (cx, cy, e) => {
    if (e) return t.o;
    const d = cx / w + cy / h;
    return d < 0.55 ? t.l : d > 1.25 ? t.d : t.m;
  });
  px(ctx, x + Math.floor(w / 3), y + Math.floor(h / 3), t.h);
}

/** Mixes two '#rrggbb' colours: t = 0 gives a, t = 1 gives b. */
function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1, 7), 16);
  const pb = parseInt(b.slice(1, 7), 16);
  const ch = (shift: number): string => {
    const x = (pa >> shift) & 255;
    const y = (pb >> shift) & 255;
    return Math.round(x + (y - x) * t)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}

/** Leafy clumps: a union of circles, outlined, lit from the top-left, with leaf texture. */
function foliage(ctx: Ctx, x: number, y: number, circles: readonly (readonly [number, number, number])[], seed: number, dots?: string): void {
  const inside = (px0: number, py0: number): boolean =>
    circles.some(([cx, cy, r]) => (px0 + 0.5 - cx) ** 2 + (py0 + 0.5 - cy) ** 2 <= r * r);
  let x1 = 0;
  let y1 = 0;
  for (const [cx, cy, r] of circles) {
    x1 = Math.max(x1, Math.ceil(cx + r));
    y1 = Math.max(y1, Math.ceil(cy + r));
  }
  for (let j = 0; j < y1; j++) {
    for (let i = 0; i < x1; i++) {
      if (!inside(i, j)) continue;
      const edge = !inside(i - 1, j) || !inside(i + 1, j) || !inside(i, j - 1) || !inside(i, j + 1);
      if (edge) {
        px(ctx, x + i, y + j, LEAF.o);
        continue;
      }
      const v = hash2(x + i, y + j, seed);
      const lit = (i + j) / (x1 + y1);
      let c: string = lit < 0.38 ? P.leaf3 : lit > 0.62 ? P.leaf1 : P.leaf2;
      if (v < 0.12) c = lit < 0.5 ? P.leaf4 : P.leaf2;
      else if (v > 0.9) c = P.leaf1;
      if (dots && v > 0.45 && v < 0.52) c = dots;
      px(ctx, x + i, y + j, c);
    }
  }
}

/** Paints one frame of a style into its slot. */
function framed(fw: number, paint: Painter): Painter {
  return (ctx, frame) => {
    ctx.save();
    ctx.translate(frame * fw, 0);
    paint(ctx, frame);
    ctx.restore();
  };
}

// ------------------------------------------------------------------ building kit

function wallEdges(ctx: Ctx, x: number, y: number, w: number, h: number, t: Tone): void {
  vl(ctx, x, y, h, t.o);
  vl(ctx, x + w - 1, y, h, t.o);
  vl(ctx, x + 1, y, h, t.l);
  vl(ctx, x + w - 2, y, h, t.d);
}

function wallPlaster(ctx: Ctx, x: number, y: number, w: number, h: number, seed: number, t: Tone = PLASTER): void {
  rect(ctx, x, y, w, h, t.m);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const v = hash2(x + i, y + j, seed);
      if (v < 0.03) px(ctx, x + i, y + j, t.d);
      else if (v > 0.98) px(ctx, x + i, y + j, t.l);
    }
  }
  wallEdges(ctx, x, y, w, h, t);
}

/** Horizontal boards, 3 px each. */
function wallBoards(ctx: Ctx, x: number, y: number, w: number, h: number, seed: number, t: Tone = WOOD): void {
  for (let j = 0; j < h; j += 3) {
    const bh = Math.min(3, h - j);
    rect(ctx, x, y + j, w, bh, t.m);
    hl(ctx, x, y + j, w, t.l);
    if (bh === 3) hl(ctx, x, y + j + 2, w, t.d);
    const jx = x + 4 + Math.floor(hash2(j, seed, 7) * (w - 8));
    vl(ctx, jx, y + j, bh, t.d);
    if (hash2(j, seed, 9) < 0.4) px(ctx, x + 3 + Math.floor(hash2(j, seed, 11) * (w - 6)), y + j + 1, t.d);
  }
  wallEdges(ctx, x, y, w, h, t);
}

/** Stone blocks in 5 px courses (4 px stone, 1 px mortar). */
function wallStone(ctx: Ctx, x: number, y: number, w: number, h: number, seed: number, t: Tone = STONE, mortar: string = P.stone0): void {
  rect(ctx, x, y, w, h, mortar);
  const r = rng(seed);
  let row = 0;
  for (let top = y + h - 5; top > y - 5; top -= 5, row++) {
    let cx = x + 1 - (row % 2) * 4;
    while (cx < x + w - 1) {
      const bw = 6 + Math.floor(r() * 5);
      const x0 = Math.max(cx, x + 1);
      const x1 = Math.min(cx + bw - 1, x + w - 1);
      const y0 = Math.max(top, y);
      const y1 = Math.min(top + 4, y + h);
      if (x1 > x0 && y1 > y0) {
        const v = r();
        const face = v < 0.16 ? t.l : v > 0.86 ? t.d : t.m;
        rect(ctx, x0, y0, x1 - x0, y1 - y0, face);
        if (top >= y) hl(ctx, x0, y0, x1 - x0, face === t.l ? t.h : t.l);
        if (y1 - y0 >= 3) hl(ctx, x0 + 1, y1 - 1, x1 - x0 - 1, face === t.d ? mortar : t.d);
      }
      cx += bw;
    }
  }
  vl(ctx, x, y, h, t.o);
  vl(ctx, x + w - 1, y, h, t.o);
}

/** Bricks in 3 px courses. */
function wallBrick(ctx: Ctx, x: number, y: number, w: number, h: number, seed: number): void {
  rect(ctx, x, y, w, h, BRICK.mortar);
  let row = 0;
  for (let top = y + h - 3; top > y - 3; top -= 3, row++) {
    for (let cx = x + 1 - (row % 2) * 3; cx < x + w - 1; cx += 6) {
      const x0 = Math.max(cx, x + 1);
      const x1 = Math.min(cx + 5, x + w - 1);
      const y0 = Math.max(top, y);
      const y1 = top + 2;
      if (x1 <= x0 || y1 <= y0) continue;
      const v = hash2(cx, top, seed);
      rect(ctx, x0, y0, x1 - x0, y1 - y0, v < 0.3 ? BRICK.a : v < 0.8 ? BRICK.b : BRICK.c);
      if (v > 0.9) px(ctx, x0, y0, BRICK.hi);
    }
  }
  vl(ctx, x, y, h, '#1f1411');
  vl(ctx, x + w - 1, y, h, '#1f1411');
}

/** Corrugated metal: vertical ribs, a seam with rivets every 12 px. */
function wallPanel(ctx: Ctx, x: number, y: number, w: number, h: number, t: Tone = METAL): void {
  for (let i = 0; i < w; i++) {
    const k = i % 4;
    vl(ctx, x + i, y, h, k === 0 ? t.l : k === 3 ? t.d : t.m);
  }
  for (let j = 11; j < h - 6; j += 12) {
    hl(ctx, x, y + j, w, t.o);
    hl(ctx, x, y + j + 1, w, t.h);
    for (let i = 3; i < w - 2; i += 6) px(ctx, x + i, y + j - 2, t.h);
  }
  vl(ctx, x, y, h, t.o);
  vl(ctx, x + w - 1, y, h, t.o);
}

/** A course of dark stone along the bottom of a wall. */
function plinth(ctx: Ctx, x: number, y: number, w: number, h = 3): void {
  rect(ctx, x, y, w, h, P.stone1);
  hl(ctx, x, y, w, P.stone3);
  for (let i = x + 4; i < x + w - 2; i += 7) vl(ctx, i, y + 1, h - 1, P.stone0);
  vl(ctx, x, y, h, STONE.o);
  vl(ctx, x + w - 1, y, h, STONE.o);
}

/** The dark band an eave casts on the wall below it. */
function eave(ctx: Ctx, x: number, y: number, w: number): void {
  rect(ctx, x, y, w, 1, '#0b0c0f8c');
  rect(ctx, x, y + 1, w, 1, SHADOW_SOFT);
}

/** A soft shadow cast on the ground east of a building. */
function sideShadow(ctx: Ctx, x: number, y: number, h: number): void {
  rect(ctx, x, y, 2, h, SHADOW_SOFT);
  rect(ctx, x, y + 2, 1, h - 2, SHADOW_SOFT);
}

/**
 * A hip roof seen from the front: shingle courses on the front slope, a lit
 * west hip and a shaded east hip, chamfered top corners and a ridge.
 */
function hipRoof(ctx: Ctx, x: number, y: number, w: number, h: number, t: Tone, inset: number, seed: number): void {
  const course = 4;
  for (let r = 0; r < h; r++) {
    const yy = y + r;
    const cham = Math.max(0, inset - r);
    const hip = Math.round((inset * (h - 1 - r)) / (h - 1));
    const L = x + cham;
    const R = x + w - cham;
    if (x + hip > L) rect(ctx, L, yy, x + hip - L, 1, (r + 1) % course === 0 ? t.m : t.l);
    if (R > x + w - hip) rect(ctx, x + w - hip, yy, R - (x + w - hip), 1, (r + 1) % course === 0 ? t.o : t.d);
    const fL = x + hip;
    const fR = x + w - hip;
    if (fR > fL && r > 0) {
      const c = Math.floor((r - 1) / course);
      const k = r - 1 - c * course;
      rect(ctx, fL, yy, fR - fL, 1, k === 0 ? t.l : k === course - 1 ? t.d : t.m);
      if (k > 0 && k < course - 1) {
        const off = (c % 2) * 3;
        for (let sx = x + off + 2; sx < fR; sx += 6) {
          if (sx > fL) px(ctx, sx, yy, t.d);
          const v = hash2(sx, c, seed);
          if (sx + 1 > fL && sx + 1 < fR) {
            if (k === 1 && v < 0.3) px(ctx, sx + 1, yy, t.h);
            else if (v > 0.85) rect(ctx, sx + 1, yy, Math.min(5, fR - sx - 1), 1, t.d);
          }
        }
      }
    }
    if (r > 0 && hip > 0) {
      px(ctx, x + hip, yy, t.h);
      px(ctx, x + w - hip - 1, yy, t.l);
    }
    px(ctx, L, yy, t.o);
    px(ctx, R - 1, yy, t.o);
    if (r === 0 || r === h - 1) rect(ctx, L, yy, R - L, 1, t.o);
  }
  rect(ctx, x + inset, y + 1, w - inset * 2, 1, t.h);
  rect(ctx, x + inset, y + 2, w - inset * 2, 1, t.l);
}

/** A thatched roof: straw in layered courses, a bound ridge, lit west hip, thick rounded eave. */
function thatchRoof(ctx: Ctx, x: number, y: number, w: number, h: number, inset: number, seed: number): void {
  const T = THATCH;
  const top = [10, 7, 5, 4, 3, 2, 1, 1];
  const s = Array.from({ length: h }, (_, i): Span => {
    const c = Math.max(top[i] ?? 0, i === h - 1 ? 3 : i === h - 2 ? 1 : 0);
    return [c, w - c];
  });
  paintIn(ctx, x, y, s, (cx, cy, e) => {
    if (e) return T.o;
    // the bound ridge
    if (cy <= 5) return cy === 1 ? T.h : (cx + cy) % 4 === 0 || (cx - cy + 64) % 4 === 0 ? T.d : T.l;
    if (cy === 6) return cx % 6 < 3 ? T.o : T.d;
    if (cy === 7 && cx % 6 === 1) return T.o;
    // the thick eave
    if (cy >= h - 5) return cy === h - 5 ? T.o : cy === h - 4 ? T.h : cy === h - 3 ? T.l : T.d;
    const hip = Math.round((inset * (h - 1 - cy)) / (h - 1));
    const course = Math.floor((cy - 7) / 5);
    const k = (cy - 7) % 5;
    const v = hash2(cx, course, seed);
    if (k === 4) return hash2(cx, cy, seed + 1) < 0.6 ? T.d : T.m;
    if (cx < hip) return v < 0.5 ? T.h : T.l;
    if (cx >= w - hip) return v < 0.5 ? T.d : T.m;
    return v < 0.25 ? T.l : v > 0.78 ? T.d : T.m;
  });
}

/** A triangular gable or pediment, base on the bottom row. */
function pediment(ctx: Ctx, x: number, y: number, w: number, h: number, t: Tone): void {
  const s = Array.from({ length: h }, (_, i): Span => {
    const half = Math.round(((i + 1) * (w / 2)) / h);
    return [Math.floor(w / 2) - half, Math.ceil(w / 2) + half];
  });
  paintIn(ctx, x, y, s, (cx, cy, e) => (e ? t.o : cy === h - 2 ? t.d : cx < w / 2 ? t.l : t.m));
}

/** A dormer on a roof slope: a little gabled cap over a lit window. Returns the window centre. */
function dormer(ctx: Ctx, x: number, y: number, w: number, roof: Tone, wall: Tone, round: boolean): { x: number; y: number } {
  const capH = Math.floor(w / 2) - 1;
  const bx = x + 2;
  const by = y + capH - 2;
  const bw = w - 4;
  const bh = 11;
  rect(ctx, bx + bw, by + 2, 2, bh - 1, SHADOW);
  box(ctx, bx, by, bw, bh, wall.m, wall.o);
  vl(ctx, bx + 1, by + 1, bh - 2, wall.l);
  const ww = bw - 4;
  if (round) {
    shape(ctx, bx + 2, by + 2, oval(ww, ww), P.window, WOOD.o);
    px(ctx, bx + 4, by + 4, P.windowHot);
    vl(ctx, bx + 2 + Math.floor(ww / 2), by + 3, ww - 2, WOOD.m);
    hl(ctx, bx + 3, by + 2 + Math.floor(ww / 2), ww - 2, WOOD.m);
  } else {
    windowAt(ctx, bx + 2, by + 2, ww, bh - 3, { sill: false });
  }
  const s = Array.from({ length: capH }, (_, i): Span => {
    const half = Math.round(((i + 1) * w) / 2 / capH);
    return [Math.floor(w / 2) - half, Math.ceil(w / 2) + half];
  });
  paintIn(ctx, x, y, s, (cx, _cy, e) => (e ? roof.o : cx < w / 2 ? roof.l : roof.d));
  return { x: bx + Math.floor(bw / 2), y: by + 2 + Math.floor(ww / 2) };
}

interface WinOpt {
  frame?: Tone;
  round?: boolean;
  bars?: 'cross' | 'v' | 'h' | 'grid' | 'none';
  lit?: boolean;
  sill?: boolean;
  inner?: (ctx: Ctx, x: number, y: number, w: number, h: number) => void;
}
/** A window: outline, frame, glass (lit warm by default), bars and a sill. */
function windowAt(ctx: Ctx, x: number, y: number, w: number, h: number, o: WinOpt = {}): void {
  const f = o.frame ?? WOOD;
  const outer = o.round ? roundTop(w, h) : full(w, h);
  paintIn(ctx, x, y, outer, (_cx, cy, e) => (e ? f.o : cy >= h - 2 ? f.d : f.l));
  const gx = x + 2;
  const gy = y + 2;
  const gw = w - 4;
  const gh = h - 4;
  const glass = o.round ? roundTop(gw, gh) : full(gw, gh);
  const lit = o.lit ?? true;
  paintIn(ctx, gx, gy, glass, (cx, cy) => {
    if (!lit) return (cx + cy) % 6 < 2 ? '#2a3a4c' : '#18202c';
    if (cy === gh - 1) return P.windowDim;
    if (cx + cy < 3) return P.windowHot;
    return P.window;
  });
  o.inner?.(ctx, gx, gy, gw, gh);
  const bars = o.bars ?? 'cross';
  const inGlass = (cx: number, cy: number): boolean => {
    const r = glass[cy];
    return !!r && cx >= r[0] && cx < r[1];
  };
  const vbar = (cx: number): void => {
    for (let cy = 0; cy < gh; cy++) if (inGlass(cx, cy)) px(ctx, gx + cx, gy + cy, f.m);
  };
  const hbar = (cy: number): void => {
    for (let cx = 0; cx < gw; cx++) if (inGlass(cx, cy)) px(ctx, gx + cx, gy + cy, f.m);
  };
  if (bars === 'cross' || bars === 'v') vbar(Math.floor(gw / 2));
  if (bars === 'cross' || bars === 'h') hbar(Math.floor(gh / 2));
  if (bars === 'grid') {
    for (let cx = 3; cx < gw - 1; cx += 4) vbar(cx);
    for (let cy = 3; cy < gh - 1; cy += 4) hbar(cy);
  }
  if (o.sill ?? true) {
    rect(ctx, x - 1, y + h, w + 2, 1, f.h);
    rect(ctx, x - 1, y + h + 1, w + 2, 1, SHADOW);
  }
}

interface DoorOpt {
  leaf?: Tone;
  frame?: Tone;
  round?: boolean;
  glass?: boolean;
  knob?: 'l' | 'r';
}
/** A door in a frame with a stone step; its bottom is the art's bottom edge. */
function doorAt(ctx: Ctx, x: number, y: number, w: number, h: number, o: DoorOpt = {}): void {
  const f = o.frame ?? STONE;
  const t = o.leaf ?? WOOD;
  paintIn(ctx, x, y, o.round ? roundTop(w, h) : full(w, h), (cx, _cy, e) => (e ? f.o : cx === 1 ? f.h : cx >= w - 2 ? f.d : f.l));
  const lw = w - 4;
  const lh = h - 4;
  const leaf = o.round ? roundTop(lw, lh) : full(lw, lh);
  const glassRows = o.glass ? (o.round ? 5 : 4) : 0;
  paintIn(ctx, x + 2, y + 2, leaf, (cx, cy, e) => {
    if (e) return t.o;
    if (o.glass && cy < glassRows) {
      if (!o.round && (cx < 2 || cx > lw - 3)) return t.m;
      if (cy === glassRows - 1) return t.o;
      return cx + cy < 4 ? P.windowHot : P.window;
    }
    if (cy === lh - 2) return t.d;
    if (cx % 3 === 0) return t.d;
    if (cx % 3 === 1) return t.l;
    return t.m;
  });
  if (o.glass && !o.round) {
    hl(ctx, x + 3, y + 2, lw - 2, t.o);
    vl(ctx, x + 3, y + 2, glassRows, t.o);
    vl(ctx, x + w - 4, y + 2, glassRows, t.o);
  }
  // hinges and knob
  const hx = o.knob === 'l' ? x + w - 6 : x + 3;
  hl(ctx, hx, y + glassRows + 5, 3, t.o);
  hl(ctx, hx, y + h - 8, 3, t.o);
  const kx = o.knob === 'l' ? x + 4 : x + w - 5;
  const ky = y + Math.round(h * 0.58);
  px(ctx, kx, ky, P.amber);
  px(ctx, kx, ky + 1, GOLD.d);
  // step
  rect(ctx, x - 1, y + h - 2, w + 2, 2, P.stone2);
  hl(ctx, x - 1, y + h - 2, w + 2, P.stone4);
  px(ctx, x - 1, y + h - 1, STONE.o);
  px(ctx, x + w, y + h - 1, STONE.o);
}

/** The small blank sign plate where the game draws a case study's status light. */
function plate(ctx: Ctx, x: number, y: number): void {
  vl(ctx, x + 3, y - 2, 2, METAL.d);
  box(ctx, x, y, 7, 7, P.ink2, '#08090b');
  px(ctx, x + 1, y + 1, METAL.l);
  hl(ctx, x + 1, y + 6, 5, METAL.d);
}

/** A warm lantern on a wall bracket; (x, y) is the bracket's top-left, the flame is at (x + 4, y + 6). */
function wallLantern(ctx: Ctx, x: number, y: number): void {
  hl(ctx, x, y, 5, P.ink);
  vl(ctx, x + 4, y, 3, P.ink);
  rect(ctx, x + 2, y + 2, 5, 1, P.wood1);
  box(ctx, x + 2, y + 3, 5, 6, P.windowHot, '#2a1d10');
  px(ctx, x + 4, y + 5, P.white);
  px(ctx, x + 4, y + 6, P.amber);
  hl(ctx, x + 2, y + 9, 5, P.wood1);
}

/** A round bush of three leafy clumps, w x h px, with a few flowers. */
function bush(ctx: Ctx, x: number, y: number, w: number, h: number, seed: number, flowers?: string): void {
  const r = Math.min(w, h) / 2.4;
  foliage(
    ctx,
    x,
    y,
    [
      [r + 0.5, h - r - 0.5, r],
      [w - r - 0.5, h - r - 0.5, r],
      [w / 2, r + 0.5, r],
    ],
    seed,
    flowers,
  );
}

/** A stack of books lying flat, bottom book first: [x offset, width, colour index]. */
function bookStack(ctx: Ctx, x: number, bottom: number, books: readonly (readonly [number, number, number])[]): void {
  books.forEach(([dx, w, ci], i) => {
    const y = bottom - 3 * (i + 1);
    const c = BOOKS[ci % BOOKS.length]!;
    box(ctx, x + dx, y, w, 3, c, '#1a1414');
    hl(ctx, x + dx + 1, y, w - 2, mix(c, P.white, 0.35));
    vl(ctx, x + dx + w - 2, y, 2, PAPER);
    px(ctx, x + dx + 2, y + 1, GOLD.l);
  });
}

// ------------------------------------------------------------------ decals

const SNAKE: PixelSprite = {
  w: 16,
  h: 14,
  palette: { o: '#0d3520', G: '#8af0b0', g: '#4ade80', d: '#2a9d57', b: '#d4f5bf', w: P.white, k: P.ink, t: '#f07a9a', p: '#f0a6c8' },
  frames: {
    a: [
      '.........oooo...',
      '........oGGGgo..',
      '........oGwkgo.t',
      '........ogpggot.',
      '........obbbbo.t',
      '...oooooooggdo..',
      '..oGGGGGGGggdo..',
      '.oGgggggggggddo.',
      '.obbbbbbbbbbbdo.',
      'ooddddddddddddoo',
      'oGGGGGGGGGGGGGgo',
      'oggggggggggggggo',
      'obbbbbbbbbbbbbdo',
      '.oooooooooooooo.',
    ],
  },
};

const GOPHER: PixelSprite = {
  w: 14,
  h: 11,
  palette: { o: '#14304f', B: '#5b93d6', D: '#4579bb', h: '#8ab8ea', p: '#f0a6c8', L: '#e6cfa8', w: P.white, k: P.ink, n: '#3a2a20' },
  frames: {
    a: [
      '.ooo......ooo.',
      'oppooooooooppo',
      'oBhhhBBBBBBBDo',
      'oBwwwBBBBwwwDo',
      'oBwkwBBBBwkwDo',
      'oBwwwLnnLwwwDo',
      'oBBLLLLLLLLBDo',
      'oBBLLLwwLLLBDo',
      'oBBBLLwwLLBBDo',
      'oBBBBLLLLBBBDo',
      '.oooooooooooo.',
    ],
  },
};

const OWL: PixelSprite = {
  w: 9,
  h: 12,
  palette: { o: '#24180f', B: P.wood4, b: P.wood3, F: '#eadfc8', k: P.ink, y: '#f0a63a', R: '#22242c', r: '#3a3e4a', W: P.white },
  frames: {
    a: [
      'o.......o',
      'oBo...oBo',
      'oBBoooBBo',
      'oFFFBFFFo',
      'oFkFBFkFo',
      'oFFFyFFFo',
      '.oBbbbBo.',
      '.oRWWWRo.',
      'oRrRWRRRo',
      'oRrRRRRRo',
      '.oRRRRRo.',
      '..y...y..',
    ],
  },
};

const PADLOCK: PixelSprite = {
  w: 7,
  h: 8,
  palette: { s: '#3f4550', o: '#2a2118', b: GOLD.l, B: GOLD.d, H: GOLD.h, c: SILVER.l, C: SILVER.d, I: SILVER.h, k: P.ink },
  frames: {
    gold: ['..sss..', '.s...s.', '.s...s.', 'obbbbbo', 'oHbkbbo', 'obbkbbo', 'oBBBBBo', '.ooooo.'],
    silver: ['..sss..', '.s...s.', '.s...s.', 'occccco', 'oIckcco', 'occkcco', 'oCCCCCo', '.ooooo.'],
  },
};

const HANDBAG: PixelSprite = {
  w: 6,
  h: 7,
  palette: { o: '#1d2b2a', a: '#2f8c80', A: '#1f6158', b: '#35978a', B: '#226a62', c: '#2b8679', C: '#1d5d55', g: GOLD.l, h: '#8fe6d8' },
  frames: {
    a: ['.oooo.', '.o..o.', 'oaaaao', 'ohaaao', 'oaagao', 'oAAAAo', '.oooo.'],
    b: ['.oooo.', '.o..o.', 'obbbbo', 'ohbbbo', 'obbgbo', 'oBBBBo', '.oooo.'],
    c: ['..oo..', '.o..o.', 'occcco', 'ohccco', 'occgco', 'oCCCCo', '.oooo.'],
  },
};

// ------------------------------------------------------------------ Work Street

/** One shelf of books standing on a board at row `board`. */
function bookRow(ctx: Ctx, x: number, board: number, w: number, seed: number, halfEmpty = false): void {
  hl(ctx, x, board, w, P.wood1);
  const r = rng(seed);
  for (let i = 0; i < w; i++) {
    if (halfEmpty && i >= 4) {
      if (i === 4) line(ctx, x + 4, board - 1, x + 6, board - 4, BOOKS[1]!);
      continue;
    }
    if (r() < 0.07) continue;
    const bh = 3 + Math.floor(r() * 3);
    vl(ctx, x + i, board - bh, bh, BOOKS[Math.floor(r() * BOOKS.length)]!);
    if (r() < 0.35) px(ctx, x + i, board - bh, P.white);
  }
}

function library(ctx: Ctx): void {
  wallStone(ctx, 4, 36, 72, 44, 3);
  plinth(ctx, 4, 77, 72);
  hipRoof(ctx, 1, 6, 78, 34, SLATE, 10, 5);
  dormer(ctx, 32, 9, 16, SLATE, PALE, true);
  eave(ctx, 5, 40, 70);
  sideShadow(ctx, 76, 42, 38);
  // tall windows full of shelves: a rolling ladder on the left, a half-empty shelf on the right
  windowAt(ctx, 7, 44, 15, 28, {
    round: true,
    bars: 'none',
    frame: DARKWOOD,
    inner: (c, x, y, w, h) => {
      for (let b = y + h - 1, k = 0; b > y + 9; b -= 6, k++) bookRow(c, x, b, w, 11 + k);
      hl(c, x, y + 5, w, P.wood1);
      for (const rx of [x + 3, x + 7]) {
        vl(c, rx, y + 5, h - 5, P.wood4);
        vl(c, rx + 1, y + 6, h - 6, P.wood0);
      }
      for (let k = y + 8; k < y + h - 1; k += 3) hl(c, x + 4, k, 3, P.wood3);
      px(c, x + 3, y + h - 1, P.ink);
      px(c, x + 7, y + h - 1, P.ink);
    },
  });
  windowAt(ctx, 58, 44, 15, 28, {
    round: true,
    bars: 'none',
    frame: DARKWOOD,
    inner: (c, x, y, w, h) => {
      hl(c, x, y + 5, w, P.wood1);
      for (let b = y + h - 1, k = 0; b > y + 9; b -= 6, k++) bookRow(c, x, b, w, 21 + k, k === 1);
    },
  });
  // pediment with an open book
  pediment(ctx, 29, 45, 22, 10, PALE);
  rect(ctx, 36, 49, 4, 4, PAPER);
  rect(ctx, 41, 49, 4, 4, PAPER);
  px(ctx, 36, 49, PALE.l);
  px(ctx, 44, 49, PALE.l);
  vl(ctx, 40, 49, 4, P.muted);
  hl(ctx, 37, 51, 2, P.muted);
  hl(ctx, 42, 51, 2, P.muted);
  hl(ctx, 36, 53, 9, BOOKS[0]!);
  doorAt(ctx, 33, 56, 14, 24, { round: true, frame: PALE, leaf: DARKWOOD, glass: true });
  plate(ctx, 49, 58);
  // re-shelving: books stacked by the door and a loaded cart
  bookStack(ctx, 23, 80, [
    [0, 9, 0],
    [1, 8, 1],
    [0, 9, 3],
    [1, 7, 2],
    [2, 6, 4],
  ]);
  box(ctx, 48, 72, 10, 5, P.wood3, WOOD.o);
  hl(ctx, 49, 73, 8, P.wood4);
  for (let i = 0; i < 8; i++) vl(ctx, 49 + i, 67 + (i % 3), 5 - (i % 3), BOOKS[(i * 3 + 1) % BOOKS.length]!);
  for (const wx of [49, 55]) {
    rect(ctx, wx, 77, 2, 2, P.ink2);
    px(ctx, wx, 77, METAL.h);
  }
}

function studio(ctx: Ctx): void {
  wallBoards(ctx, 4, 36, 72, 44, 4, SIDING);
  plinth(ctx, 4, 77, 72);
  hipRoof(ctx, 1, 4, 78, 36, CLAY, 10, 7);
  // the big skylight on the roof
  const sx = 19;
  const sy = 9;
  rect(ctx, sx + 1, sy + 24, 41, 2, SHADOW);
  box(ctx, sx, sy, 42, 25, '#30353f', '#12141a');
  hl(ctx, sx + 1, sy + 1, 40, '#4a505c');
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 4; i++) {
      const x = sx + 2 + i * 10;
      const y = sy + 3 + j * 11;
      rect(ctx, x, y, 8, 9, j === 0 ? P.windowHot : P.window);
      hl(ctx, x, y + 8, 8, P.windowDim);
      line(ctx, x + 1, y + 6, x + 5, y + 2, '#fff8e6');
      px(ctx, x + 6, y + 1, '#fff8e6');
    }
  }
  eave(ctx, 5, 40, 70);
  sideShadow(ctx, 76, 42, 38);
  // the big studio window
  windowAt(ctx, 6, 46, 17, 19, { bars: 'grid', frame: DARKWOOD });
  // a painter's palette hanging over the door
  hl(ctx, 36, 44, 9, P.ink);
  vl(ctx, 37, 44, 3, P.ink);
  vl(ctx, 43, 44, 3, P.ink);
  shape(ctx, 34, 46, oval(13, 8), P.wood4, WOOD.o);
  px(ctx, 43, 49, SIDING.m);
  for (const [dx, dy, c] of [[37, 48, '#e0474c'], [40, 47, P.petalGold], [37, 50, P.lampTeal], [40, 51, P.petalLilac]] as const) {
    px(ctx, dx, dy, c);
  }
  doorAt(ctx, 33, 56, 14, 24, { frame: SIDING, leaf: DARKWOOD, glass: true });
  plate(ctx, 25, 61);
  // an easel with a picture
  line(ctx, 51, 79, 55, 58, P.wood3);
  line(ctx, 61, 79, 57, 58, P.wood2);
  vl(ctx, 56, 58, 21, P.wood1);
  box(ctx, 49, 58, 14, 12, PAPER, '#2a2520');
  rect(ctx, 50, 59, 12, 6, '#5fb2c4');
  rect(ctx, 50, 65, 12, 4, '#2f6b52');
  line(ctx, 50, 65, 54, 61, '#3f8a6a');
  line(ctx, 54, 61, 58, 65, '#3f8a6a');
  rect(ctx, 51, 64, 7, 1, '#3f8a6a');
  rect(ctx, 52, 62, 5, 2, '#3f8a6a');
  rect(ctx, 58, 60, 2, 2, P.petalGold);
  hl(ctx, 48, 70, 16, P.wood3);
  hl(ctx, 48, 71, 16, WOOD.o);
  // a camera on a tripod
  line(ctx, 70, 66, 65, 79, P.stone3);
  line(ctx, 70, 66, 75, 79, P.stone2);
  vl(ctx, 70, 66, 13, P.stone1);
  box(ctx, 64, 59, 12, 8, '#2b2e36', P.ink);
  hl(ctx, 65, 60, 10, '#4b4f5b');
  rect(ctx, 66, 57, 4, 2, '#2b2e36');
  hl(ctx, 66, 57, 4, '#4b4f5b');
  shape(ctx, 67, 60, oval(6, 6), '#14161b', P.ink);
  rect(ctx, 69, 62, 2, 2, '#1f6b7a');
  px(ctx, 69, 62, P.lampTealHot);
  px(ctx, 74, 61, '#f05a5a');
}

function bridgeHouse(ctx: Ctx): void {
  // the stream, flowing under the bridge towards the street
  rect(ctx, 12, 58, 56, 20, P.water1);
  // the snake's garden on the left bank: a leafy clump with flowers
  foliage(ctx, 0, 52, [[5, 7, 5], [11, 8, 4], [8, 4, 3.6]], 4, P.petalPink);
  for (const [fx, fy, c] of [[3, 55, P.petalGold], [10, 57, P.petalLilac], [6, 60, P.petalGold]] as const) px(ctx, fx, fy, c);
  for (const [tx, ty] of [[2, 66], [13, 64], [15, 70]] as const) {
    px(ctx, tx, ty, P.grass4);
    px(ctx, tx + 1, ty - 1, P.grass3);
  }
  // the bridge: a humpback of stone, two arches either side of the door pier
  const top = (x: number): number =>
    x < 22 ? Math.round(60 - ((x - 8) * 10) / 14) : x < 58 ? 50 : Math.round(50 + ((x - 58) * 10) / 14);
  const face: Span[] = [];
  for (let yy = 50; yy < 78; yy++) {
    let l = -1;
    let r = -1;
    for (let xx = 10; xx < 70; xx++) {
      if (top(xx) + 4 > yy) continue;
      if (l < 0) l = xx;
      r = xx + 1;
    }
    face.push(l < 0 ? [0, 0] : [l - 10, r - 10]);
  }
  paintIn(ctx, 10, 50, face, (cx, cy) => {
    const X = cx + 10;
    const Y = cy + 50;
    const bx = (X + (Math.floor(Y / 5) % 2) * 4) % 8;
    if (Y % 5 === 4 || bx === 7) return P.stone0;
    if (Y % 5 === 0 || bx === 0) return P.stone3;
    return hash2(Math.floor((X + (Math.floor(Y / 5) % 2) * 4) / 8), Math.floor(Y / 5), 8) < 0.2 ? P.stone1 : P.stone2;
  });
  for (const ax of [13, 53]) {
    paintIn(ctx, ax, 60, roundTop(14, 18), (cx, cy, e) => {
      if (e && cy < 9) return STONE.o;
      if (cy < 3) return P.ink2;
      if (cy < 6) return P.water0;
      if (cy % 4 === 1 && (cx + cy) % 6 < 3) return P.water3;
      return cy > 12 ? P.water2 : P.water1;
    });
    paintIn(ctx, ax - 1, 59, roundTop(16, 9), (_cx, _cy, e) => (e ? P.stone3 : null));
  }
  // the curbs where the stream runs under the street, and the pier's foot
  for (const cx of [10, 53]) {
    box(ctx, cx, 77, 17, 3, P.stone3, STONE.o);
    hl(ctx, cx + 1, 76, 15, P.foam);
  }
  rect(ctx, 27, 77, 26, 3, P.stone2);
  // the house on top
  wallPlaster(ctx, 20, 28, 40, 23, 9);
  hipRoof(ctx, 15, 4, 50, 28, TEAL, 8, 3);
  eave(ctx, 21, 32, 38);
  windowAt(ctx, 23, 35, 11, 11);
  windowAt(ctx, 46, 35, 11, 11);
  // the parapet along the hump, with posts at its ends
  for (let xx = 8; xx < 72; xx++) {
    const t = top(xx);
    px(ctx, xx, t, STONE.o);
    px(ctx, xx, t + 1, P.stone4);
    rect(ctx, xx, t + 2, 1, 2, xx % 6 === 0 ? P.stone2 : P.stone3);
    px(ctx, xx, t + 4, STONE.o);
  }
  // rounded caps where the parapet meets the banks
  for (const ex of [7, 70]) {
    box(ctx, ex, top(ex) - 1, 3, 6, P.stone3, STONE.o);
    px(ctx, ex + 1, top(ex), P.stone4);
  }
  doorAt(ctx, 33, 56, 14, 24, { round: true, frame: STONE, leaf: WOOD });
  plate(ctx, 37, 47);
  // a friendly coiled snake and a small blue gopher peeking out of its burrow
  stamp(ctx, SNAKE, 'a', 0, 66);
  // a molehill of loose earth, the gopher popping out of the hole in its top
  const hill: Span[] = [];
  for (let yy = 72; yy < 80; yy++) {
    const hw = 12 * Math.sqrt(Math.max(0, 1 - ((81 - yy - 0.5) / 9) ** 2));
    hill.push([Math.round(72 - hw) - 58, Math.round(72 + hw) - 58]);
  }
  paintIn(ctx, 58, 72, hill, (cx, cy, e) => {
    if (e) return P.soil;
    const v = hash2(cx, cy, 6);
    if (v < 0.12) return P.sand0;
    return cx < 12 - cy / 2 || v > 0.9 ? P.sand2 : P.sand1;
  });
  shape(ctx, 65, 72, oval(14, 4), P.ink2, P.soil);
  stamp(ctx, GOPHER, 'a', 65, 63);
  hl(ctx, 66, 75, 12, P.sand2);
  for (const x of [67, 74]) box(ctx, x, 73, 3, 3, '#e6cfa8', '#14304f');
  for (const [x, y] of [[61, 78], [79, 77], [63, 76]] as const) px(ctx, x, y, P.sand2);
}

/** A cooling fan seen from above: still blades when idle, a spinning blur when working. */
function fanAt(ctx: Ctx, x: number, y: number, on: boolean): void {
  paintIn(ctx, x, y, oval(15, 11), (cx, cy, e) => (e ? METAL.o : cx + cy < 9 ? METAL.h : METAL.l));
  const iw = 11;
  const ih = 7;
  paintIn(ctx, x + 2, y + 2, oval(iw, ih), (cx, cy) => {
    const dx = (cx + 0.5 - iw / 2) / (iw / 2);
    const dy = (cy + 0.5 - ih / 2) / (ih / 2);
    const r = Math.hypot(dx, dy);
    if (r < 0.32) return on ? P.lampTealHot : METAL.h;
    if (on) return Math.floor(r * 5) % 2 ? METAL.m : '#252a32';
    const a = Math.atan2(dy, dx);
    const k = (((a / (Math.PI * 2)) * 4) % 1 + 1) % 1;
    return k < 0.42 ? METAL.l : '#16181d';
  });
}

function powerPlant(ctx: Ctx, frame: number): void {
  const on = frame === 1;
  // the chimney behind
  const cx = 57;
  box(ctx, cx, 9, 13, 30, METAL.m, METAL.o);
  vl(ctx, cx + 1, 10, 28, METAL.h);
  vl(ctx, cx + 2, 10, 28, METAL.l);
  vl(ctx, cx + 10, 10, 28, METAL.d);
  box(ctx, cx - 1, 6, 15, 4, METAL.l, METAL.o);
  hl(ctx, cx, 7, 13, METAL.h);
  rect(ctx, cx + 1, 14, 11, 2, on ? P.lampTeal : P.teal1);
  rect(ctx, cx + 1, 18, 11, 1, on ? P.lampTeal : P.teal1);
  if (on) {
    shape(ctx, cx + 3, 1, oval(6, 4), '#c9cdd4');
    shape(ctx, cx + 7, 0, oval(5, 3), '#e3e6ea');
    px(ctx, cx + 4, 2, P.white);
  }
  // the flat roof: a heatsink of fins with two fans
  box(ctx, 3, 30, 74, 22, METAL.d, METAL.o);
  for (let i = 5; i < 75; i += 2) vl(ctx, i, 33, 17, METAL.l);
  hl(ctx, 4, 31, 72, METAL.h);
  hl(ctx, 4, 32, 72, METAL.o);
  fanAt(ctx, 8, 36, on);
  fanAt(ctx, 27, 36, on);
  // the plant itself, with a teal trim
  wallPanel(ctx, 4, 52, 72, 36);
  hl(ctx, 4, 52, 72, METAL.o);
  rect(ctx, 4, 53, 72, 2, on ? P.teal2 : P.teal1);
  hl(ctx, 4, 55, 72, SHADOW);
  // a row of indicator lights
  box(ctx, 7, 57, 66, 5, '#14161b', METAL.o);
  for (let i = 0; i < 13; i++) {
    const lx = 9 + i * 5;
    rect(ctx, lx, 58, 2, 2, on ? P.lampTealHot : '#1d3533');
    if (on) px(ctx, lx, 58, P.lampCore);
  }
  // a chip emblem
  const ex = 9;
  const ey = 65;
  for (let i = 0; i < 4; i++) {
    vl(ctx, ex + 3 + i * 3, ey, 2, SILVER.d);
    vl(ctx, ex + 3 + i * 3, ey + 14, 2, SILVER.d);
    hl(ctx, ex, ey + 3 + i * 3, 2, SILVER.d);
    hl(ctx, ex + 14, ey + 3 + i * 3, 2, SILVER.d);
  }
  box(ctx, ex + 2, ey + 2, 12, 12, '#1d2026', METAL.o);
  hl(ctx, ex + 3, ey + 3, 10, '#2c3038');
  box(ctx, ex + 5, ey + 5, 6, 6, on ? P.lampTeal : '#173a37', '#0b0c0f');
  if (on) rect(ctx, ex + 6, ey + 6, 2, 2, P.lampCore);
  // the door, its step painted with hazard stripes
  doorAt(ctx, 33, 64, 14, 24, { frame: METAL, leaf: tone('#111318', '#3c424d', '#4c535f', '#5d6573', '#777f8d'), glass: true });
  for (let i = 0; i < 14; i += 3) {
    px(ctx, 33 + i, 86, P.amber);
    px(ctx, 34 + i, 86, P.amber);
  }
  // a round warm window, the power light and the plate
  shape(ctx, 59, 63, oval(13, 13), METAL.l, METAL.o);
  shape(ctx, 61, 65, oval(9, 9), P.window, METAL.o);
  vl(ctx, 65, 66, 7, METAL.m);
  hl(ctx, 62, 69, 7, METAL.m);
  px(ctx, 63, 67, P.windowHot);
  for (let j = 0; j < 4; j++) hl(ctx, 59, 79 + j * 2, 13, METAL.o);
  rect(ctx, 51, 77, 2, 2, P.live);
  px(ctx, 51, 77, '#b8ffd0');
  plate(ctx, 49, 68);
}

function waterTower(ctx: Ctx, frame: number): void {
  // legs and braces behind the pump house
  for (const x of [30, 48]) rect(ctx, x, 40, 2, 24, P.wood1);
  for (const x of [20, 56]) {
    rect(ctx, x, 40, 4, 34, P.wood3);
    vl(ctx, x, 40, 34, WOOD.o);
    vl(ctx, x + 1, 40, 34, P.wood4);
    vl(ctx, x + 3, 40, 34, P.wood1);
  }
  line(ctx, 24, 44, 55, 62, P.wood2);
  line(ctx, 24, 62, 55, 44, P.wood2);
  line(ctx, 24, 45, 55, 63, WOOD.o);
  line(ctx, 24, 63, 55, 45, WOOD.o);
  // the pipe with its valve wheel
  rect(ctx, 44, 40, 3, 22, METAL.l);
  vl(ctx, 46, 40, 22, METAL.d);
  vl(ctx, 44, 40, 22, METAL.h);
  shape(ctx, 41, 46, oval(9, 9), '#b3443e', '#3a1210');
  shape(ctx, 43, 48, oval(5, 5), METAL.d);
  px(ctx, 45, 50, METAL.h);
  px(ctx, 43, 47, '#e06a62');
  // the tank: wooden staves and two iron hoops
  for (let i = 0; i < 44; i++) {
    const t = i / 44;
    const c = t < 0.12 ? P.wood3 : t < 0.3 ? P.wood4 : t < 0.7 ? P.wood3 : t < 0.88 ? P.wood2 : P.wood1;
    vl(ctx, 18 + i, 12, 26, i % 5 === 4 ? P.wood1 : c);
  }
  vl(ctx, 17, 12, 26, WOOD.o);
  vl(ctx, 62, 12, 26, WOOD.o);
  for (const hy of [17, 29]) {
    hl(ctx, 17, hy, 46, METAL.l);
    hl(ctx, 17, hy + 1, 46, METAL.o);
  }
  // a teal water drop painted on the tank
  const dx = 37;
  const dy = 20;
  shape(ctx, dx, dy + 2, oval(7, 7), P.lampTeal, TEAL.o);
  vl(ctx, dx + 3, dy, 2, P.lampTeal);
  px(ctx, dx + 3, dy - 1, TEAL.o);
  px(ctx, dx + 2, dy, TEAL.o);
  px(ctx, dx + 4, dy, TEAL.o);
  px(ctx, dx + 2, dy + 4, P.lampCore);
  // the catwalk round the tank
  box(ctx, 13, 37, 54, 4, P.wood3, WOOD.o);
  hl(ctx, 14, 38, 52, P.wood4);
  hl(ctx, 13, 33, 54, P.wood2);
  for (let x = 13; x < 68; x += 6) vl(ctx, x, 33, 4, P.wood2);
  // the conical roof with a teal beacon
  for (let r = 0; r < 12; r++) {
    const half = Math.round(3 + (r * 21) / 11);
    const l = 40 - half;
    rect(ctx, l, r, half, 1, r % 3 === 2 ? SLATE.m : SLATE.l);
    rect(ctx, 40, r, half, 1, r % 3 === 2 ? SLATE.o : SLATE.d);
    px(ctx, l, r, SLATE.o);
    px(ctx, 40 + half - 1, r, SLATE.o);
  }
  hl(ctx, 16, 12, 48, SLATE.o);
  rect(ctx, 39, 0, 2, 2, P.lampTealHot);
  px(ctx, 39, 0, P.lampCore);
  // a ladder up the right leg
  for (const x of [62, 66]) vl(ctx, x, 41, 31, P.wood4);
  for (let y = 43; y < 72; y += 4) hl(ctx, 63, y, 3, P.wood3);
  // the spout and the drip
  hl(ctx, 12, 31, 6, METAL.l);
  hl(ctx, 12, 32, 6, METAL.o);
  vl(ctx, 12, 33, 2, METAL.o);
  const dropY = frame === 0 ? 37 : 60;
  vl(ctx, 12, dropY, 2, P.foam);
  px(ctx, 12, dropY + 2, P.lampTealHot);
  // the pump house
  wallStone(ctx, 18, 70, 44, 26, 12);
  hipRoof(ctx, 15, 58, 50, 16, SLATE, 6, 4);
  eave(ctx, 19, 74, 42);
  windowAt(ctx, 21, 78, 9, 9);
  doorAt(ctx, 33, 76, 14, 20, { frame: STONE, leaf: WOOD });
  plate(ctx, 50, 80);
  // the bucket catching the drip
  box(ctx, 8, 88, 9, 8, P.wood3, WOOD.o);
  hl(ctx, 9, 91, 7, P.wood2);
  hl(ctx, 9, 89, 7, frame === 1 ? P.foam : P.water3);
  if (frame === 1) {
    px(ctx, 10, 87, P.foam);
    px(ctx, 14, 87, P.foam);
  }
}

function mirrorShop(ctx: Ctx): void {
  wallPlaster(ctx, 4, 36, 72, 44, 6);
  plinth(ctx, 4, 77, 72);
  hipRoof(ctx, 1, 4, 78, 36, PLUM, 10, 9);
  eave(ctx, 5, 40, 70);
  sideShadow(ctx, 76, 42, 38);
  // the shopfront
  box(ctx, 4, 45, 72, 32, TEAL.m, TEAL.o);
  hl(ctx, 5, 46, 70, TEAL.h);
  vl(ctx, 5, 47, 29, TEAL.l);
  for (const wx of [7, 50]) {
    windowAt(ctx, wx, 52, 23, 19, {
      frame: TEAL,
      bars: 'none',
      sill: false,
      inner: (c, x, y, w, h) => {
        hl(c, x, y + h - 4, w, P.wood2);
        hl(c, x, y + h - 3, w, P.wood1);
        stamp(c, HANDBAG, 'a', x + 1, y + h - 11);
        stamp(c, HANDBAG, 'b', x + 7, y + h - 11);
        stamp(c, HANDBAG, wx === 7 ? 'a' : 'c', x + 13, y + h - 11);
      },
    });
    // a little scalloped valance
    for (let i = 0; i < 23; i++) {
      const c = Math.floor(i / 3) % 2 ? PLUM.l : P.plaster3;
      vl(ctx, wx + i, 50, i % 3 === 1 ? 4 : 3, c);
    }
    hl(ctx, wx, 49, 23, PLUM.o);
    box(ctx, wx, 72, 23, 4, P.wood2, WOOD.o);
    for (let i = 0; i < 10; i++) px(ctx, wx + 2 + i * 2, 71, i % 3 ? P.leaf3 : P.petalPink);
  }
  doorAt(ctx, 33, 58, 14, 22, { frame: TEAL, leaf: DARKWOOD, glass: true });
  // the oval mirror sign above the door
  shape(ctx, 33, 33, oval(15, 19), GOLD.m, GOLD.o);
  paintIn(ctx, 33, 33, oval(15, 19), (cx, cy, e) => (!e && cx + cy < 9 ? GOLD.l : null));
  shape(ctx, 35, 35, oval(11, 15), '#a8c4d6', GOLD.d);
  paintIn(ctx, 35, 35, oval(11, 15), (cx, cy, e) => (!e && cx + cy > 14 ? '#7f9cb2' : null));
  line(ctx, 37, 43, 40, 38, P.white);
  line(ctx, 38, 45, 41, 40, '#d9ecf5');
  px(ctx, 40, 32, GOLD.l);
  plate(ctx, 37, 54 - 2);
}

function marketStall(ctx: Ctx): void {
  wallBoards(ctx, 4, 30, 72, 50, 13, DARKWOOD);
  hipRoof(ctx, 2, 4, 76, 28, SHINGLE, 9, 11);
  // posts
  for (const x of [4, 73]) {
    rect(ctx, x, 40, 3, 40, P.wood3);
    vl(ctx, x, 40, 40, WOOD.o);
    vl(ctx, x + 2, 40, 40, P.wood1);
  }
  // shelves of goods, always in pairs that go together
  for (const sy of [49, 57]) {
    for (const x of [8, 48]) {
      hl(ctx, x, sy, 24, P.wood4);
      hl(ctx, x, sy + 1, 24, SHADOW);
    }
  }
  const O = '#1a1410';
  // teapot and cup
  ball(ctx, 9, 45, 6, 4, tone(O, P.teal0, P.teal1, P.teal2, '#5fc9b8'));
  hl(ctx, 11, 44, 2, P.teal2);
  px(ctx, 15, 46, P.teal2);
  px(ctx, 16, 45, P.teal2);
  box(ctx, 17, 46, 4, 3, P.white, O);
  px(ctx, 21, 47, P.white);
  // salt and pepper
  box(ctx, 24, 44, 3, 5, P.white, O);
  px(ctx, 25, 44, P.muted);
  box(ctx, 28, 44, 3, 5, '#4a4e58', O);
  px(ctx, 29, 44, P.muted);
  // bread and jam
  paintIn(ctx, 49, 45, roundTop(8, 4), (cx, cy, e) => (e ? O : cy === 1 && cx % 3 === 1 ? '#e8b878' : '#c98a4a'));
  box(ctx, 58, 45, 4, 4, '#b8323a', O);
  hl(ctx, 58, 44, 4, P.white);
  // candle and matches
  box(ctx, 64, 44, 3, 5, PAPER, O);
  px(ctx, 65, 43, P.amber);
  px(ctx, 65, 42, P.windowHot);
  box(ctx, 68, 46, 5, 3, '#c44a3a', O);
  hl(ctx, 69, 47, 3, P.petalGold);
  // honey and a dipper, two mugs
  box(ctx, 9, 52, 4, 5, P.amber, O);
  hl(ctx, 9, 52, 4, P.wood2);
  line(ctx, 14, 56, 16, 52, P.wood4);
  px(ctx, 16, 51, P.wood3);
  for (const [x, c] of [[23, P.white], [28, P.lampTeal]] as const) {
    box(ctx, x, 53, 4, 4, c, O);
    px(ctx, x + 4, 54, c);
  }
  // two little potted herbs
  for (const x of [63, 68]) {
    box(ctx, x, 54, 4, 3, P.clay2, O);
    for (const [lx, ly] of [[x, 52], [x + 2, 51], [x + 3, 53], [x + 1, 53]] as const) px(ctx, lx, ly, P.leaf4);
  }
  // the striped awning
  for (let i = 0; i < 76; i++) {
    const stripe = Math.floor(i / 6) % 2 === 0;
    vl(ctx, 2 + i, 30, 12, stripe ? P.teal2 : P.plaster3);
    px(ctx, 2 + i, 31, stripe ? '#33968a' : '#c4bba9');
    const scallop = i % 6 === 0 || i % 6 === 5 ? 0 : 1;
    vl(ctx, 2 + i, 42, 1 + scallop, stripe ? P.teal1 : P.plaster1);
    px(ctx, 2 + i, 43 + scallop, '#0b0c0f60');
  }
  hl(ctx, 2, 29, 76, SHINGLE.o);
  rect(ctx, 7, 45, 66, 1, SHADOW_SOFT);
  // a lantern under the awning
  vl(ctx, 40, 44, 2, P.ink);
  box(ctx, 38, 46, 5, 6, P.windowHot, '#2a2015');
  px(ctx, 40, 48, P.white);
  // counters either side of the doorway
  for (const [x, w] of [[7, 26], [47, 26]] as const) {
    rect(ctx, x, 62, w, 3, P.wood4);
    hl(ctx, x, 62, w, '#a58468');
    wallBoards(ctx, x, 65, w, 15, 17 + x, WOOD);
    hl(ctx, x, 65, w, SHADOW);
  }
  // a pair of apples on the counter
  for (const x of [12, 18]) ball(ctx, x, 57, 5, 5, tone('#4a1010', '#a83434', '#d94a4a', '#f07070', '#ffb0b0'));
  px(ctx, 14, 56, P.wood1);
  px(ctx, 20, 56, P.wood1);
  px(ctx, 21, 55, P.leaf4);
  // the judge owl and its gavel
  stamp(ctx, OWL, 'a', 51, 50);
  box(ctx, 62, 60, 6, 2, P.wood1, WOOD.o);
  box(ctx, 61, 56, 6, 3, P.wood4, WOOD.o);
  hl(ctx, 62, 57, 4, '#a58468');
  line(ctx, 66, 58, 69, 61, P.wood2);
  // the doorway
  doorAt(ctx, 33, 52, 14, 28, { frame: WOOD, leaf: tone('#0a1d1b', P.teal0, P.teal1, P.teal2, '#33968a') });
  plate(ctx, 25, 68);
}

// ------------------------------------------------------------------ homes and the crew

function house(ctx: Ctx): void {
  wallPlaster(ctx, 6, 38, 68, 42, 2);
  plinth(ctx, 6, 77, 68);
  // timber corner posts and a beam
  for (const x of [6, 71]) {
    rect(ctx, x, 38, 3, 39, P.wood2);
    vl(ctx, x, 38, 39, WOOD.o);
    vl(ctx, x + 1, 38, 39, P.wood3);
  }
  // chimney
  box(ctx, 54, 4, 9, 16, P.stone2, STONE.o);
  vl(ctx, 55, 5, 14, P.stone3);
  hl(ctx, 55, 10, 7, P.stone1);
  box(ctx, 53, 2, 11, 3, P.stone3, STONE.o);
  thatchRoof(ctx, 2, 8, 76, 35, 9, 1);
  eave(ctx, 7, 42, 66);
  sideShadow(ctx, 74, 44, 36);
  // the one warm window, with curtains and a flower box
  windowAt(ctx, 13, 49, 15, 14, {
    inner: (c, x, y, w, h) => {
      rect(c, x, y, 2, h, P.teal2);
      rect(c, x + w - 2, y, 2, h, P.teal2);
      vl(c, x + 1, y, h, P.teal1);
      vl(c, x + w - 1, y, h, P.teal1);
    },
  });
  box(ctx, 12, 63, 17, 4, P.wood3, WOOD.o);
  hl(ctx, 13, 64, 15, P.wood4);
  for (let i = 0; i < 8; i++) {
    px(ctx, 13 + i * 2, 62, P.leaf3);
    if (i % 2) px(ctx, 13 + i * 2, 61, i % 4 === 1 ? P.petalPink : P.petalGold);
  }
  // the door with a paper note pinned to it
  doorAt(ctx, 33, 56, 14, 24, { round: true, frame: WOOD, leaf: tone('#1b140f', '#5a3a2a', '#6e4a36', '#865d45', '#9c7055') });
  rect(ctx, 37, 63, 6, 7, PAPER);
  hl(ctx, 38, 65, 4, P.muted);
  hl(ctx, 38, 67, 3, P.muted);
  px(ctx, 42, 69, '#c4baa4');
  px(ctx, 40, 62, '#e0474c');
  // doormat
  rect(ctx, 34, 78, 12, 2, P.teal1);
  hl(ctx, 34, 78, 12, P.teal2);
  for (let i = 35; i < 45; i += 2) px(ctx, i, 79, P.teal0);
  // potted plant
  box(ctx, 51, 73, 8, 7, P.clay2, CLAY.o);
  hl(ctx, 51, 73, 8, '#ad6450');
  hl(ctx, 52, 75, 6, CLAY.d);
  for (const [lx, ly] of [[54, 63], [51, 66], [57, 66], [53, 69], [57, 70], [50, 70]] as const) {
    ball(ctx, lx - 1, ly, 4, 4, LEAF);
  }
  px(ctx, 55, 62, P.petalPink);
  // ivy climbing the east corner
  for (let i = 0; i < 14; i++) {
    const iy = 46 + i * 2 + (i % 2);
    const ix = 66 + ((i * 3) % 5);
    px(ctx, ix, iy, i % 3 ? P.leaf3 : P.leaf4);
    px(ctx, ix + 1, iy + 1, P.leaf2);
  }
  bush(ctx, 59, 70, 13, 10, 6, P.petalLilac);
  bush(ctx, 8, 70, 13, 10, 8, P.petalGold);
}

function workshop(ctx: Ctx): void {
  wallPlaster(ctx, 4, 38, 88, 42, 5);
  plinth(ctx, 4, 77, 88);
  // timber frame
  const beam = (x: number, y: number, w: number, h: number): void => {
    rect(ctx, x, y, w, h, P.wood1);
    if (w > h) hl(ctx, x, y, w, P.wood2);
    else vl(ctx, x, y, h, P.wood2);
  };
  beam(4, 42, 88, 3);
  beam(4, 60, 20, 2);
  beam(60, 64, 32, 2);
  for (const x of [4, 20, 60, 89]) beam(x, 42, 3, 35);
  line(ctx, 7, 59, 19, 46, P.wood1);
  line(ctx, 63, 46, 75, 63, P.wood1);
  hipRoof(ctx, 1, 4, 94, 37, SHINGLE, 10, 13);
  dormer(ctx, 66, 8, 14, SHINGLE, PLASTER, false);
  eave(ctx, 5, 41, 86);
  sideShadow(ctx, 92, 43, 37);
  // big doors flung wide, showing a warm interior
  box(ctx, 31, 51, 18, 29, P.window, '#1a120c');
  rect(ctx, 32, 52, 16, 3, P.windowHot);
  rect(ctx, 32, 69, 16, 2, P.wood1);
  vl(ctx, 34, 71, 7, P.wood1);
  vl(ctx, 45, 71, 7, P.wood1);
  for (const [tx, th] of [[34, 5], [37, 7], [41, 4], [44, 6]] as const) {
    vl(ctx, tx, 57, th, P.wood1);
    px(ctx, tx - 1, 57 + th, P.wood1);
  }
  rect(ctx, 32, 78, 16, 2, P.windowDim);
  for (const [x, flip] of [[24, false], [49, true]] as const) {
    box(ctx, x, 51, 7, 29, P.wood2, WOOD.o);
    for (let j = 55; j < 78; j += 5) hl(ctx, x + 1, j, 5, P.wood1);
    vl(ctx, flip ? x + 5 : x + 1, 52, 27, P.wood3);
    line(ctx, x + 1, 77, x + 5, 56, P.wood1);
  }
  beam(22, 48, 36, 3);
  // a hand saw hanging on a nail
  px(ctx, 13, 47, P.ink);
  const blade: Span[] = [
    [9, 13],
    [6, 13],
    [3, 13],
    [0, 13],
    [0, 13],
  ];
  paintIn(ctx, 6, 49, blade, (cx, cy, e) => (cy === 4 ? (cx % 2 ? SILVER.d : P.ink2) : e ? SILVER.d : cy === 0 || cx < 3 ? SILVER.h : SILVER.l));
  paintIn(ctx, 18, 47, roundTop(6, 8), (cx, cy, e) => (e ? WOOD.o : cx > 1 && cx < 4 && cy > 2 && cy < 6 ? P.wood1 : P.clay2));
  // a sawhorse with a plank across it
  for (const lx of [6, 17]) {
    line(ctx, lx + 2, 71, lx, 79, P.wood3);
    line(ctx, lx + 2, 71, lx + 4, 79, P.wood2);
  }
  box(ctx, 3, 68, 22, 4, P.wood4, WOOD.o);
  hl(ctx, 4, 69, 20, '#a58468');
  vl(ctx, 14, 69, 2, WOOD.o);
  px(ctx, 13, 67, '#c9b08a');
  px(ctx, 15, 67, '#c9b08a');
  // the lantern and the window
  wallLantern(ctx, 51, 45);
  windowAt(ctx, 66, 48, 15, 13);
  // planks leaning against the wall
  for (let i = 0; i < 4; i++) {
    const x = 81 + i * 2;
    line(ctx, x, 79, x + 4, 50 + i * 3, i % 2 ? P.wood3 : P.wood4);
    line(ctx, x + 1, 79, x + 5, 50 + i * 3, P.wood2);
  }
}

function readingRoom(ctx: Ctx): void {
  wallBoards(ctx, 4, 36, 72, 44, 8, SAGE);
  plinth(ctx, 4, 77, 72);
  hipRoof(ctx, 1, 4, 78, 36, MOSS, 10, 17);
  eave(ctx, 5, 40, 70);
  sideShadow(ctx, 76, 42, 38);
  // the round window
  const R = 17;
  const wx = 9;
  const wy = 46;
  shape(ctx, wx - 1, wy - 1, oval(R + 2, R + 2), P.wood4, WOOD.o);
  shape(ctx, wx + 1, wy + 1, oval(R - 2, R - 2), P.window, P.wood1);
  paintIn(ctx, wx + 1, wy + 1, oval(R - 2, R - 2), (cx, cy, e) => {
    if (e) return null;
    if (cx + cy < 6) return P.windowHot;
    if (cy > 9 && cy < 13) return BOOKS[(cx * 5) % BOOKS.length]!;
    if (cy === 13) return P.wood1;
    return null;
  });
  vl(ctx, wx + 8, wy + 1, R - 2, P.wood2);
  hl(ctx, wx + 1, wy + 8, R - 2, P.wood2);
  doorAt(ctx, 33, 56, 14, 24, { round: true, frame: WOOD, leaf: DARKWOOD, glass: true });
  // the idea lamp: a big light bulb on a curly bracket
  hl(ctx, 50, 45, 9, P.ink);
  px(ctx, 50, 44, P.ink);
  px(ctx, 51, 43, P.ink);
  vl(ctx, 57, 45, 3, P.ink);
  box(ctx, 55, 47, 5, 3, METAL.l, METAL.o);
  shape(ctx, 53, 49, oval(9, 9), '#ffe58a', '#6a5212');
  px(ctx, 55, 51, P.white);
  px(ctx, 56, 51, P.white);
  px(ctx, 55, 52, P.white);
  line(ctx, 56, 54, 57, 53, P.amber);
  px(ctx, 58, 54, P.amber);
  px(ctx, 59, 53, P.amber);
  // books: a stack by the door and a little bench with one open
  bookStack(ctx, 23, 80, [
    [0, 9, 4],
    [1, 8, 0],
    [0, 9, 5],
  ]);
  box(ctx, 52, 72, 20, 3, P.wood4, WOOD.o);
  for (const x of [54, 68]) rect(ctx, x, 75, 2, 5, P.wood1);
  rect(ctx, 58, 70, 4, 2, PAPER);
  rect(ctx, 63, 70, 4, 2, PAPER);
  vl(ctx, 62, 70, 2, P.muted);
  hl(ctx, 58, 72, 9, BOOKS[1]!);
}

function locksmith(ctx: Ctx): void {
  wallBrick(ctx, 3, 36, 58, 44, 4);
  plinth(ctx, 3, 77, 58);
  hipRoof(ctx, 0, 4, 64, 36, SLATE, 9, 19);
  eave(ctx, 4, 40, 56);
  sideShadow(ctx, 61, 42, 38);
  doorAt(ctx, 17, 56, 14, 24, { frame: STONE, leaf: DARKWOOD, knob: 'l', glass: true });
  // a lantern by the door
  wallLantern(ctx, 6, 50);
  // a window full of padlocks hanging from two rails
  windowAt(ctx, 36, 52, 21, 20, {
    frame: DARKWOOD,
    bars: 'none',
    inner: (c, x, y, w) => {
      for (const ry of [y + 1, y + 9]) {
        hl(c, x, ry, w, P.wood1);
        for (let i = 0; i < 3; i++) stamp(c, PADLOCK, (i + (ry > y + 1 ? 1 : 0)) % 2 ? 'silver' : 'gold', x + 1 + i * 6, ry + 1);
      }
    },
  });
  // the big key sign, hanging from an iron bracket
  hl(ctx, 34, 41, 26, P.ink);
  px(ctx, 59, 40, P.ink);
  px(ctx, 60, 41, P.ink);
  px(ctx, 38, 42, P.ink);
  px(ctx, 54, 42, P.ink);
  const kx = 35;
  const ky = 43;
  shape(ctx, kx, ky, oval(9, 9), GOLD.l, GOLD.o);
  paintIn(ctx, kx, ky, oval(9, 9), (cx, cy, e) => (!e && cx + cy > 9 ? GOLD.m : null));
  shape(ctx, kx + 3, ky + 3, oval(3, 3), BRICK.b);
  rect(ctx, kx + 8, ky + 3, 13, 3, GOLD.l);
  hl(ctx, kx + 8, ky + 2, 13, GOLD.o);
  hl(ctx, kx + 8, ky + 6, 13, GOLD.o);
  hl(ctx, kx + 8, ky + 3, 13, GOLD.h);
  hl(ctx, kx + 8, ky + 5, 13, GOLD.m);
  vl(ctx, kx + 21, ky + 2, 5, GOLD.o);
  box(ctx, kx + 14, ky + 6, 3, 4, GOLD.m, GOLD.o);
  box(ctx, kx + 18, ky + 6, 3, 3, GOLD.m, GOLD.o);
  px(ctx, kx + 2, ky + 2, GOLD.h);
}

function archive(ctx: Ctx): void {
  wallStone(ctx, 4, 36, 72, 44, 14, PALE, P.stone1);
  plinth(ctx, 4, 76, 72, 4);
  hipRoof(ctx, 1, 4, 78, 36, COPPER, 10, 23);
  eave(ctx, 5, 40, 70);
  sideShadow(ctx, 76, 42, 38);
  // pilasters
  for (const x of [4, 28, 48, 72]) {
    rect(ctx, x, 42, 4, 34, P.stone4);
    vl(ctx, x, 42, 34, PALE.o);
    vl(ctx, x + 3, 42, 34, P.stone3);
    rect(ctx, x - 1, 42, 6, 2, '#878e9c');
    hl(ctx, x - 1, 44, 6, PALE.o);
  }
  // windows with filing drawers
  for (const wx of [9, 55]) {
    windowAt(ctx, wx, 49, 16, 17, {
      frame: STONE,
      bars: 'none',
      inner: (c, x, y, w, h) => {
        // a shelf of labelled box files above two filing cabinets
        for (let i = 0; i < 5; i++) {
          const bx = x + 1 + i * 2;
          rect(c, bx, y + 1, 2, 4, i % 2 ? SLATE.l : COPPER.m);
          px(c, bx, y + 2, PAPER);
        }
        hl(c, x, y + 5, w, P.wood1);
        for (const cx0 of [x, x + 6]) {
          box(c, cx0, y + 6, 6, h - 6, '#b3a385', '#4a3f30');
          vl(c, cx0 + 1, y + 7, h - 8, '#d6c7a4');
          for (let d = 0; d < 2; d++) {
            const dy = y + 7 + d * 3;
            hl(c, cx0 + 2, dy, 2, P.white);
            hl(c, cx0 + 2, dy + 1, 2, '#3a3128');
            if (d === 0) hl(c, cx0 + 1, dy + 2, 4, '#7d6e56');
          }
        }
      },
    });
  }
  // a plaque above the door
  box(ctx, 33, 45, 14, 7, GOLD.d, GOLD.o);
  hl(ctx, 35, 47, 10, GOLD.l);
  hl(ctx, 35, 49, 7, GOLD.l);
  doorAt(ctx, 33, 55, 14, 25, { frame: PALE, leaf: DARKWOOD, glass: true });
  // tidy topiaries
  for (const x of [21, 51]) {
    box(ctx, x, 74, 6, 6, P.stone3, STONE.o);
    hl(ctx, x + 1, 75, 4, P.stone4);
    ball(ctx, x - 1, 66, 8, 8, LEAF);
  }
}

function watchtower(ctx: Ctx): void {
  // back legs, front legs, braces, ladder
  for (const x of [11, 34]) {
    rect(ctx, x, 32, 3, 36, P.wood1);
    vl(ctx, x, 32, 36, WOOD.o);
  }
  line(ctx, 14, 40, 33, 60, P.wood0);
  line(ctx, 14, 60, 33, 40, P.wood0);
  for (const x of [4, 39]) {
    rect(ctx, x, 32, 5, 54, P.wood3);
    vl(ctx, x, 32, 54, WOOD.o);
    vl(ctx, x + 4, 32, 54, WOOD.o);
    vl(ctx, x + 1, 32, 54, P.wood4);
    vl(ctx, x + 3, 32, 54, P.wood2);
  }
  for (const [y0, y1] of [[36, 58], [60, 82]] as const) {
    line(ctx, 9, y0, 38, y1, P.wood2);
    line(ctx, 9, y0 + 1, 38, y1 + 1, WOOD.o);
    line(ctx, 9, y1, 38, y0, P.wood3);
    line(ctx, 9, y1 + 1, 38, y0 + 1, WOOD.o);
  }
  for (const x of [2, 37]) box(ctx, x, 83, 9, 5, P.stone3, STONE.o);
  for (const x of [19, 27]) {
    vl(ctx, x, 30, 58, P.wood4);
    vl(ctx, x + 1, 30, 58, P.wood1);
  }
  for (let y = 34; y < 87; y += 4) hl(ctx, 20, y, 7, P.wood3);
  // the lookout: back wall, roof posts, lantern, railing and deck
  wallBoards(ctx, 6, 13, 36, 15, 3, DARKWOOD);
  for (const x of [4, 41]) box(ctx, x, 11, 3, 18, P.wood3, WOOD.o);
  vl(ctx, 24, 12, 3, P.ink);
  box(ctx, 21, 15, 7, 9, P.windowHot, '#2a1d10');
  rect(ctx, 22, 16, 5, 7, P.window);
  rect(ctx, 23, 18, 3, 4, P.windowHot);
  px(ctx, 24, 19, P.white);
  hl(ctx, 21, 14, 7, P.wood1);
  hl(ctx, 21, 24, 7, P.wood1);
  hl(ctx, 3, 20, 42, P.wood4);
  hl(ctx, 3, 21, 42, WOOD.o);
  for (let x = 3; x < 46; x += 6) {
    if (x > 19 && x < 29) continue;
    vl(ctx, x, 22, 6, P.wood3);
  }
  box(ctx, 1, 27, 46, 6, P.wood3, WOOD.o);
  hl(ctx, 2, 28, 44, P.wood4);
  for (let x = 5; x < 44; x += 6) vl(ctx, x, 29, 3, P.wood2);
  hl(ctx, 2, 33, 44, SHADOW);
  hipRoof(ctx, 1, 1, 46, 13, SHINGLE, 10, 29);
  // a little teal pennant on top
  vl(ctx, 24, 0, 2, P.ink);
  rect(ctx, 25, 0, 3, 1, P.lampTeal);
}

// ------------------------------------------------------------------ structures

/** The gate, lettered DALIL over VILLAGE, or in Arabic with the wordmark on one line. */
function gate(ctx: Ctx, arabic: boolean): void {
  // posts on stone footings
  for (const x of [3, 68]) {
    rect(ctx, x, 10, 9, 40, P.wood3);
    vl(ctx, x, 10, 40, WOOD.o);
    vl(ctx, x + 8, 10, 40, WOOD.o);
    vl(ctx, x + 1, 10, 40, P.wood4);
    vl(ctx, x + 6, 10, 40, P.wood2);
    vl(ctx, x + 7, 10, 40, P.wood1);
    box(ctx, x - 2, 48, 13, 8, P.stone3, STONE.o);
    hl(ctx, x - 1, 49, 11, P.stone4);
    hl(ctx, x - 1, 53, 11, P.stone2);
  }
  // crossbeam with a little shingle cap
  hipRoof(ctx, 0, 0, 80, 8, SHINGLE, 3, 31);
  box(ctx, 1, 8, 78, 5, P.wood3, WOOD.o);
  hl(ctx, 2, 9, 76, P.wood4);
  hl(ctx, 2, 11, 76, P.wood2);
  rect(ctx, 12, 15, 56, 2, P.wood2);
  hl(ctx, 12, 17, 56, WOOD.o);
  // the banner: two lines in English; in Arabic one line, so a little wider and shorter
  const bw = arabic ? WORDMARK.w + 10 : 46;
  const bh = arabic ? WORDMARK.h + 6 : 21;
  const bx = Math.floor((80 - bw) / 2);
  const by = 17;
  rect(ctx, bx, by, bw, bh, P.teal0);
  vl(ctx, bx, by, bh, TEAL.o);
  vl(ctx, bx + bw - 1, by, bh, TEAL.o);
  hl(ctx, bx + 1, by + 1, bw - 2, P.teal2);
  vl(ctx, bx + 1, by + 1, bh - 1, P.teal1);
  for (let i = 0; i < bw; i++) {
    const notch = i % 6 === 2 || i % 6 === 3;
    if (notch) px(ctx, bx + i, by + bh - 1, TEAL.o);
    else px(ctx, bx + i, by + bh, P.teal0);
  }
  if (arabic) {
    // قرية in teal and دليل in white, as VILLAGE and DALIL are in English
    drawWordmark(ctx, bx + Math.floor((bw - WORDMARK.w) / 2), by + 3, P.lampTealHot, P.white);
  } else {
    const top = 'DALIL';
    const bottom = 'VILLAGE';
    drawText(ctx, top, bx + Math.floor((bw - textWidth(top)) / 2), by + 3, P.white);
    drawText(ctx, bottom, bx + Math.floor((bw - textWidth(bottom)) / 2), by + 12, P.lampTealHot);
  }
  for (const x of [bx + 2, bx + bw - 3]) px(ctx, x, by, P.ink);
  // teal lanterns on the posts
  for (const x of [5, 70]) {
    rect(ctx, x + 1, 20, 3, 1, P.ink);
    box(ctx, x, 21, 5, 7, P.lampTealHot, '#0b2a26');
    vl(ctx, x + 2, 22, 5, P.lampCore);
    hl(ctx, x, 28, 5, P.ink);
  }
}

function fountain(ctx: Ctx, frame: number): void {
  const OX = 1;
  const OY = 18;
  const OW = 46;
  const OH = 28;
  const D = 7;
  const outer = oval(OW, OH);
  // the basin's curved front face
  for (let i = 0; i < OW; i++) {
    let b = -1;
    for (let r = OH - 1; r >= OH / 2; r--) {
      const s = outer[r]!;
      if (i >= s[0] && i < s[1]) {
        b = r;
        break;
      }
    }
    if (b < 0) continue;
    const t = i / OW;
    const c = t < 0.22 ? P.stone3 : t < 0.7 ? P.stone2 : P.stone1;
    vl(ctx, OX + i, OY + b, D, c);
    if ((i + 3) % 8 === 0) vl(ctx, OX + i, OY + b + 1, D - 2, P.stone0);
    px(ctx, OX + i, OY + b + D, STONE.o);
    if (i === 0 || i === OW - 1) vl(ctx, OX + i, OY + b, D, STONE.o);
  }
  // the rim
  paintIn(ctx, OX, OY, outer, (cx, cy, e) => (e ? STONE.o : cx + cy * 1.6 < 22 ? P.stone4 : cx > OW - 9 ? P.stone2 : P.stone3));
  // the water: still and mirror-like, with the far inner wall showing
  const IX = 5;
  const IY = 21;
  const IW = 38;
  const IH = 21;
  paintIn(ctx, IX, IY, oval(IW, IH), (cx, cy, e) => {
    if (e) return P.stone1;
    if (cy < 3) return P.stone1;
    if (cy < 5) return P.water0;
    if (cy === 10 || cy === 11) return Math.abs(cx - IW / 2) < 14 ? P.water3 : P.water2;
    return cy < 10 ? P.water2 : cy > 16 ? P.water1 : P.water2;
  });
  for (const [sx, sy] of [[16, 27], [33, 26], [30, 39]] as const) px(ctx, sx, sy, P.white);
  // the moon, reflected
  vl(ctx, 10, 28, 3, '#f5e6b0');
  px(ctx, 11, 27, '#f5e6b0');
  px(ctx, 11, 31, '#f5e6b0');
  px(ctx, 11, 28, '#d9c88f');
  // the teal shimmer drifting across the mirror
  const shimmer = [
    [9, 32, 5],
    [14, 36, 4],
    [30, 34, 6],
  ] as const;
  for (let i = 0; i < 3; i++) {
    const [sx, sy, sw] = shimmer[i]!;
    hl(ctx, sx + ((frame + i) % 3) * 2, sy, sw, P.sparkle);
  }
  // the spout: a small pedestal, its reflection and a gentle jet
  rect(ctx, 22, 36, 4, 4, P.water0);
  px(ctx, 23, 40, P.water0);
  box(ctx, 21, 26, 6, 11, P.stone3, STONE.o);
  vl(ctx, 22, 27, 9, P.stone4);
  vl(ctx, 25, 27, 9, P.stone2);
  const rip = [
    [19, 37, 10],
    [17, 38, 14],
    [18, 37, 12],
  ][frame]!;
  hl(ctx, rip[0]!, rip[1]!, rip[2]!, P.foam);
  shape(ctx, 17, 21, oval(14, 6), P.stone3, STONE.o);
  hl(ctx, 19, 23, 10, P.water3);
  hl(ctx, 20, 22, 8, P.stone4);
  const jet = [7, 5, 6][frame]!;
  vl(ctx, 24, 22 - jet, jet, P.foam);
  px(ctx, 24, 21 - jet, P.white);
  const drops = [
    [[21, 17], [27, 18], [19, 20]],
    [[20, 19], [28, 16], [29, 20]],
    [[22, 15], [26, 20], [18, 19]],
  ][frame]!;
  for (const [dx, dy] of drops) px(ctx, dx!, dy!, P.foam);
}

function monument(ctx: Ctx): void {
  // balloons tied to the plinth
  const balloons = [
    [1, 3, tone('#3a0d10', '#a8343a', '#e0474c', '#f07a7e', '#ffc4c4'), 5, 30],
    [24, 1, tone('#0f1f40', '#2c5cb0', '#3d7be0', '#78a6f0', '#cfe0ff'), 27, 30],
    [5, 13, tone('#3d2f08', '#c4a030', P.petalGold, '#ffe9a8', '#fff8dc'), 9, 30],
    [22, 11, tone('#0d3520', '#2a9d57', P.live, '#8af0b0', '#d4ffe4'), 23, 30],
  ] as const;
  for (const [bx, by, t, tx, ty] of balloons) {
    line(ctx, bx + 3, by + 8, tx, ty, '#9aa0ab');
    ball(ctx, bx, by, 7, 8, t);
    px(ctx, bx + 3, by + 8, t.d);
  }
  // the plinth
  box(ctx, 2, 48, 28, 8, P.stone2, STONE.o);
  hl(ctx, 3, 49, 26, P.stone4);
  box(ctx, 5, 30, 22, 19, P.stone3, STONE.o);
  hl(ctx, 6, 31, 20, P.stone4);
  hl(ctx, 6, 32, 20, P.stone4);
  vl(ctx, 25, 33, 15, P.stone2);
  hl(ctx, 6, 47, 20, P.stone2);
  box(ctx, 9, 37, 14, 8, GOLD.d, GOLD.o);
  hl(ctx, 11, 39, 10, GOLD.l);
  hl(ctx, 11, 41, 7, GOLD.l);
  // the trophy
  const tx = 10;
  const ty = 13;
  for (const hx of [tx, tx + 9]) {
    box(ctx, hx, ty + 1, 3, 6, GOLD.d, GOLD.o);
    px(ctx, hx + 1, ty + 2, P.stone1);
    px(ctx, hx + 1, ty + 3, P.stone1);
    px(ctx, hx + 1, ty + 4, P.stone1);
  }
  paintIn(ctx, tx + 2, ty, roundTop(8, 9).reverse(), (cx, _cy, e) => (e ? GOLD.o : cx < 2 ? GOLD.h : cx < 4 ? GOLD.l : cx < 6 ? GOLD.m : GOLD.d));
  hl(ctx, tx + 3, ty + 1, 6, GOLD.h);
  rect(ctx, tx + 5, ty + 9, 2, 3, GOLD.m);
  px(ctx, tx + 5, ty + 9, GOLD.l);
  box(ctx, tx + 3, ty + 12, 6, 3, GOLD.m, GOLD.o);
  box(ctx, tx + 2, ty + 14, 8, 3, P.wood1, WOOD.o);
}

function retiredBench(ctx: Ctx): void {
  // backrest and seat
  for (const y of [11, 15]) {
    box(ctx, 1, y, 62, 3, P.wood3, WOOD.o);
    hl(ctx, 2, y + 1, 60, P.wood4);
  }
  for (const x of [3, 21, 42, 59]) rect(ctx, x, 11, 2, 19, P.wood1);
  // a glass of tea on its saucer at the far end, still steaming a little
  hl(ctx, 6, 15, 7, '#d8d2c4');
  hl(ctx, 7, 16, 5, '#a9a296');
  hl(ctx, 8, 8, 3, '#cfe9f5');
  rect(ctx, 8, 9, 3, 2, '#c0702a');
  px(ctx, 9, 11, '#a8561e');
  rect(ctx, 8, 12, 3, 3, '#c0702a');
  px(ctx, 8, 12, '#e8a050');
  px(ctx, 9, 5, P.muted);
  px(ctx, 10, 4, P.muted);
  px(ctx, 9, 3, P.muted);
  // the open tawla board: the lid leans on the backrest, the checkers wait on the seat
  box(ctx, 39, 2, 24, 13, '#6b3f22', WOOD.o);
  rect(ctx, 40, 3, 22, 11, '#e6d3a8');
  rect(ctx, 50, 3, 2, 11, '#6b3f22');
  const POINTS = ['#a83a32', '#2f4a3a'];
  for (let i = 0; i < 6; i++) {
    const x = (i < 3 ? 41 : 52) + (i % 3) * 3;
    const top = POINTS[i % 2]!;
    const bottom = POINTS[(i + 1) % 2]!;
    hl(ctx, x, 3, 3, top);
    px(ctx, x + 1, 4, top);
    px(ctx, x + 1, 5, top);
    hl(ctx, x, 13, 3, bottom);
    px(ctx, x + 1, 12, bottom);
    px(ctx, x + 1, 11, bottom);
  }
  box(ctx, 39, 14, 24, 3, '#7a4a2a', WOOD.o);
  hl(ctx, 40, 15, 22, '#9a6236');
  // checkers in little stacks, and the two dice
  for (const [x, c] of [[41, '#f4f1ea'], [44, '#f4f1ea'], [53, '#2a2224'], [56, '#2a2224'], [47, '#2a2224']] as const) {
    hl(ctx, x, 13, 2, c);
    hl(ctx, x, 14, 2, c);
  }
  for (const x of [33, 36]) {
    rect(ctx, x, 13, 2, 2, '#f4f1ea');
    px(ctx, x + (x === 33 ? 0 : 1), 13, '#2a2224');
  }
  box(ctx, 0, 21, 64, 4, P.wood4, WOOD.o);
  hl(ctx, 1, 22, 62, '#a58468');
  for (const x of [2, 20, 43, 60]) rect(ctx, x, 25, 2, 5, P.wood1);
}

function blueprintTable(ctx: Ctx): void {
  // legs
  for (const x of [3, 27]) rect(ctx, x, 14, 2, 10, P.wood1);
  hl(ctx, 4, 20, 24, P.wood2);
  // the tilted top with a blueprint
  box(ctx, 0, 2, 32, 13, P.wood3, WOOD.o);
  rect(ctx, 2, 3, 28, 10, '#2c5fa3');
  hl(ctx, 2, 3, 28, '#3f78c4');
  for (let i = 4; i < 30; i += 4) for (let j = 5; j < 13; j += 3) px(ctx, i, j, '#4a83cf');
  // a little house plan
  rect(ctx, 7, 7, 10, 5, '#cfe3ff');
  rect(ctx, 8, 8, 8, 3, '#2c5fa3');
  line(ctx, 6, 7, 12, 4, '#cfe3ff');
  line(ctx, 12, 4, 18, 7, '#cfe3ff');
  vl(ctx, 12, 8, 3, '#cfe3ff');
  // ruler and pencil
  rect(ctx, 3, 13, 18, 2, '#e6d9b8');
  for (let i = 4; i < 21; i += 2) px(ctx, i, 13, P.wood1);
  line(ctx, 21, 11, 27, 5, '#f5d14a');
  line(ctx, 22, 11, 28, 5, '#d9a92a');
  px(ctx, 20, 12, P.ink);
  px(ctx, 28, 4, '#f0a6c8');
}

function signpost(ctx: Ctx): void {
  rect(ctx, 7, 6, 3, 22, P.wood2);
  vl(ctx, 7, 6, 22, P.wood3);
  vl(ctx, 9, 6, 22, P.wood1);
  rect(ctx, 6, 26, 5, 2, SHADOW_SOFT);
  const s: Span[] = [
    [0, 11],
    [0, 12],
    [0, 13],
    [0, 14],
    [0, 13],
    [0, 12],
    [0, 11],
  ];
  shape(ctx, 1, 8, s, P.wood4, WOOD.o);
  hl(ctx, 2, 9, 9, '#a58468');
  hl(ctx, 3, 11, 6, P.wood2);
  hl(ctx, 3, 13, 8, P.wood2);
  rect(ctx, 6, 4, 5, 2, P.wood1);
}

function noticeboard(ctx: Ctx): void {
  for (const x of [4, 26]) rect(ctx, x, 22, 2, 12, P.wood1);
  box(ctx, 1, 4, 30, 20, P.wood1, WOOD.o);
  rect(ctx, 2, 5, 28, 2, P.wood3);
  hl(ctx, 2, 22, 28, P.wood2);
  hipRoof(ctx, 0, 0, 32, 6, SHINGLE, 2, 37);
  // The Monthly Dalil, front page
  box(ctx, 4, 8, 12, 14, PAPER, '#6b6356');
  rect(ctx, 5, 9, 10, 2, P.ink2);
  hl(ctx, 5, 12, 10, P.muted);
  rect(ctx, 5, 14, 5, 4, '#4a8f86');
  for (const y of [14, 16, 18, 20]) hl(ctx, 11, y, 4, '#8b857a');
  hl(ctx, 5, 19, 5, '#8b857a');
  hl(ctx, 5, 20, 5, '#8b857a');
  px(ctx, 10, 8, '#e0474c');
  // other notes
  box(ctx, 18, 7, 9, 7, P.white, P.muted);
  hl(ctx, 19, 9, 6, P.muted);
  hl(ctx, 19, 11, 4, P.muted);
  px(ctx, 22, 7, P.lampTeal);
  box(ctx, 19, 15, 8, 6, P.petalGold, '#8a7030');
  hl(ctx, 20, 17, 5, '#8a7030');
  px(ctx, 23, 15, '#e0474c');
}

// ------------------------------------------------------------------ the catalogue

export const PLACE_ART: Record<StyleId, PlaceArt> = {
  library: {
    paint: framed(80, library),
    lights: [warm(15, 60, 22), warm(65, 60, 22), warm(40, 20, 16), warm(40, 61, 12)],
    statusLamp: { x: 52, y: 61 },
  },
  studio: {
    paint: framed(80, studio),
    lights: [warm(40, 21, 26), warm(14, 55, 22), warm(40, 59, 12)],
    statusLamp: { x: 28, y: 64 },
  },
  'bridge-house': {
    paint: framed(80, bridgeHouse),
    lights: [warm(28, 40, 18), warm(51, 40, 18)],
    statusLamp: { x: 40, y: 50 },
  },
  'power-plant': {
    paint: framed(80, powerPlant),
    lights: [
      { x: 40, y: 59, radius: 26, color: 'teal' },
      { x: 17, y: 73, radius: 12, color: 'teal' },
      warm(65, 69, 18),
      { x: 51, y: 77, radius: 8, color: 'green' },
      warm(40, 67, 12),
    ],
    statusLamp: { x: 52, y: 71 },
  },
  'water-tower': {
    paint: framed(80, waterTower),
    lights: [warm(25, 82, 18), { x: 40, y: 1, radius: 14, color: 'teal' }, { x: 40, y: 25, radius: 14, color: 'teal' }],
    statusLamp: { x: 53, y: 83 },
  },
  'mirror-shop': {
    paint: framed(80, mirrorShop),
    lights: [warm(18, 61, 22), warm(61, 61, 22), { x: 40, y: 42, radius: 14, color: 'white' }, warm(40, 61, 12)],
    statusLamp: { x: 40, y: 55 },
  },
  'market-stall': {
    paint: framed(80, marketStall),
    lights: [{ x: 40, y: 49, radius: 26, color: 'warm', flicker: true }],
    statusLamp: { x: 28, y: 71 },
  },
  house: {
    paint: framed(80, house),
    lights: [warm(20, 56, 22)],
  },
  workshop: {
    paint: framed(96, workshop),
    lights: [warm(40, 64, 26), warm(73, 54, 20), { x: 55, y: 51, radius: 18, color: 'warm', flicker: true }, warm(73, 22, 14)],
  },
  'reading-room': {
    paint: framed(80, readingRoom),
    lights: [warm(17, 54, 22), { x: 57, y: 53, radius: 22, color: 'amber' }, warm(40, 61, 12)],
  },
  locksmith: {
    paint: framed(64, locksmith),
    lights: [warm(46, 62, 22), { x: 10, y: 56, radius: 18, color: 'warm', flicker: true }, warm(24, 61, 12)],
  },
  archive: {
    paint: framed(80, archive),
    lights: [warm(17, 57, 20), warm(63, 57, 20), warm(40, 59, 12)],
  },
  watchtower: {
    paint: framed(48, watchtower),
    lights: [{ x: 24, y: 19, radius: 30, color: 'warm', flicker: true }],
  },
  gate: {
    paint: framed(80, (ctx) => gate(ctx, false)),
    paintAr: framed(80, (ctx) => gate(ctx, true)),
    lights: [
      { x: 7, y: 24, radius: 26, color: 'teal' },
      { x: 72, y: 24, radius: 26, color: 'teal' },
    ],
  },
  fountain: {
    paint: framed(48, fountain),
    lights: [{ x: 24, y: 32, radius: 28, color: 'teal' }],
  },
  monument: {
    paint: framed(32, monument),
    lights: [{ x: 16, y: 19, radius: 16, color: 'amber' }],
  },
  'retired-bench': {
    paint: framed(64, retiredBench),
    lights: [],
  },
  'blueprint-table': {
    paint: framed(32, blueprintTable),
    lights: [],
  },
  signpost: {
    paint: framed(16, signpost),
    lights: [],
  },
  noticeboard: {
    paint: framed(32, noticeboard),
    lights: [],
  },
};
