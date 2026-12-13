// The ground painter (see TerrainPainter in types.ts): grass, flowers, cobbled
// roads, the slate plaza, water in three frames, bridges, hedges, fences and sand.
//
// How it works. The whole map is worked out in a pixel buffer first (one colour
// index per pixel), so every edge can look at its neighbours. Grass, road, sand and
// water blend into each other along soft, slightly irregular lines; the plaza and
// bridges keep straight edges; hedges and fences stand on the ground around them.
// The buffer is then drawn with fillRect as rectangles, commonest colour first, so a
// colour's rectangles may run over the rarer colours painted after it. Only the water
// moves, so the rest is worked out once per grid and reused for the other two frames.
import type { TerrainKind } from '../world/catalog.ts';
import type { TerrainPainter } from './types.ts';
import { TILE } from '../world/catalog.ts';
import { hash2, rng } from './draw.ts';
import { P } from './palette.ts';

const T = TILE;

// ------------------------------------------------------------------ colours

const COLORS: string[] = [];
function col(hex: string): number {
  const i = COLORS.indexOf(hex);
  if (i >= 0) return i;
  COLORS.push(hex);
  return COLORS.length - 1;
}

// Grass, darkest to lightest.
const GD = col('#10241d');
const G0 = col(P.grass0);
const G1 = col(P.grass1);
const G2 = col(P.grass2);
const G3 = col(P.grass3);
const G4 = col(P.grass4);
/** Between grass1 and grass2: the soft darker patches. */
const GP = col('#1f4037');
// Flowers: petal, petal shade.
const PINK = col(P.petalPink);
const PINK_D = col('#c47a9e');
const GOLD = col(P.petalGold);
const GOLD_D = col('#c79f4c');
const LILAC = col(P.petalLilac);
const LILAC_D = col('#8a7ad0');
const TEAL = col(P.petalTeal);
const TEAL_D = col('#24a393');
const CREAM = col('#fff4d8');
// Cobbles.
const RD = col('#221f1c');
const R0 = col(P.road0);
const R1 = col(P.road1);
const R2 = col(P.road2);
const R3 = col(P.road3);
const R4 = col('#645e55');
// Plaza slabs and kerb stones.
const Z0 = col(P.plaza0);
const Z1 = col(P.plaza1);
const Z2 = col(P.plaza2);
const Z3 = col(P.plaza3);
const K0 = col(P.ink3);
const K1 = col(P.stone0);
const K2 = col(P.stone1);
const K3 = col(P.stone2);
const K4 = col(P.stone3);
// Water.
const WD = col('#0a2230');
const W0 = col(P.water0);
const W1 = col(P.water1);
const W2 = col(P.water2);
const W3 = col(P.water3);
const W4 = col('#2b7386');
const FOAM = col(P.foam);
const SPARK = col(P.sparkle);
// Sand.
const SOIL = col(P.soil);
const S0 = col(P.sand0);
const S1 = col(P.sand1);
const S2 = col(P.sand2);
const S3 = col('#93805f');
// Hedge leaves.
const LD = col('#0b1f17');
const L0 = col(P.leaf0);
const L1 = col(P.leaf1);
const L2 = col(P.leaf2);
const L3 = col(P.leaf3);
const L4 = col(P.leaf4);
// Wood.
const OD = col('#1c1510');
const O0 = col(P.wood0);
const O1 = col(P.wood1);
const O2 = col(P.wood2);
const O3 = col(P.wood3);
const O4 = col(P.wood4);

/** One step darker, for cast shadows. */
const DARK = new Uint8Array(COLORS.length);
for (let i = 0; i < DARK.length; i++) DARK[i] = i;
for (const ramp of [
  [GD, G0, G1, G2, G3, G4],
  [G0, G1, GP],
  [RD, R0, R1, R2, R3, R4],
  [K0, Z0, Z1, Z2, Z3],
  [K0, K1, K2, K3, K4],
  [WD, W0, W1, W2, W3, W4],
  [SOIL, S0, S1, S2, S3],
  [LD, L0, L1, L2, L3, L4],
  [OD, O0, O1, O2, O3, O4],
  [G1, PINK_D, PINK],
  [G1, GOLD_D, GOLD],
  [G1, LILAC_D, LILAC],
  [G1, TEAL_D, TEAL],
]) {
  for (let i = 1; i < ramp.length; i++) DARK[ramp[i]!] = ramp[i - 1]!;
}
DARK[FOAM] = W3;
DARK[SPARK] = W3;
DARK[CREAM] = GOLD_D;

// ------------------------------------------------------------ kinds, materials

const K_GRASS = 0;
const K_FLOWERS = 1;
const K_ROAD = 2;
const K_PLAZA = 3;
const K_WATER = 4;
const K_BRIDGE = 5;
const K_HEDGE = 6;
const K_FENCE = 7;
const K_SAND = 8;
const KIND: Record<TerrainKind, number> = {
  grass: K_GRASS,
  flowers: K_FLOWERS,
  road: K_ROAD,
  plaza: K_PLAZA,
  water: K_WATER,
  bridge: K_BRIDGE,
  hedge: K_HEDGE,
  fence: K_FENCE,
  sand: K_SAND,
};

// The ground under each pixel.
const M_GRASS = 0;
const M_ROAD = 1;
const M_SAND = 2;
const M_WATER = 3;
const M_PLAZA = 4;
const M_NONE = 9;
/** The ground each kind stands on; hedges and fences take theirs from their neighbours. */
const MAT_OF = [M_GRASS, M_GRASS, M_ROAD, M_PLAZA, M_WATER, M_WATER, M_NONE, M_NONE, M_SAND];

/** Edges: how far each ground reaches over its neighbour, and how much its edge wanders. */
const SHARP = 2;
const BIAS = [0.1, 0, 0.03, -0.12, 0];
const AMP = [0.13, 0.05, 0.11, 0.05, 0];

interface Work {
  cols: number;
  rows: number;
  W: number;
  H: number;
  /** Terrain kind per tile. */
  kind: Uint8Array;
  /** Ground material per tile. */
  base: Uint8Array;
  /** Per tile: a bit for every material found among its pixels. */
  mats: Uint8Array;
  /** Ground material per pixel. */
  mat: Uint8Array;
  /** Colour per pixel. */
  buf: Uint8Array;
  /** 1 where the water animation must not paint (banks, bridges, shadows). */
  still: Uint8Array;
  /** Scratch masks for the things standing on the ground and their shadows. */
  mask: Uint8Array;
  done: Uint8Array;
  /** Quarter tiles (8 x 8 px) where two or more grounds meet: x, y, a bit for each ground in it. */
  mixed: number[];
}

// ------------------------------------------------------------------ randomness

/** The current stream of random numbers: see reseed. */
let rand = rng(1);

/** Starts a stable stream of random numbers for one spot on the map. */
function reseed(a: number, b: number, salt: number): void {
  rand = rng(Math.floor(hash2(a, b, salt) * 4294967296));
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

/** Smooth value noise: at(x, y) in [0, 1). */
interface Noise {
  at(x: number, y: number): number;
}

/**
 * Smooth value noise over a w x h px area, `scale` px between lattice points. Coordinates
 * must be >= 0. Lattice values are hashed when first needed, as often only a few are.
 */
function noiseField(w: number, h: number, scale: number, seed: number): Noise {
  const gw = Math.ceil(w / scale) + 3;
  const gh = Math.ceil(h / scale) + 3;
  const lat = new Float32Array(gw * gh).fill(-1);
  const hashed = (o: number) => (lat[o] = hash2(o % gw, Math.floor(o / gw), seed));
  return {
    at(x, y) {
      const fx = x / scale;
      const fy = y / scale;
      const ix = Math.floor(fx);
      const iy = Math.floor(fy);
      const sx = smooth(fx - ix);
      const sy = smooth(fy - iy);
      const o = iy * gw + ix;
      if (lat[o]! < 0) hashed(o);
      if (lat[o + 1]! < 0) hashed(o + 1);
      if (lat[o + gw]! < 0) hashed(o + gw);
      if (lat[o + gw + 1]! < 0) hashed(o + gw + 1);
      const a = lat[o]!;
      const top = a + (lat[o + 1]! - a) * sx;
      const c = lat[o + gw]!;
      return top + (c + (lat[o + gw + 1]! - c) * sx - top) * sy;
    },
  };
}

/** smooth(i / 32), for noise with a lattice point every 32 px. */
const S32 = new Float64Array(32);
for (let i = 0; i < 32; i++) S32[i] = smooth(i / 32);

/**
 * Smooth value noise with a lattice point every 32 px, so every tile sits inside one
 * lattice cell: over a tile it peaks at the tile's corners, and along a tile row it only
 * rises or only falls. That lets whole runs of pixels be painted at once.
 */
interface Field {
  gw: number;
  lat: Float32Array;
}

function field32(W: number, H: number, seed: number): Field {
  const gw = (W >> 5) + 2;
  const gh = (H >> 5) + 2;
  const lat = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) lat[j * gw + i] = hash2(i, j, seed);
  return { gw, lat };
}

/** The noise at (x, y). */
function field32At(f: Field, x: number, y: number): number {
  const o = (y >> 5) * f.gw + (x >> 5);
  const lat = f.lat;
  const sx = S32[x & 31]!;
  const sy = S32[y & 31]!;
  const top = lat[o]! + (lat[o + 1]! - lat[o]!) * sx;
  const bottom = lat[o + f.gw]! + (lat[o + f.gw + 1]! - lat[o + f.gw]!) * sx;
  return top + (bottom - top) * sy;
}

/** -1 if the noise is at least `under` all over tile (tx, ty), 1 if below it all over, else 0. */
function field32Tile(f: Field, tx: number, ty: number, under: number): number {
  const x = tx * T;
  const y = ty * T;
  const a = field32At(f, x, y);
  const b = field32At(f, x + T - 1, y);
  const c = field32At(f, x, y + T - 1);
  const d = field32At(f, x + T - 1, y + T - 1);
  if (a >= under && b >= under && c >= under && d >= under) return -1;
  if (a < under && b < under && c < under && d < under) return 1;
  return 0;
}

/** The pixels of tile column tx on row y where the noise is below `under`: [r >> 5, r & 31). */
function field32Run(f: Field, tx: number, y: number, under: number): number {
  const o = (y >> 5) * f.gw + (tx >> 1);
  const lat = f.lat;
  const sy = S32[y & 31]!;
  const l = lat[o]! + (lat[o + f.gw]! - lat[o]!) * sy;
  const r = lat[o + 1]! + (lat[o + f.gw + 1]! - lat[o + 1]!) * sy;
  const base = (tx & 1) * 16;
  // Rising along the row: below for a run from the left; falling: a run to the right.
  const rising = r >= l;
  let lo = 0;
  let hi = 16;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (l + (r - l) * S32[base + mid]! < under === rising) lo = mid + 1;
    else hi = mid;
  }
  return rising ? lo : lo * 32 + 16;
}

// ------------------------------------------------------------------ stamps

/** A little picture stamped into the buffer: its inked pixels as x, y, colour slot. */
interface Stamp {
  w: number;
  h: number;
  px: Int8Array;
}

/** Builds a stamp: each character of `slots` names a colour slot; anything else is blank. */
function stampOf(rows: readonly string[], slots: string): Stamp {
  const px: number[] = [];
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y]!;
    for (let x = 0; x < row.length; x++) {
      const i = slots.indexOf(row[x]!);
      if (i >= 0) px.push(x, y, i);
    }
  }
  return { w: rows[0]!.length, h: rows.length, px: Int8Array.from(px) };
}

/** True if every inked pixel of the stamp at (x0, y0) lands on material `m`. */
function fits(w: Work, s: Stamp, x0: number, y0: number, m: number): boolean {
  if (x0 < 0 || y0 < 0 || x0 + s.w > w.W || y0 + s.h > w.H) return false;
  const px = s.px;
  for (let i = 0; i < px.length; i += 3) if (w.mat[(y0 + px[i + 1]!) * w.W + x0 + px[i]!] !== m) return false;
  return true;
}

function put(w: Work, s: Stamp, colors: readonly number[], x0: number, y0: number): void {
  const px = s.px;
  for (let i = 0; i < px.length; i += 3) w.buf[(y0 + px[i + 1]!) * w.W + x0 + px[i]!] = colors[px[i + 2]!]!;
}

// ------------------------------------------------------------------ helpers

function kindAt(w: Work, tx: number, ty: number): number {
  if (tx < 0 || ty < 0 || tx >= w.cols || ty >= w.rows) return -1;
  return w.kind[ty * w.cols + tx]!;
}

/** Tiles of one kind, as indices. */
function tilesOf(w: Work, k: number): number[] {
  const out: number[] = [];
  for (let t = 0; t < w.kind.length; t++) if (w.kind[t] === k) out.push(t);
  return out;
}

/**
 * Cast shadows: the pixels in w.mask within [x0, x1) x [y0, y1) darken, once, the ground
 * at each offset (dx, dy >= 0) from them. With `water`, only water takes the shadow.
 */
function castShadow(w: Work, x0: number, y0: number, x1: number, y1: number, offsets: readonly number[], water: boolean): void {
  const { W, H, mask, done, buf, mat, still } = w;
  for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) {
    for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) {
      if (!mask[y * W + x]) continue;
      for (let i = 0; i < offsets.length; i += 2) {
        const nx = x + offsets[i]!;
        const ny = y + offsets[i + 1]!;
        if (nx >= W || ny >= H) continue;
        const q = ny * W + nx;
        if (mask[q] || done[q] || (water && mat[q] !== M_WATER)) continue;
        done[q] = 1;
        buf[q] = DARK[buf[q]!]!;
        if (mat[q] === M_WATER) still[q] = 1;
      }
    }
  }
}

/** Copies a periodic pattern (pw a multiple of 16) onto the pixels of material m in tile t. */
function tilePattern(w: Work, t: number, pat: Uint8Array, pw: number, ph: number, m: number): void {
  const tx = t % w.cols;
  const ty = (t - tx) / w.cols;
  const x0 = tx * T;
  const px0 = x0 % pw;
  const pure = w.mats[t] === 1 << m;
  for (let y = ty * T; y < ty * T + T; y++) {
    const prow = (y % ph) * pw;
    const row = y * w.W;
    if (pure) w.buf.set(pat.subarray(prow + px0, prow + px0 + T), row + x0);
    else for (let x = x0; x < x0 + T; x++) if (w.mat[row + x] === m) w.buf[row + x] = pat[prow + (x % pw)]!;
  }
}

// ------------------------------------------------------------------ ground

/** The ground material of every tile. Hedges and fences stand on what is around them. */
function tileBases(w: Work): void {
  const { cols, rows, kind, base } = w;
  const votes = [0, 0, 0, 0, 0];
  for (let ty = 0; ty < rows; ty++) {
    for (let tx = 0; tx < cols; tx++) {
      const t = ty * cols + tx;
      let m = MAT_OF[kind[t]!]!;
      if (m === M_NONE) {
        votes.fill(0);
        for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
          const k = kindAt(w, tx + dx, ty + dy);
          if (k < 0) continue;
          const nm = MAT_OF[k]!;
          if (nm !== M_NONE && nm !== M_WATER) votes[nm]!++;
        }
        m = M_GRASS;
        for (const c of [M_SAND, M_ROAD, M_PLAZA]) if (votes[c]! > votes[m]!) m = c;
      }
      base[t] = m;
    }
  }
}

/** How much a tile's neighbour across the near edge weighs, by pixel position in the tile. */
const SH = (() => {
  const sh = new Float64Array(T);
  for (let l = 0; l < T; l++) {
    const t = l < 8 ? (l + 8.5) / 16 : (l - 7.5) / 16;
    sh[l] = Math.min(1, Math.max(0, (t - 0.5) * SHARP + 0.5));
  }
  return sh;
})();

/** A quarter tile's grounds for one set of four surrounding grounds (worked out once, then reused). */
interface Quad {
  /** Ground per pixel, 8 rows of 8, as 32-bit words (two per row). */
  m32: Uint32Array;
  /** A bit for every ground in it. */
  bits: number;
  /** Pixels where the wandering noise decides: y * 8 + x, the stronger and the weaker ground. */
  amb: number[];
  /** Their two scores. */
  score: number[];
}
const QUADS: (Quad | undefined)[] = [];
const SCORE = new Float64Array(5);

/** Quarter qi (0 top left, 1 top right, 2 bottom left, 3 bottom right) between grounds a b / c d. */
function quadOf(qi: number, a: number, b: number, c: number, d: number): Quad {
  const key = (((qi * 5 + a) * 5 + b) * 5 + c) * 5 + d;
  const known = QUADS[key];
  if (known) return known;
  const m = new Uint8Array(64);
  const quad: Quad = { m32: new Uint32Array(m.buffer), bits: 0, amb: [], score: [] };
  const sc = SCORE;
  for (let j = 0; j < 8; j++) {
    const v = SH[(qi >> 1) * 8 + j]!;
    for (let i = 0; i < 8; i++) {
      const u = SH[(qi & 1) * 8 + i]!;
      sc[a] = 0;
      sc[b] = 0;
      sc[c] = 0;
      sc[d] = 0;
      sc[a] += (1 - u) * (1 - v);
      sc[b] += u * (1 - v);
      sc[c] += (1 - u) * v;
      sc[d] += u * v;
      // The two strongest grounds.
      let k1 = a;
      let k2 = -1;
      let s1 = sc[a]! + BIAS[a]!;
      let s2 = -9;
      for (let n = 1; n < 4; n++) {
        const k = n === 1 ? b : n === 2 ? c : d;
        if (k === k1 || k === k2) continue;
        const s = sc[k]! + BIAS[k]!;
        if (s > s1) {
          k2 = k1;
          s2 = s1;
          k1 = k;
          s1 = s;
        } else if (s > s2) {
          k2 = k;
          s2 = s;
        }
      }
      m[j * 8 + i] = k1;
      quad.bits |= 1 << k1;
      if (k2 >= 0 && s1 - s2 < AMP[k1]! + AMP[k2]!) {
        quad.amb.push(j * 8 + i, k1, k2);
        quad.score.push(s1, s2);
      }
    }
  }
  QUADS[key] = quad;
  return quad;
}

/**
 * The ground under every pixel. Near a tile edge the four nearest tile centres vote,
 * weighted by distance (sharpened, so corners round off over ~4 px), and a little
 * noise makes the line wander. The plaza and bridges keep straight edges.
 */
function materials(w: Work): void {
  const { cols, rows, W, H, kind, base, mat, mats, mixed } = w;
  const nb = new Uint8Array(9);
  const mat32 = new Uint32Array(mat.buffer, mat.byteOffset, mat.length >> 2);
  const W4 = W >> 2;
  const wander = noiseField(W, H, 5, 41);
  const amb: number[] = [];
  // Grass unless said otherwise; runs of plain tiles of one other ground are filled together.
  mat.fill(M_GRASS);
  let runM = -1;
  let runX = 0;
  const endRun = (ty: number, tx: number) => {
    if (runM > 0) for (let y = ty * T; y < ty * T + T; y++) mat.fill(runM, y * W + runX * T, y * W + tx * T);
    runM = -1;
  };
  for (let ty = 0; ty < rows; ty++) {
    for (let tx = 0; tx < cols; tx++) {
      const t = ty * cols + tx;
      const own = kind[t] === K_BRIDGE ? M_WATER : base[t]!;
      let flat = own === M_PLAZA || kind[t] === K_BRIDGE;
      if (!flat) {
        flat = true;
        for (let j = 0; j < 3; j++) {
          for (let i = 0; i < 3; i++) {
            const nx = tx + i - 1;
            const ny = ty + j - 1;
            let m = own;
            if (nx >= 0 && ny >= 0 && nx < cols && ny < rows) {
              const nt = ny * cols + nx;
              if (base[nt] !== M_PLAZA && kind[nt] !== K_BRIDGE) m = base[nt]!;
            }
            nb[j * 3 + i] = m;
            if (m !== own) flat = false;
          }
        }
      }
      const x0 = tx * T;
      const y0 = ty * T;
      if (flat) {
        mats[t] = 1 << own;
        if (own !== runM) {
          endRun(ty, tx);
          runM = own;
          runX = tx;
        }
        continue;
      }
      endRun(ty, tx);
      let bits = 0;
      for (let qi = 0; qi < 4; qi++) {
        const q = (qi >> 1) * 3 + (qi & 1);
        const a = nb[q]!;
        const b = nb[q + 1]!;
        const c = nb[q + 3]!;
        const d = nb[q + 4]!;
        const X = x0 + (qi & 1) * 8;
        const Y = y0 + (qi >> 1) * 8;
        let o = (Y * W + X) >> 2;
        if (a === b && a === c && a === d) {
          const v = a * 0x01010101;
          for (let r = 0; r < 8; r++, o += W4) {
            mat32[o] = v;
            mat32[o + 1] = v;
          }
          bits |= 1 << a;
          continue;
        }
        const quad = quadOf(qi, a, b, c, d);
        const m32 = quad.m32;
        for (let r = 0; r < 16; r += 2, o += W4) {
          mat32[o] = m32[r]!;
          mat32[o + 1] = m32[r + 1]!;
        }
        let qbits = quad.bits;
        const qa = quad.amb;
        const qs = quad.score;
        for (let i = 0, j = 0; i < qa.length; i += 3, j += 2) {
          const k1 = qa[i + 1]!;
          const k2 = qa[i + 2]!;
          const x = X + (qa[i]! & 7);
          const y = Y + (qa[i]! >> 3);
          const n = (AMP[k1]! + AMP[k2]!) * (wander.at(x, y) * 2 - 1);
          const p = y * W + x;
          amb.push(p);
          if (qs[j]! - qs[j + 1]! < (k2 > k1 ? n : -n)) {
            mat[p] = k2;
            qbits |= 1 << k2;
          }
        }
        mixed.push(X, Y, qbits);
        bits |= qbits;
      }
      mats[t] = bits;
    }
    endRun(ty, cols);
  }
  // No lonely pixels.
  for (const p of amb) {
    const x = p % W;
    if (x < 1 || x >= W - 1 || p < W || p >= W * (H - 1)) continue;
    const l = mat[p - 1]!;
    if (l !== mat[p] && l === mat[p + 1] && l === mat[p - W] && l === mat[p + W]) mat[p] = l;
  }
}

// ------------------------------------------------------------------ grass

// a: lit blade, b: bright tip, d: shade at the root.
const GRASS_INK = [G3, G4, G1];
const MARKS = [['a.a', '.d.'], ['.a', 'ad'], ['a.', 'd.'], ['a..', '.ad']].map((r) => stampOf(r, 'abd'));
const TUFTS = [
  ['b..a', '.a.a', 'a.a.', '.dd.'],
  ['.b..', 'a.ab', '.aa.', '.dd.'],
  ['a.b.a', '.aab.', '..dd.'],
].map((r) => stampOf(r, 'abd'));

const PATCH = 0.25;

function paintGrass(w: Work): void {
  const { W, mat, buf, mats, cols } = w;
  // Everything starts as grass; the other grounds paint over their own pixels.
  buf.fill(G2);
  const patch = field32(W, w.H, 7);
  // The patch noise at every tile corner: within a tile it lies between its corners' values.
  const corner = new Float32Array((cols + 1) * (w.rows + 1));
  for (let j = 0; j <= w.rows; j++) for (let i = 0; i <= cols; i++) corner[j * (cols + 1) + i] = field32At(patch, i * T, j * T);
  for (let t = 0; t < mats.length; t++) {
    if (!(mats[t]! & (1 << M_GRASS))) continue;
    const tx = t % cols;
    const ty = (t - tx) / cols;
    const x0 = tx * T;
    const y0 = ty * T;
    const pure = mats[t] === 1 << M_GRASS;
    // Soft darker patches, a few tiles across.
    const c = ty * (cols + 1) + tx;
    if (Math.min(corner[c]!, corner[c + 1]!, corner[c + cols + 1]!, corner[c + cols + 2]!) < PATCH) {
      for (let y = y0; y < y0 + T; y++) {
        const r = field32Run(patch, tx, y, PATCH);
        const a = y * W + x0 + (r >> 5);
        const b = y * W + x0 + (r & 31);
        if (pure) buf.fill(GP, a, b);
        else for (let p = a; p < b; p++) if (mat[p] === M_GRASS) buf[p] = GP;
      }
    }
    // Little blade marks on a jittered 2 x 2 grid, and a tuft now and then.
    reseed(tx, ty, 10);
    for (let i = 0; i < 4; i++) {
      const skip = rand() < 0.6;
      const mark = MARKS[Math.floor(rand() * MARKS.length)]!;
      const x = x0 + (i & 1) * 8 + Math.floor(rand() * 6);
      const y = y0 + (i >> 1) * 8 + Math.floor(rand() * 6);
      if (!skip && (pure || fits(w, mark, x, y, M_GRASS))) put(w, mark, GRASS_INK, x, y);
    }
    if (w.kind[t] === K_FLOWERS || rand() > 0.4) continue;
    const tuft = TUFTS[Math.floor(rand() * TUFTS.length)]!;
    const x = x0 + 1 + Math.floor(rand() * (T - 1 - tuft.w));
    const y = y0 + 1 + Math.floor(rand() * (T - 1 - tuft.h));
    if (pure || fits(w, tuft, x, y, M_GRASS)) put(w, tuft, GRASS_INK, x, y);
  }
}

// ------------------------------------------------------------------ flowers

// p: petal, q: petal shade, c: heart, l: leaf. Mounds: l leaf, k leaf shade.
const BLOOMS = [['.p.', 'pcq', '.q.'], ['pp', 'pq'], ['.p.', 'pcq', 'lq.']].map((r) => stampOf(r, 'pqcl'));
const MOUNDS = [['.l.l.', 'lklkl', '.kkk.'], ['l..l', 'klkk', '.kk.'], ['.l.', 'lkl']].map((r) => stampOf(r, 'lk'));
const MOUND_INK = [G4, G1];
/** Where the blooms of one cluster sit around its centre. */
const CLUSTER = [
  [0, 0],
  [3, 1],
  [1, 3],
  [-3, 2],
  [2, -3],
  [-2, -2],
];
const PETALS = [
  [PINK, PINK_D, GOLD, G4],
  [GOLD, GOLD_D, CREAM, G4],
  [LILAC, LILAC_D, GOLD, G4],
  [TEAL, TEAL_D, CREAM, G4],
];

function paintFlowers(w: Work): void {
  const drift = noiseField(w.W, w.H, 20, 23);
  for (const t of tilesOf(w, K_FLOWERS)) {
    const tx = t % w.cols;
    const ty = (t - tx) / w.cols;
    reseed(tx, ty, 530);
    // Two or three clusters: a leafy mound with a few blooms of one colour.
    const n = rand() < 0.55 ? 3 : 2;
    for (let c = 0; c < n; c++) {
      const cx = tx * T + 3 + Math.floor(rand() * 10);
      const cy = ty * T + 2 + Math.floor(rand() * 10);
      const d = drift.at(cx, cy);
      const r = rand();
      let k = d < 0.4 ? 0 : d < 0.6 ? 2 : 1;
      if (r < 0.22) k = (k + (r < 0.11 ? 1 : 2)) % 3;
      if (r > 0.94) k = 3;
      const ink = PETALS[k]!;
      const mound = MOUNDS[Math.floor(rand() * MOUNDS.length)]!;
      if (fits(w, mound, cx - 2, cy + 1, M_GRASS)) put(w, mound, MOUND_INK, cx - 2, cy + 1);
      const count = 2 + Math.floor(rand() * 3);
      const first = Math.floor(rand() * CLUSTER.length);
      for (let b = 0; b < count; b++) {
        const [dx, dy] = CLUSTER[(first + b) % CLUSTER.length]!;
        const bloom = BLOOMS[Math.floor(rand() * BLOOMS.length)]!;
        const bx = cx + dx! - 1;
        const by = cy + dy! - 1;
        if (fits(w, bloom, bx, by, M_GRASS)) put(w, bloom, ink, bx, by);
      }
    }
  }
}

// ------------------------------------------------------------------ sand

// Pebbles: a lit stone, b stone, d shadow. Ripples: w crest, u its shade.
const PEBBLES = [['.ab', 'abb', '.dd'], ['ab', 'dd'], ['.aab', 'abbb', '.ddd']].map((r) => stampOf(r, 'abd'));
const PEBBLE_INK = [K4, K3, S0];
const RIPPLES = [['.www.', 'w...u'], ['ww..', '..uu'], ['.ww', 'u..']].map((r) => stampOf(r, 'wu'));
const RIPPLE_INK = [S3, S0];

function paintSand(w: Work): void {
  const { W, mat, buf, mats, cols } = w;
  const dry = noiseField(w.W, w.H, 24, 37);
  for (let t = 0; t < mats.length; t++) {
    if (!(mats[t]! & (1 << M_SAND))) continue;
    const tx = t % cols;
    const ty = (t - tx) / cols;
    const x0 = tx * T;
    const y0 = ty * T;
    reseed(tx, ty, 31);
    for (let y = y0; y < y0 + T; y++) {
      for (let x = x0; x < x0 + T; x++) {
        const p = y * W + x;
        const h = rand();
        if (mat[p] === M_SAND) buf[p] = h < 0.02 ? S3 : h < 0.045 ? S0 : dry.at(x, y) > 0.62 ? S2 : S1;
      }
    }
    for (let i = 0; i < 2; i++) {
      const rip = RIPPLES[Math.floor(rand() * RIPPLES.length)]!;
      const x = x0 + 1 + Math.floor(rand() * 10);
      const y = y0 + 1 + i * 7 + Math.floor(rand() * 5);
      if (fits(w, rip, x, y, M_SAND)) put(w, rip, RIPPLE_INK, x, y);
    }
    if (rand() < 0.5) continue;
    const peb = PEBBLES[Math.floor(rand() * PEBBLES.length)]!;
    const x = x0 + 2 + Math.floor(rand() * 10);
    const y = y0 + 2 + Math.floor(rand() * 10);
    if (fits(w, peb, x, y, M_SAND)) put(w, peb, PEBBLE_INK, x, y);
  }
}

// ------------------------------------------------------------------ road

/** Cobbles: rows of rounded stones, lit from the top left, in a 128 x 80 px repeat. */
const COBBLES = (() => {
  const PW = 128;
  const RH = 5;
  const pat = new Uint8Array(PW * 80).fill(R0);
  for (let r = 0; r < 16; r++) {
    reseed(r, 0, 61);
    let x = Math.floor(rand() * 8);
    const end = x + PW;
    while (x < end) {
      let sw = 5 + Math.floor(rand() * 4);
      const rest = end - x;
      if (rest <= 8) sw = rest;
      else if (rest - sw < 5) sw = rest - 5;
      const h = rand();
      let hi = R3;
      let body = R2;
      let lo = R1;
      if (h < 0.22) {
        hi = R2;
        body = R1;
        lo = R0;
      } else if (h > 0.9) {
        hi = R4;
        body = R3;
        lo = R2;
      }
      const sw1 = sw - 1;
      for (let j = 0; j < RH - 1; j++) {
        for (let k = 0; k < sw1; k++) {
          if ((k === 0 || k === sw1 - 1) && (j === 0 || j === RH - 2)) continue;
          let c = body;
          if (j === 0) c = k < sw1 - 2 ? hi : body;
          else if (j === RH - 2) c = lo;
          pat[(r * RH + j) * PW + ((x + k) % PW)] = c;
        }
      }
      x += sw;
    }
  }
  return pat;
})();

function paintRoad(w: Work): void {
  for (let t = 0; t < w.mats.length; t++) if (w.mats[t]! & (1 << M_ROAD)) tilePattern(w, t, COBBLES, 128, 80, M_ROAD);
}

// ------------------------------------------------------------------ plaza

/** Slate slabs in a neat 8 px grid with mortar lines, in a 128 x 128 px repeat. */
const SLABS = (() => {
  const PW = 128;
  const pat = new Uint8Array(PW * PW);
  for (let j = 0; j < PW / 8; j++) {
    reseed(j, 0, 83);
    for (let i = 0; i < PW / 8; i++) {
      // Most slabs are mid slate, some darker, a few with a small crack.
      const v = rand();
      const body = v < 0.2 ? Z1 : Z2;
      const hi = v < 0.2 ? Z2 : Z3;
      for (let sy = 0; sy < 8; sy++) {
        for (let sx = 0; sx < 8; sx++) {
          let c = body;
          if (sx === 7 || sy === 7) c = Z0;
          else if (sy === 0 && sx < 6) c = hi;
          else if (sx === 0 && sy < 5) c = hi;
          else if (v > 0.93 && ((sx === 4 && sy === 3) || (sx === 3 && sy === 4) || (sx === 5 && sy === 2))) c = Z1;
          pat[(j * 8 + sy) * PW + i * 8 + sx] = c;
        }
      }
    }
  }
  return pat;
})();

function isPlaza(w: Work, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= w.cols || ty >= w.rows) return true;
  return w.base[ty * w.cols + tx] === M_PLAZA;
}

function paintPlaza(w: Work): void {
  const { W, buf, cols } = w;
  for (let t = 0; t < w.mats.length; t++) {
    if (!(w.mats[t]! & (1 << M_PLAZA))) continue;
    tilePattern(w, t, SLABS, 128, 128, M_PLAZA);
    // Kerb stones where the plaza meets other ground; a front face on the south side.
    const tx = t % cols;
    const ty = (t - tx) / cols;
    const n = isPlaza(w, tx, ty - 1);
    const s = isPlaza(w, tx, ty + 1);
    const wst = isPlaza(w, tx - 1, ty);
    const e = isPlaza(w, tx + 1, ty);
    const nw = isPlaza(w, tx - 1, ty - 1);
    const ne = isPlaza(w, tx + 1, ty - 1);
    const sw = isPlaza(w, tx - 1, ty + 1);
    const se = isPlaza(w, tx + 1, ty + 1);
    if (n && s && wst && e && nw && ne && sw && se) continue;
    for (let ly = 0; ly < T; ly++) {
      for (let lx = 0; lx < T; lx++) {
        const x = tx * T + lx;
        const y = ty * T + ly;
        const joint = ((x + 4) & 7) === 0;
        const jointV = ((y + 4) & 7) === 0;
        let c = -1;
        const front = (!s && ly > 11) || (s && !sw && wst && lx < 3 && ly > 11) || (s && !se && e && lx > 12 && ly > 11);
        if (front) {
          const r = 15 - ly;
          c = r === 0 ? K0 : r === 1 ? K1 : r === 2 ? (joint ? K1 : K2) : joint ? K2 : K4;
          if ((!wst && lx === 0) || (!e && lx === 15)) c = K0;
        } else if ((!n && ly < 3) || (n && !nw && wst && lx < 3 && ly < 3) || (n && !ne && e && lx > 12 && ly < 3)) {
          c = ly === 0 ? K0 : joint ? K2 : ly === 1 ? K4 : K3;
          if ((!wst && lx === 0) || (!e && lx === 15)) c = K0;
        } else if (!wst && lx < 3) {
          c = lx === 0 ? K0 : jointV ? K2 : lx === 1 ? K4 : K3;
        } else if (!e && lx > 12) {
          c = lx === 15 ? K0 : jointV ? K2 : lx === 13 ? K4 : K3;
        }
        if (c >= 0) buf[y * W + x] = c;
      }
    }
  }
}

// ------------------------------------------------------------------ edges

/** Where grounds meet: cobbles sit in a dark seam, sand gets a damp rim, grass blades lean over. */
function paintEdges(w: Work): void {
  const { W, H, mat, buf, mixed } = w;
  const rs = (1 << M_ROAD) | (1 << M_SAND);
  for (let i = 0; i < mixed.length; i += 3) {
    const X = mixed[i]!;
    const Y = mixed[i + 1]!;
    const bits = mixed[i + 2]!;
    if (!(bits & rs) || !(bits & (1 << M_GRASS))) continue;
    reseed(X, Y, 97);
    for (let y = Math.max(1, Y); y < Math.min(H - 1, Y + 8); y++) {
      for (let x = Math.max(1, X); x < Math.min(W - 1, X + 8); x++) {
        const p = y * W + x;
        const here = mat[p];
        if (here !== M_ROAD && here !== M_SAND) continue;
        const up = mat[p - W] === M_GRASS;
        const lf = mat[p - 1] === M_GRASS;
        if (!(up || lf || mat[p + W] === M_GRASS || mat[p + 1] === M_GRASS)) continue;
        const h = rand();
        if (up && h < 0.28) buf[p] = h < 0.1 ? G3 : G2; // a blade leaning over
        else if (here === M_ROAD) buf[p] = up || lf ? RD : R0;
        else if (up || lf) buf[p] = S0;
      }
    }
  }
}

// ------------------------------------------------------------------ water

interface Water {
  /** Open-water pixels on the shore, where foam laps: pixel, then 0..99 for how readily it foams. */
  shore: Int32Array;
  /** Ripples: pixel, phase, length. */
  ripples: Int32Array;
  /** Sparkles: pixel, phase. */
  sparkles: Int32Array;
}

const DEEP = 0.34;
/** Land meeting water: its colour beside the water (east or west), and as a lit lip below it. */
const SIDE = [G0, -1, S0, -1, -1];
const LIP = [G3, -1, S2, -1, -1];

function paintWater(w: Work): Water {
  const { W, H, mat, buf, still, mats, cols, rows } = w;
  const WATER = M_WATER;
  const pure = 1 << WATER;
  const CAP = 30;
  const dist = new Uint8Array(W * H);
  const up = new Uint8Array(W * H);
  const left = new Uint8Array(W * H);
  const deeps = field32(W, H, 47);
  // Tiles with water. Deep ones have water all round, so nothing in them needs measuring:
  // they are at least a tile from any shore.
  const deepTiles: number[] = [];
  const shoreRows: number[][] = [];
  const someDeep = new Uint8Array(cols * rows);
  let any = false;
  for (let ty = 0; ty < rows; ty++) {
    const list: number[] = [];
    for (let tx = 0; tx < cols; tx++) {
      const t = ty * cols + tx;
      if (!(mats[t]! & pure)) continue;
      any = true;
      someDeep[t] = field32Tile(deeps, tx, ty, DEEP) >= 0 ? 1 : 0;
      let deep = mats[t] === pure;
      for (let j = ty - 1; j <= ty + 1 && deep; j++) {
        for (let i = tx - 1; i <= tx + 1 && deep; i++) {
          if (i >= 0 && j >= 0 && i < cols && j < rows && mats[j * cols + i] !== pure) deep = false;
        }
      }
      if (!deep) {
        list.push(tx);
        continue;
      }
      deepTiles.push(t);
      for (let y = ty * T; y < ty * T + T; y++) {
        dist.fill(CAP, y * W + tx * T, y * W + tx * T + T);
        up.fill(CAP, y * W + tx * T, y * W + tx * T + T);
        left.fill(CAP, y * W + tx * T, y * W + tx * T + T);
      }
    }
    shoreRows.push(list);
  }
  if (!any) return { shore: new Int32Array(0), ripples: new Int32Array(0), sparkles: new Int32Array(0) };
  // Distance to land, first pass; and how far land is straight up and to the left.
  for (let y = 0; y < H; y++) {
    const list = shoreRows[y >> 4]!;
    for (let n = 0; n < list.length; n++) {
      const x0 = list[n]! * T;
      for (let x = x0, p = y * W + x0; x < x0 + T; x++, p++) {
        if (mat[p] !== WATER) continue;
        let d = CAP;
        let e = 0;
        if (y > 0) {
          e = dist[p - W]! + 1;
          if (e < d) d = e;
          if (x > 0) {
            e = dist[p - W - 1]! + 1;
            if (e < d) d = e;
          }
          if (x < W - 1) {
            e = dist[p - W + 1]! + 1;
            if (e < d) d = e;
          }
          e = mat[p - W] === WATER ? up[p - W]! + 1 : 1;
          up[p] = e < CAP ? e : CAP;
        } else up[p] = CAP;
        if (x > 0) {
          e = dist[p - 1]! + 1;
          if (e < d) d = e;
          e = mat[p - 1] === WATER ? left[p - 1]! + 1 : 1;
          left[p] = e < CAP ? e : CAP;
        } else left[p] = CAP;
        dist[p] = d;
      }
    }
  }
  // Open water: the body colour, with darker deeps here and there.
  for (const t of deepTiles) {
    const tx = t % cols;
    const ty = (t - tx) / cols;
    const x0 = tx * T;
    for (let y = ty * T; y < ty * T + T; y++) {
      buf.fill(W1, y * W + x0, y * W + x0 + T);
      if (!someDeep[t]) continue;
      const r = field32Run(deeps, tx, y, DEEP);
      buf.fill(W0, y * W + x0 + (r >> 5), y * W + x0 + (r & 31));
    }
  }
  // Second pass, back to front; then each water pixel near the shore gets its colour.
  const bankTop = [G0, R0, S0, G0, K1];
  const bankLow = [GD, RD, SOIL, GD, K0];
  const lap = noiseField(W, H, 6, 91);
  const shore: number[] = [];
  // Land with open water just above it (a lit lip), not a bank.
  const lip = (q: number) => q >= W && mat[q - W] === WATER && up[q - W]! > 2;
  for (let y = H - 1; y >= 0; y--) {
    const ty = y >> 4;
    const list = shoreRows[ty]!;
    for (let n = list.length - 1; n >= 0; n--) {
      const tx = list[n]!;
      const x0 = tx * T;
      const r = someDeep[ty * cols + tx] ? field32Run(deeps, tx, y, DEEP) : 0;
      const ra = x0 + (r >> 5);
      const rb = x0 + (r & 31);
      for (let x = x0 + T - 1, p = y * W + x; x >= x0; x--, p--) {
        if (mat[p] !== WATER) continue;
        let d = dist[p]!;
        let e = 0;
        if (x < W - 1) {
          e = dist[p + 1]! + 1;
          if (e < d) d = e;
        }
        if (y < H - 1) {
          e = dist[p + W]! + 1;
          if (e < d) d = e;
          if (x < W - 1) {
            e = dist[p + W + 1]! + 1;
            if (e < d) d = e;
          }
          if (x > 0) {
            e = dist[p + W - 1]! + 1;
            if (e < d) d = e;
          }
        }
        dist[p] = d;
        if (d > 3) {
          buf[p] = up[p]! <= 4 || left[p]! <= 1 ? W0 : d >= 5 && x >= ra && x < rb ? W0 : W1;
          continue;
        }
        // Land beside: a dark edge on its east or west side (unless it is a lit lip).
        if (x > 0 && SIDE[mat[p - 1]!]! >= 0 && !lip(p - 1)) buf[p - 1] = SIDE[mat[p - 1]!]!;
        if (x < W - 1 && SIDE[mat[p + 1]!]! >= 0 && !lip(p + 1)) buf[p + 1] = SIDE[mat[p + 1]!]!;
        const u = up[p]!;
        if (u <= 2) {
          // The bank: a little earth wall below land to the north.
          buf[p] = (u === 1 ? bankTop : bankLow)[mat[p - u * W]!] ?? G0;
          still[p] = 1;
          continue;
        }
        buf[p] = u <= 4 || left[p]! <= 1 ? W0 : d <= 2 ? W2 : W1;
        if (y < H - 1 && LIP[mat[p + W]!]! >= 0) buf[p + W] = LIP[mat[p + W]!]!;
        // Foam can lap here if land or a bank is right beside it.
        if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
        const l = p - 1;
        const rr = p + 1;
        if (u === 3 || mat[p + W] !== WATER || mat[l] !== WATER || up[l]! <= 2 || mat[rr] !== WATER || up[rr]! <= 2) {
          shore.push(p, Math.floor(lap.at(x, y) * 100));
        }
      }
    }
  }
  // Ripples and sparkles out in the open.
  const ripples: number[] = [];
  const sparkles: number[] = [];
  const open = (p: number, len: number) => {
    for (let k = -2; k <= len + 2; k++) if (mat[p + k] !== WATER || dist[p + k]! < 3) return false;
    return true;
  };
  for (const t of tilesOf(w, K_WATER)) {
    const tx = t % cols;
    const ty = (t - tx) / cols;
    reseed(tx, ty, 601);
    for (let i = 0; i < 2; i++) {
      const skip = rand() > 0.65;
      const len = 3 + Math.floor(rand() * 3);
      const x = tx * T + 2 + Math.floor(rand() * (T - 4 - len));
      const y = ty * T + 1 + i * 8 + Math.floor(rand() * 6);
      const p = y * W + x;
      if (!skip && open(p, len)) ripples.push(p, Math.floor(rand() * 3), len);
    }
    if (rand() < 0.4) {
      const x = tx * T + 3 + Math.floor(rand() * (T - 6));
      const y = ty * T + 3 + Math.floor(rand() * (T - 6));
      const p = y * W + x;
      if (open(p, 1)) sparkles.push(p, Math.floor(rand() * 3));
    }
  }
  return { shore: Int32Array.from(shore), ripples: Int32Array.from(ripples), sparkles: Int32Array.from(sparkles) };
}

/** Foam breathes in and out along the shore; ripples drift and fade; sparkles wink. Returns the pixels it touched. */
function animateWater(water: Water, buf: Uint8Array, still: Uint8Array, f: number): number[] {
  const { shore, ripples, sparkles } = water;
  const touched: number[] = [];
  const reach = [58, 50, 64][f]!;
  for (let i = 0; i < shore.length; i += 2) {
    const p = shore[i]!;
    const v = shore[i + 1]!;
    if (still[p]) continue;
    if (v >= reach) buf[p] = FOAM;
    else if (v >= reach - 12) buf[p] = W3;
    else continue;
    touched.push(p);
  }
  for (let i = 0; i < ripples.length; i += 3) {
    const p = ripples[i]!;
    const len = ripples[i + 2]!;
    const s = (f + ripples[i + 1]!) % 3;
    const q = p + s;
    if (still[q - 1] || still[q + len + 1]) continue;
    for (let k = 0; k <= len; k++) {
      if (s === 0 ? k > 0 && k < len : s === 1 || k === 0 || k === len) {
        buf[q + k] = s === 1 && (k === 1 || k === 2) ? W4 : W3;
        touched.push(q + k);
      }
    }
  }
  for (let i = 0; i < sparkles.length; i += 2) {
    const p = sparkles[i]!;
    if (still[p - 1] || still[p] || still[p + 1]) continue;
    const s = (f + sparkles[i + 1]!) % 3;
    if (s === 0) {
      buf[p] = FOAM;
      buf[p - 1] = W4;
      buf[p + 1] = W4;
      touched.push(p - 1, p, p + 1);
    } else if (s === 1) {
      buf[p] = SPARK;
      touched.push(p);
    }
  }
  return touched;
}

// ------------------------------------------------------------------ bridges

type SetPx = (x: number, y: number, c: number) => void;

function paintBridges(w: Work): void {
  const { cols, rows, W, H, buf, still, mask } = w;
  const tiles = tilesOf(w, K_BRIDGE);
  if (!tiles.length) return;
  // Each bridge runs the long way of its tiles (or towards the land at its ends).
  const comp = new Int32Array(cols * rows).fill(-1);
  const vertical: boolean[] = [];
  for (const t0 of tiles) {
    if (comp[t0]! >= 0) continue;
    const id = vertical.length;
    const stack = [t0];
    comp[t0] = id;
    let x0 = cols;
    let x1 = -1;
    let y0 = rows;
    let y1 = -1;
    let landNS = 0;
    let landEW = 0;
    while (stack.length) {
      const t = stack.pop()!;
      const tx = t % cols;
      const ty = (t - tx) / cols;
      x0 = Math.min(x0, tx);
      x1 = Math.max(x1, tx);
      y0 = Math.min(y0, ty);
      y1 = Math.max(y1, ty);
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
        const k = kindAt(w, tx + dx, ty + dy);
        if (k === K_BRIDGE) {
          const nt = (ty + dy) * cols + tx + dx;
          if (comp[nt]! < 0) {
            comp[nt] = id;
            stack.push(nt);
          }
        } else if (k >= 0 && k !== K_WATER) {
          if (dx === 0) landNS++;
          else landEW++;
        }
      }
    }
    const bw = x1 - x0 + 1;
    const bh = y1 - y0 + 1;
    vertical.push(bh > bw || (bh === bw && landNS >= landEW));
  }
  const isB = (tx: number, ty: number) => kindAt(w, tx, ty) === K_BRIDGE;
  const isW = (tx: number, ty: number) => kindAt(w, tx, ty) === K_WATER;
  mask.fill(0);
  const set: SetPx = (x, y, c) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const p = y * W + x;
    buf[p] = c;
    still[p] = 1;
    mask[p] = 1;
  };
  const plank = new Uint8Array(T);
  const nail = new Uint8Array(T);
  for (const t of tiles) {
    const tx = t % cols;
    const ty = (t - tx) / cols;
    const v = vertical[comp[t]!]!;
    const X = tx * T;
    const Y = ty * T;
    // Deck planks run across the way you walk; a nail at each end of a plank.
    for (let i = 0; i < T; i++) {
      const along = (v ? Y : X) + i;
      const r = along & 3;
      reseed(along >> 2, comp[t]!, 701);
      plank[i] = r === 0 ? O3 : r === 3 ? OD : rand() < 0.25 ? O1 : O2;
      nail[i] = r === 1 ? 1 : 0;
    }
    for (let ly = 0; ly < T; ly++) {
      for (let lx = 0; lx < T; lx++) {
        const i = v ? ly : lx;
        const k = v ? lx : ly;
        set(X + lx, Y + ly, nail[i] && (k === 4 || k === 11) ? O1 : plank[i]!);
      }
    }
    if (v) {
      if (!isB(tx - 1, ty)) railV(set, X, Y, true, buf, W);
      if (!isB(tx + 1, ty)) railV(set, X + 12, Y, false, buf, W);
      if (isW(tx, ty - 1)) {
        for (let lx = 0; lx < T; lx++) {
          set(X + lx, Y, OD);
          set(X + lx, Y + 1, O4);
          set(X + lx, Y + 2, O2);
        }
      }
      if (isW(tx, ty + 1)) {
        for (let lx = 0; lx < T; lx++) {
          set(X + lx, Y + 13, O1);
          set(X + lx, Y + 14, O0);
          set(X + lx, Y + 15, OD);
        }
        stilts(set, X, Y + 16);
      }
    } else {
      if (!isB(tx, ty - 1)) railH(set, X, Y, buf, W);
      if (!isB(tx, ty + 1)) {
        railH(set, X, Y + 10, buf, W);
        for (let lx = 0; lx < T; lx++) {
          set(X + lx, Y + 14, O1);
          set(X + lx, Y + 15, OD);
        }
        if (isW(tx, ty + 1)) stilts(set, X, Y + 16);
      }
      if (isW(tx - 1, ty)) {
        for (let ly = 0; ly < T; ly++) {
          set(X, Y + ly, OD);
          set(X + 1, Y + ly, O4);
          set(X + 2, Y + ly, O2);
        }
      }
      if (isW(tx + 1, ty)) {
        for (let ly = 0; ly < T; ly++) {
          set(X + 13, Y + ly, O4);
          set(X + 14, Y + ly, O2);
          set(X + 15, Y + ly, OD);
        }
      }
    }
  }
  // The deck's shadow on the water, down and to the right.
  w.done.fill(0);
  for (const t of tiles) {
    const tx = t % cols;
    const ty = (t - tx) / cols;
    castShadow(w, tx * T, ty * T, tx * T + T, ty * T + T + 4, [1, 1, 2, 2, 1, 2, 2, 1], true);
  }
}

/** A rail along a north-south bridge: a beam with a post cap every 8 px. */
function railV(set: SetPx, X: number, Y: number, west: boolean, buf: Uint8Array, W: number): void {
  for (let ly = 0; ly < T; ly++) {
    const y = Y + ly;
    const r = y & 7;
    if (r < 4) {
      const row = r === 0 || r === 3 ? [OD, OD, OD, OD] : r === 1 ? [OD, O4, O3, OD] : [OD, O3, O2, OD];
      for (let i = 0; i < 4; i++) set(X + i, y, row[i]!);
    } else if (west) {
      set(X, y, OD);
      set(X + 1, y, O4);
      set(X + 2, y, O2);
      set(X + 3, y, DARK[buf[y * W + X + 3]!]!);
    } else {
      set(X + 1, y, O4);
      set(X + 2, y, O2);
      set(X + 3, y, OD);
    }
  }
}

/** A rail along an east-west bridge. */
function railH(set: SetPx, X: number, Y: number, buf: Uint8Array, W: number): void {
  for (let lx = 0; lx < T; lx++) {
    const x = X + lx;
    const r = x & 7;
    if (r < 4) {
      const c = r === 0 || r === 3 ? [OD, OD, OD, OD] : r === 1 ? [OD, O4, O3, OD] : [OD, O3, O2, OD];
      for (let i = 0; i < 4; i++) set(x, Y + i, c[i]!);
    } else {
      set(x, Y, OD);
      set(x, Y + 1, O4);
      set(x, Y + 2, O2);
      set(x, Y + 3, DARK[buf[(Y + 3) * W + x]!]!);
    }
  }
}

/** Two stilts under the end of a bridge, standing in the water. */
function stilts(set: SetPx, X: number, Y: number): void {
  for (const sx of [3, 11]) {
    for (let j = 0; j < 3; j++) {
      set(X + sx - 1, Y + j, OD);
      set(X + sx, Y + j, j === 0 ? O1 : O0);
      set(X + sx + 1, Y + j, j === 0 ? O0 : OD);
      set(X + sx + 2, Y + j, OD);
    }
    set(X + sx - 1, Y + 3, FOAM);
    set(X + sx, Y + 3, W3);
    set(X + sx + 1, Y + 3, W3);
    set(X + sx + 2, Y + 3, FOAM);
  }
}

// ------------------------------------------------------------------ hedges

function paintHedges(w: Work): void {
  const { W, H, cols, buf, still, mask } = w;
  const tiles = tilesOf(w, K_HEDGE);
  if (!tiles.length) return;
  const isH = (tx: number, ty: number) => kindAt(w, tx, ty) === K_HEDGE;
  // The leaf clumps: balls of leaves of mixed sizes, loosely three by three per tile,
  // some in shade.
  const clumps: number[] = [];
  for (const t of tiles) {
    const tx = t % cols;
    const ty = (t - tx) / cols;
    reseed(tx, ty, 811);
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i < 3; i++) {
        const cx = tx * T + 2 + i * 5 + Math.floor(rand() * 4);
        const cy = ty * T + 2 + j * 5 + Math.floor(rand() * 3);
        const look = rand() < 0.22 ? 0 : rand() < 0.55 ? 1 : 2;
        clumps.push(cy, cx, Math.floor(rand() * 18), look);
      }
    }
  }
  // The outline: the tiles, pulled in a little on open sides, rounded at outer corners,
  // with the clumps bulging over the edge.
  mask.fill(0);
  const face = w.done;
  face.fill(0);
  for (const t of tiles) {
    const tx = t % cols;
    const ty = (t - tx) / cols;
    const oN = !isH(tx, ty - 1);
    const oS = !isH(tx, ty + 1);
    const oW = !isH(tx - 1, ty);
    const oE = !isH(tx + 1, ty);
    for (let ly = 0; ly < T; ly++) {
      for (let lx = 0; lx < T; lx++) {
        if ((oN && ly < 2) || (oW && lx < 1) || (oE && lx > 14)) continue;
        if (oN && oW && corner(lx, ly)) continue;
        if (oN && oE && corner(15 - lx, ly)) continue;
        if (oS && oW && corner(lx, 15 - ly)) continue;
        if (oS && oE && corner(15 - lx, 15 - ly)) continue;
        mask[(ty * T + ly) * W + tx * T + lx] = 1;
      }
    }
  }
  const order: number[] = [];
  for (let i = 0; i < clumps.length; i += 4) order.push(i);
  order.sort((a, b) => clumps[a]! - clumps[b]! || clumps[a + 1]! - clumps[b + 1]!);
  for (const i of order) {
    const cy = clumps[i]!;
    const cx = clumps[i + 1]!;
    const r = 2.8 + clumps[i + 2]! * 0.1;
    // Shaded clumps sit back in the hedge; plain ones have lit tops; bright ones catch the light.
    const look = clumps[i + 3]!;
    const body = look === 0 ? L1 : L2;
    const lit = look === 0 ? L2 : L3;
    const shine = look === 2 ? L4 : lit;
    const tx = Math.floor(cx / T);
    const ty = Math.floor(cy / T);
    for (let y = Math.max(0, cy - 5); y <= Math.min(H - 1, cy + 5); y++) {
      for (let x = Math.max(0, cx - 5); x <= Math.min(W - 1, cx + 5); x++) {
        const dx = x - cx;
        const dy = y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 > r * r) continue;
        const p = y * W + x;
        // Bulge only into this hedge's own tiles, or one pixel past an open edge.
        const inTile = isH(Math.floor(x / T), Math.floor(y / T));
        if (!mask[p] && !(inTile || (Math.abs(Math.floor(x / T) - tx) + Math.abs(Math.floor(y / T) - ty) === 1 && d2 < (r - 1.2) * (r - 1.2)))) continue;
        mask[p] = 2;
        let k = body;
        const hx = dx + r * 0.4;
        const hy = dy + r * 0.4;
        if (d2 > (r - 1) * (r - 1) && dx + dy > 0) k = look === 0 ? L0 : L1;
        else if (hx * hx + hy * hy < 1.3) k = shine;
        else if (dx + dy < -0.5 - r * 0.15) k = lit;
        buf[p] = k;
      }
    }
  }
  // Between clumps, deep shade; around everything, a dark outline; a darker face on the south side.
  for (const t of tiles) {
    const tx = t % cols;
    const ty = (t - tx) / cols;
    const oS = !isH(tx, ty + 1);
    for (let y = Math.max(0, ty * T - 1); y < Math.min(H, ty * T + T + 1); y++) {
      for (let x = Math.max(0, tx * T - 1); x < Math.min(W, tx * T + T + 1); x++) {
        const p = y * W + x;
        if (!mask[p]) continue;
        if (mask[p] === 1) buf[p] = L1;
        still[p] = 1;
        if (oS && y >= ty * T + 10 && y < ty * T + T) face[p] = 1;
      }
    }
  }
  for (const t of tiles) {
    const tx = t % cols;
    const ty = (t - tx) / cols;
    for (let y = Math.max(0, ty * T - 1); y < Math.min(H, ty * T + T + 1); y++) {
      for (let x = Math.max(0, tx * T - 1); x < Math.min(W, tx * T + T + 1); x++) {
        const p = y * W + x;
        if (!mask[p]) continue;
        const edge = x === 0 || y === 0 || x === W - 1 || y === H - 1 || !mask[p - 1] || !mask[p + 1] || !mask[p - W] || !mask[p + W];
        if (edge) buf[p] = LD;
        else if (face[p] === 1) buf[p] = face[p - W] ? DARK[buf[p]!]! : L0;
      }
    }
  }
  // Shadow on the ground, down and to the right.
  w.done.fill(0);
  for (const t of tiles) {
    const tx = t % cols;
    const ty = (t - tx) / cols;
    castShadow(w, tx * T - 1, ty * T - 1, tx * T + T + 1, ty * T + T + 1, [1, 1, 2, 1, 1, 2], false);
  }
}

function corner(lx: number, ly: number): boolean {
  const R = 4;
  if (lx >= R || ly >= R) return false;
  const dx = R - lx - 0.5;
  const dy = R - ly - 0.5;
  return dx * dx + dy * dy > R * R;
}

// ------------------------------------------------------------------ fences

function paintFences(w: Work): void {
  const { W, H, cols, buf, still, mask } = w;
  const tiles = tilesOf(w, K_FENCE);
  if (!tiles.length) return;
  const isF = (tx: number, ty: number) => kindAt(w, tx, ty) === K_FENCE;
  mask.fill(0);
  const set: SetPx = (x, y, c) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const p = y * W + x;
    buf[p] = c;
    mask[p] = 1;
    still[p] = 1;
  };
  for (const t of tiles) {
    const tx = t % cols;
    const ty = (t - tx) / cols;
    const X = tx * T;
    const Y = ty * T;
    // Two rails to each fence beside this one.
    for (const [from, to, on] of [[0, 6, isF(tx - 1, ty)], [10, 16, isF(tx + 1, ty)]] as const) {
      if (!on) continue;
      for (let x = X + from; x < X + to; x++) {
        for (const [dy, c] of [[3, OD], [4, O4], [5, O2], [6, OD], [8, OD], [9, O4], [10, O2], [11, OD]] as const) {
          set(x, Y + dy, c);
        }
      }
    }
    // A slimmer rail running up or down to the fence above or below.
    if (isF(tx, ty - 1)) for (let y = Y; y < Y + 2; y++) railRow(set, X, y);
    if (isF(tx, ty + 1)) for (let y = Y + 14; y < Y + 16; y++) railRow(set, X, y);
    // The post.
    set(X + 7, Y + 1, OD);
    set(X + 8, Y + 1, OD);
    for (let y = Y + 2; y < Y + 14; y++) {
      const top = y === Y + 2;
      set(X + 6, y, OD);
      set(X + 7, y, top ? O4 : O3);
      set(X + 8, y, top ? O3 : y > Y + 10 ? O1 : O2);
      set(X + 9, y, OD);
    }
    for (let x = X + 6; x < X + 10; x++) set(x, Y + 14, OD);
  }
  w.done.fill(0);
  for (const t of tiles) {
    const tx = t % cols;
    const ty = (t - tx) / cols;
    castShadow(w, tx * T, ty * T, tx * T + T, ty * T + T, [1, 1], false);
  }
}

function railRow(set: SetPx, X: number, y: number): void {
  set(X + 7, y, O3);
  set(X + 8, y, O1);
}

// ------------------------------------------------------------------ build and draw

interface Ground {
  key: string;
  W: number;
  H: number;
  /** Colour per pixel of the still ground, and where the water must not move. */
  base: Uint8Array;
  still: Uint8Array;
  water: Water;
  /** The still ground as rectangles. */
  rects: Rects;
}

let cache: Ground | null = null;

function build(grid: readonly (readonly TerrainKind[])[], cols: number, rows: number, key: string): Ground {
  const W = cols * T;
  const H = rows * T;
  const w: Work = {
    cols,
    rows,
    W,
    H,
    kind: new Uint8Array(cols * rows),
    base: new Uint8Array(cols * rows),
    mats: new Uint8Array(cols * rows),
    mat: new Uint8Array(W * H),
    buf: new Uint8Array(W * H),
    still: new Uint8Array(W * H),
    mask: new Uint8Array(W * H),
    done: new Uint8Array(W * H),
    mixed: [],
  };
  for (let ty = 0; ty < rows; ty++) {
    const line = grid[ty];
    for (let tx = 0; tx < cols; tx++) {
      const k = line?.[tx];
      w.kind[ty * cols + tx] = (k !== undefined ? KIND[k] : undefined) ?? K_GRASS;
    }
  }
  tileBases(w);
  materials(w);
  paintGrass(w);
  paintFlowers(w);
  paintSand(w);
  paintRoad(w);
  paintPlaza(w);
  paintEdges(w);
  const water = paintWater(w);
  paintBridges(w);
  paintHedges(w);
  paintFences(w);
  return { key, W, H, base: w.buf, still: w.still, water, rects: merge(w.buf, W, H) };
}

/**
 * The still ground as rectangles, in painting order. Colours with more pixels are painted
 * first, so their rectangles may run over pixels of the rarer colours painted after them.
 */
interface Rects {
  /** Colours in painting order; the first is laid down over everything. */
  order: number[];
  /** x, y, w, h per rectangle; rects[start[i] .. start[i + 1]) are colour order[i]'s. */
  rects: Int32Array;
  start: Int32Array;
}

/**
 * The colour buffer as rectangles. Along each row, a colour's run lasts until a pixel of a
 * colour painted before it, skipping over the ones painted after it; equal runs in the rows
 * below extend it downwards.
 */
function merge(buf: Uint8Array, W: number, H: number): Rects {
  const pixels = new Int32Array(COLORS.length);
  for (let i = 0; i < buf.length; i++) pixels[buf[i]!]!++;
  const order: number[] = [];
  for (let c = 0; c < COLORS.length; c++) if (pixels[c]! > 0) order.push(c);
  order.sort((a, b) => pixels[b]! - pixels[a]!);
  const R = order.length;
  const rank = new Uint8Array(COLORS.length);
  for (let i = 0; i < R; i++) rank[order[i]!] = i;
  // Open rectangles by rank and left edge (rank * W + x): first row (-1 if none), last row, right edge.
  const top = new Int32Array(R * W).fill(-1);
  const bottom = new Int32Array(R * W);
  const right = new Int32Array(R * W);
  // The runs of the row above and of this row, to finish the rectangles that stop.
  let prev = new Int32Array(W);
  let cur = new Int32Array(W);
  let np = 0;
  let nc = 0;
  // The runs still open along this row: rank, first x and last x of each, ranks rising.
  const sr = new Int32Array(R);
  const sx = new Int32Array(R);
  const sl = new Int32Array(R);
  // Four pixels at a time where a colour goes on (W is a multiple of 16).
  const quad = new Uint32Array(buf.buffer, buf.byteOffset, buf.length >> 2);
  let out = new Int32Array(5 * 16384);
  let n = 0;
  const count = new Int32Array(R);
  const finish = (k: number) => {
    if (n + 5 > out.length) {
      const grown = new Int32Array(out.length * 2);
      grown.set(out);
      out = grown;
    }
    const r = (k / W) | 0;
    const x = k - r * W;
    out[n] = r;
    out[n + 1] = x;
    out[n + 2] = top[k]!;
    out[n + 3] = right[k]! - x;
    out[n + 4] = bottom[k]! - top[k]! + 1;
    n += 5;
    count[r]!++;
    top[k] = -1;
  };
  for (let y = 0; y < H; y++) {
    const row = y * W;
    // A run from x0 to x1 (exclusive) of rank r on this row: extend the rectangle above, or start one.
    const run = (r: number, x0: number, x1: number) => {
      const k = r * W + x0;
      if (top[k]! >= 0 && right[k] === x1) bottom[k] = y;
      else {
        if (top[k]! >= 0) finish(k);
        top[k] = y;
        bottom[k] = y;
        right[k] = x1;
      }
      cur[nc++] = k;
    };
    nc = 0;
    let sp = 0;
    for (let x = 0; x < W; ) {
      const c = buf[row + x]!;
      let x1 = x + 1;
      while (x1 < W && (x1 & 3) !== 0 && buf[row + x1] === c) x1++;
      if ((x1 & 3) === 0 && x1 < W && buf[row + x1] === c) {
        const c4 = c * 0x01010101;
        while (x1 < W && quad[(row + x1) >> 2] === c4) x1 += 4;
        while (x1 < W && buf[row + x1] === c) x1++;
      }
      const r = rank[c]!;
      while (sp > 0 && sr[sp - 1]! > r) {
        sp--;
        run(sr[sp]!, sx[sp]!, sl[sp]! + 1);
      }
      if (sp > 0 && sr[sp - 1] === r) sl[sp - 1] = x1 - 1;
      else {
        sr[sp] = r;
        sx[sp] = x;
        sl[sp] = x1 - 1;
        sp++;
      }
      x = x1;
    }
    while (sp > 0) {
      sp--;
      run(sr[sp]!, sx[sp]!, sl[sp]! + 1);
    }
    for (let i = 0; i < np; i++) {
      const k = prev[i]!;
      if (top[k]! >= 0 && bottom[k]! < y) finish(k);
    }
    const t = prev;
    prev = cur;
    cur = t;
    np = nc;
  }
  for (let i = 0; i < np; i++) if (top[prev[i]!]! >= 0) finish(prev[i]!);
  // Group by rank. The first colour is laid down over everything, so its own are dropped.
  count[0] = 0;
  const start = new Int32Array(R + 1);
  for (let i = 0; i < R; i++) start[i + 1] = start[i]! + count[i]! * 4;
  const rects = new Int32Array(start[R]!);
  const at = start.slice();
  for (let i = 0; i < n; i += 5) {
    const r = out[i]!;
    if (r === 0) continue;
    const o = at[r]!;
    rects[o] = out[i + 1]!;
    rects[o + 1] = out[i + 2]!;
    rects[o + 2] = out[i + 3]!;
    rects[o + 3] = out[i + 4]!;
    at[r] = o + 4;
  }
  return { order, rects, start };
}

/** Draws the still ground, then the water's moving pixels for frame f on top. */
function draw(ctx: CanvasRenderingContext2D, g: Ground, f: number): void {
  const { order, rects, start } = g.rects;
  for (let i = 0; i < order.length; i++) {
    ctx.fillStyle = COLORS[order[i]!]!;
    if (i === 0) ctx.fillRect(0, 0, g.W, g.H);
    for (let j = start[i]!; j < start[i + 1]!; j += 4) ctx.fillRect(rects[j]!, rects[j + 1]!, rects[j + 2]!, rects[j + 3]!);
  }
  const buf = g.base.slice();
  const touched = animateWater(g.water, buf, g.still, f);
  const moved: number[][] = COLORS.map(() => []);
  for (const p of touched) {
    if (buf[p] === g.base[p]) continue;
    moved[buf[p]!]!.push(p);
    buf[p] = g.base[p]!;
  }
  for (let i = 0; i < moved.length; i++) {
    const list = moved[i]!;
    if (!list.length) continue;
    list.sort((a, b) => a - b);
    ctx.fillStyle = COLORS[i]!;
    for (let j = 0; j < list.length; ) {
      const p = list[j]!;
      let n = 1;
      while (j + n < list.length && list[j + n] === p + n && (p + n) % g.W !== 0) n++;
      ctx.fillRect(p % g.W, Math.floor(p / g.W), n, 1);
      j += n;
    }
  }
}

export const paintTerrain: TerrainPainter = (ctx, grid, frame) => {
  const rows = grid.length;
  const cols = rows ? grid[0]!.length : 0;
  if (!rows || !cols) return;
  const key = `${cols}x${rows}:${grid.map((r) => r.join(',')).join(';')}`;
  if (!cache || cache.key !== key) cache = build(grid, cols, rows, key);
  draw(ctx, cache, ((Math.floor(frame) % 3) + 3) % 3);
};
