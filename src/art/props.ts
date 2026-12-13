// Props: lamps, benches, trees and the other small things that stand about the village.
// Each is a PixelSprite (see types.ts). Small hard-edged things are drawn as text grids;
// round leafy things are sketched in code from shaded balls of leaves. Light comes from
// the top left, everything has a darker 1 px outline and a soft shadow to the lower
// right, and the bottom row sits on the tile's bottom edge, centred on the tile.
import type { PropKind } from '../world/catalog.ts';
import { rng } from './draw.ts';
import { P } from './palette.ts';
import type { PixelSprite } from './types.ts';

/** Splits a drawn block into rows: one row per line, blank lines ignored. */
function grid(block: string): string[] {
  return block
    .split('\n')
    .map((r) => r.trim())
    .filter((r) => r.length > 0);
}

/** A soft shadow on the ground. */
const SHADOW = '#0b0c0f66';

// ---------------------------------------------------------------- sketching

/** A canvas of palette characters for sketching a sprite in code; '.' is transparent. */
interface Sketch {
  w: number;
  h: number;
  px: string[];
}

function sketch(w: number, h: number): Sketch {
  return { w, h, px: Array.from({ length: w * h }, () => '.') };
}

function set(s: Sketch, x: number, y: number, ch: string): void {
  if (x >= 0 && y >= 0 && x < s.w && y < s.h) s.px[y * s.w + x] = ch;
}

function get(s: Sketch, x: number, y: number): string {
  return x >= 0 && y >= 0 && x < s.w && y < s.h ? s.px[y * s.w + x]! : '.';
}

function rowsOf(s: Sketch): string[] {
  const out: string[] = [];
  for (let y = 0; y < s.h; y++) out.push(s.px.slice(y * s.w, (y + 1) * s.w).join(''));
  return out;
}

/**
 * Paints the pixels whose centres fall inside an ellipse. `paint` gets the position scaled
 * to the unit circle (dx, dy) and returns a palette character, or null to leave the pixel.
 */
function ellipse(
  s: Sketch,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  paint: (dx: number, dy: number, x: number, y: number) => string | null,
): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      const ch = paint(dx, dy, x, y);
      if (ch) set(s, x, y, ch);
    }
  }
}

/**
 * A crown of leaves made of lobes (cx, cy, r), drawn in order, back to front. Each has a lit
 * cap, a highlight and a shaded underside; on top of that the whole crown is lit from its
 * top left. Tones '1' (darkest) to '6' (lightest).
 */
function crown(s: Sketch, lobes: readonly (readonly [number, number, number])[], seed: number): void {
  const tone = new Int8Array(s.w * s.h);
  let x0 = s.w;
  let y0 = s.h;
  let x1 = 0;
  let y1 = 0;
  for (const [cx, cy, r] of lobes) {
    x0 = Math.min(x0, cx - r);
    y0 = Math.min(y0, cy - r);
    x1 = Math.max(x1, cx + r);
    y1 = Math.max(y1, cy + r);
    ellipse(s, cx, cy, r, r, (dx, dy, x, y) => {
      const hx = dx + 0.35;
      const hy = dy + 0.45;
      let t = 3;
      if (dy > 0.3 && dx * dx + dy * dy > 0.5) t = 2;
      else if (hx * hx + hy * hy < 0.1) t = 5;
      else if (dx + dy * 1.2 < -0.45) t = 4;
      tone[y * s.w + x] = t;
      return null;
    });
  }
  // The crown as a whole: lighter towards its top left, darker underneath.
  const gx = (x0 + x1) / 2;
  const gy = (y0 + y1) / 2;
  const gr = Math.max(x1 - x0, y1 - y0) / 2;
  const r = rng(seed);
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      let t = tone[y * s.w + x]!;
      if (!t) continue;
      const g = -((x + 0.5 - gx) * 0.55 + (y + 0.5 - gy) * 0.85) / gr;
      if (g > 0.35) t++;
      else if (g < -0.45) t--;
      if (g < -0.75) t--;
      // Leaf flecks: a lighter leaf in the light, a darker one in the shade.
      const f = r();
      if (f < 0.07) t += g > 0 ? 1 : -1;
      set(s, x, y, String(Math.min(6, Math.max(1, t))));
    }
  }
}

/** Swaps a few pixels for another tone (leaf flecks), the same way on every visit. */
function speckle(s: Sketch, seed: number, chance: number, swaps: Record<string, string>): void {
  const r = rng(seed);
  for (let i = 0; i < s.px.length; i++) {
    const to = swaps[s.px[i]!];
    if (to !== undefined && r() < chance) s.px[i] = to;
  }
}

/** A 1 px outline around everything but the shadow 'z'; `ink` picks its colour from the pixel inside. */
function outline(s: Sketch, ink: (inside: string) => string): void {
  const add: [number, string][] = [];
  const solid = (x: number, y: number) => {
    const c = get(s, x, y);
    return c !== '.' && c !== 'z' ? c : '';
  };
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      const c = get(s, x, y);
      if (c !== '.' && c !== 'z') continue;
      const inside = solid(x, y - 1) || solid(x - 1, y) || solid(x + 1, y) || solid(x, y + 1);
      if (inside) add.push([y * s.w + x, ink(inside)]);
    }
  }
  for (const [i, c] of add) s.px[i] = c;
}

// ---------------------------------------------------------------- lamp
// A slim iron street lamp. The glass glows teal around (8, 6), where the light sits.

const LAMP_PALETTE = {
  k: '#0d1118',
  i: '#1f2733',
  j: '#2d3847',
  h: '#45546a',
  G: P.lampCore,
  g: P.lampTealHot,
  q: P.lampTeal,
  Q: '#1a9c8c',
  s: SHADOW,
};

const LAMP_HEAD = grid(`
.......kk.......
......khik......
.....kkkkkk.....
....khhjjjik....
...kkkkkkkkkk...
....kqggggqk....
....kggGGgqk....
....kggGGgQk....
....kqqggqQk....
...kkkkkkkkkk...
....kjhhjjik....
.....kkjikk.....
`);

const LAMP_HEAD_BRIGHT = grid(`
.......kk.......
......khik......
.....kkkkkk.....
....khhjjjik....
...kkkkkkkkkk...
....kgggggqk....
....kgGGGGgk....
....kgGGGGqk....
....kqggggQk....
...kkkkkkkkkk...
....kjhhjjik....
.....kkjikk.....
`);

const LAMP_POST = grid(`
......khik......
......khik......
......khik......
.....kkkkkk.....
.....khhjik.....
.....kkkkkk.....
......khik......
......khik......
......khik......
......khik......
......khik......
......khik......
......khik......
.....kkhikk.....
.....khhjik.....
....kkhjjikk....
....khhjjjik....
...kkkkkkkkkk...
...khhjjjjiik.ss
...kkkkkkkkkksss
`);

const LAMP: PixelSprite = {
  w: 16,
  h: 32,
  palette: LAMP_PALETTE,
  frames: { a: [...LAMP_HEAD, ...LAMP_POST], b: [...LAMP_HEAD_BRIGHT, ...LAMP_POST] },
};

// ---------------------------------------------------------------- lantern
// A small lantern on a wooden post; its flame flickers around (8, 9).

const LANTERN_PALETTE = {
  k: '#1b1410',
  i: '#2f2620',
  j: '#4a3f35',
  h: '#6b5c4d',
  F: '#fff4d8',
  f: P.windowHot,
  W: P.window,
  w: P.windowDim,
  O: P.wood3,
  o: P.wood2,
  d: P.wood1,
  s: SHADOW,
};

const LANTERN_TOP = grid(`
................
.......kk.......
......k..k......
.......kk.......
.....kkkkkk.....
....khhjjjik....
....kkkkkkkk....
`);

const LANTERN_BOTTOM = grid(`
....kkkkkkkk....
.....kjhjik.....
......kOok......
......kOok......
......kOdk......
......kOok......
......kOok......
......kOdk......
......kOok......
.....kkOokk.....
....kOOooodks...
....kkkkkkkksss.
`);

const LANTERN: PixelSprite = {
  w: 16,
  h: 24,
  palette: LANTERN_PALETTE,
  frames: {
    a: [
      ...LANTERN_TOP,
      ...grid(`
.....kwWWwk.....
.....kWffWk.....
.....kWFFWk.....
.....kfFFfk.....
.....kwffwk.....
`),
      ...LANTERN_BOTTOM,
    ],
    b: [
      ...LANTERN_TOP,
      ...grid(`
.....kwWfwk.....
.....kWfFWk.....
.....kfFFWk.....
.....kfFFfk.....
.....kwWWwk.....
`),
      ...LANTERN_BOTTOM,
    ],
  },
};

// ---------------------------------------------------------------- bench

const WOOD = { O: P.wood4, o: P.wood3, p: P.wood2, d: P.wood1, K: '#1c1510' };

const BENCH: PixelSprite = {
  w: 16,
  h: 16,
  palette: { ...WOOD, k: '#140f0b', j: '#3a465a', i: '#1f2733', s: SHADOW },
  frames: {
    a: grid(`
................
................
.kkkkkkkkkkkkkk.
.kOOOOOOOOOOOok.
.kddddddddddddk.
.kjk........kjk.
.kkkkkkkkkkkkkk.
.kooooooooooopk.
.kddddddddddddk.
kkkkkkkkkkkkkkkk
kOOOOOOOOOOOOOok
kooooooooooooopk
kppppppppppppppk
kkkkkkkkkkkkkkkk
.kik.ssssssskiks
.kkk.sssssssskkk
`),
  },
};

// ---------------------------------------------------------------- barrel

const BARREL: PixelSprite = {
  w: 16,
  h: 16,
  palette: { ...WOOD, k: '#140f0b', h: '#6f7685', j: '#4b505c', i: '#30333b', s: SHADOW },
  frames: {
    a: grid(`
................
....kkkkkkkk....
...khhhhjjjjk...
...kjOOooopjk...
...kiiiiiiiik...
..kOOopoopdpdk..
..kjhhjjjjiiik..
..kOOopoopdpdk..
..kOOopoopdpdk..
..kOOopoopdpdk..
..kOOopoopdpdk..
..kjhhjjjjiiik..
..kOOopoopdpdk..
...kopoopdpdk...
...kkkkkkkkkkss.
.....ssssssssss.
`),
  },
};

// ---------------------------------------------------------------- crate

const CRATE: PixelSprite = {
  w: 16,
  h: 16,
  palette: { ...WOOD, k: '#140f0b', n: '#6f7685', s: SHADOW },
  frames: {
    a: grid(`
................
................
..kkkkkkkkkkkk..
..kOOOOOOOOOok..
..kddddddddddk..
..kOOOOOOOOOok..
..kkkkkkkkkkkk..
..knooooooondk..
..koOOpppppodk..
..kopOOppppodk..
..koppOOpppodk..
..kopppOOppodk..
..koppppOOpodk..
..knooooooondk..
..kkkkkkkkkkkkss
....ssssssssss..
`),
  },
};

// ---------------------------------------------------------------- mailbox
// A teal mailbox on a post, its flag up and a letter peeking out.

const MAILBOX: PixelSprite = {
  w: 16,
  h: 24,
  palette: {
    k: '#0b1f1d',
    U: P.teal0,
    u: P.teal1,
    t: P.teal2,
    T: '#3a9a8e',
    n: '#081614',
    e: P.white,
    E: P.muted,
    R: '#d0654a',
    r: '#a44a37',
    O: P.wood3,
    o: P.wood2,
    d: P.wood1,
    K: '#1c1510',
    s: SHADOW,
  },
  frames: {
    a: grid(`
................
................
.............kk.
.....kkkkkk.kRRk
....kTTttttkkrrk
...kTTtttttukrk.
...kTteeeetukrk.
...kTteEEetukrk.
...kTnnnnnnukk..
...kTttttttuk...
...kTttUUttuk...
...kTttttttuk...
...kUUUUUUUUk...
....kkkkkkkk....
......KOoK......
......KOoK......
......KOdK......
......KOoK......
......KOoK......
......KOdK......
......KOoK......
.....KKOoKK.....
....KOOooodKs...
....KKKKKKKKsss.
`),
  },
};

// ---------------------------------------------------------------- well
// A stone well under a little clay roof, a bucket hanging on its rope.

const WELL: PixelSprite = {
  w: 16,
  h: 24,
  palette: {
    k: '#1a1210',
    R: P.clay2,
    r: P.clay1,
    q: P.clay0,
    Q: '#43221c',
    O: P.wood4,
    o: P.wood3,
    d: P.wood1,
    b: P.wood2,
    n: '#a08a6a',
    A: P.stone4,
    B: P.stone3,
    C: P.stone2,
    D: P.stone1,
    E: P.stone0,
    w: P.water0,
    W: '#2b7386',
    z: SHADOW,
  },
  frames: {
    a: grid(`
................
.......kk.......
......kRqk......
.....kRRrqk.....
....kRrRrrqk....
...kRRrRRrrqk...
..kQQQQQQQQQQk..
..kok......kok..
..koddddddddok..
..kok..n...kok..
..kok.kOok.kok..
..kok.kABk.kok..
..kok.kobk.kok..
...kkkkkkkkkk...
..kAAAAABBBBCk..
.kABBwwwwwwBCCk.
.kABwWwwwwwwCDk.
.kBBCCCCCCCCDDk.
.kBCCECCCCECCDk.
.kCCCECCCCECDDk.
.kDEDDDDEDDDDEk.
.kDDDEDDDDEDDDk.
..kkkkkkkkkkkkzz
....zzzzzzzzzz..
`),
  },
};

// ---------------------------------------------------------------- leafy things

// Leaves, dark to light, and their outline.
const LEAF = { '1': P.leaf0, '2': P.leaf1, '3': P.leaf2, '4': P.leaf3, '5': P.leaf4, '6': '#4f8f67', k: '#0b1f17' };
const BARK = { b: P.wood1, B: P.wood2, c: P.wood3, d: P.wood0, K: '#1c1510' };
function tree(): PixelSprite {
  const s = sketch(32, 40);
  ellipse(s, 18.5, 37.6, 11, 2.2, () => 'z');
  // The trunk, lit on its left, flaring into roots.
  for (let y = 24; y <= 37; y++) {
    const flare = y >= 36 ? 2 : y >= 34 ? 1 : 0;
    for (let x = 14 - flare; x <= 17 + flare; x++) {
      if (y === 37 && (x === 12 || x === 19)) continue;
      set(s, x, y, x <= 14 ? 'c' : x === 15 ? 'B' : x === 16 ? 'b' : 'd');
    }
  }
  for (let y = 29; y <= 32; y++) set(s, 15, y, 'b');
  set(s, 16, 34, 'd');
  set(s, 16, 35, 'd');
  // The crown: a ring of lobes round a body of leaves. The upper lobes are behind the body,
  // the lower ones in front, with a few more lobes on the body for texture.
  const ring: [number, number, number][] = [];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + 0.3;
    ring.push([16 + Math.cos(a) * 10.5, 14.5 + Math.sin(a) * 9.5, 4.2 + (i % 3) * 0.45]);
  }
  crown(
    s,
    [
      ...ring.filter((l) => l[1] < 14.5),
      [16, 14.5, 10.5],
      [11.5, 9.5, 5],
      [20.5, 10, 5],
      [15.5, 15.5, 5.5],
      ...ring.filter((l) => l[1] >= 14.5),
      [16, 23, 5],
    ],
    11,
  );
  // The canopy's shade on the trunk.
  for (let x = 13; x <= 18; x++) for (let y = 27; y <= 28; y++) if ('cBb'.includes(get(s, x, y))) set(s, x, y, 'd');
  outline(s, (c) => ('bBcd'.includes(c) ? 'K' : 'k'));
  return { w: 32, h: 40, palette: { ...LEAF, ...BARK, z: SHADOW }, frames: { a: rowsOf(s) } };
}

/** One tier of a pine: a drooping cone from `top` to `bottom`, half-width `hw` at the hem. */
function tier(s: Sketch, cx: number, top: number, bottom: number, hw: number): void {
  const n = bottom - top + 1;
  for (let y = top; y <= bottom; y++) {
    const t = (y - top + 1) / n;
    const half = Math.max(0.9, hw * t);
    for (let x = Math.floor(cx - half); x < Math.ceil(cx + half); x++) {
      const u = (x + 0.5 - cx) / half;
      // The hem hangs in points.
      if (y === bottom && (x + 1) % 3 !== 0) continue;
      if (y === bottom - 1 && Math.abs(u) > 0.85 && x % 2 === 0) continue;
      let c = '3';
      if (y >= bottom - 1 || u > 0.5) c = '2';
      else if (u < -0.2) c = t < 0.5 && u > -0.75 ? '5' : '4';
      set(s, x, y, c);
    }
  }
}

function pine(): PixelSprite {
  const s = sketch(24, 40);
  ellipse(s, 13.5, 37.6, 8.5, 2.1, () => 'z');
  for (let y = 30; y <= 37; y++) {
    for (let x = 10; x <= 13; x++) set(s, x, y, x === 10 ? 'c' : x === 11 ? 'B' : x === 12 ? 'b' : 'd');
  }
  set(s, 9, 37, 'B');
  set(s, 14, 37, 'b');
  tier(s, 12, 15, 32, 11.5);
  tier(s, 12, 9, 25, 9.5);
  tier(s, 12, 4, 18, 7.5);
  tier(s, 12, 0, 11, 5);
  speckle(s, 21, 0.06, { '3': '4', '4': '3', '2': '3' });
  for (let x = 9; x <= 14; x++) if ('cBb'.includes(get(s, x, 33))) set(s, x, 33, 'd');
  outline(s, (c) => ('bBcd'.includes(c) ? 'K' : 'k'));
  return {
    w: 24,
    h: 40,
    // Pines are a cooler, bluer green than the round trees.
    palette: { '2': '#122d28', '3': '#1a3d35', '4': '#245043', '5': '#2f6352', k: '#08150f', ...BARK, z: SHADOW },
    frames: { a: rowsOf(s) },
  };
}

function bush(): PixelSprite {
  const s = sketch(16, 16);
  ellipse(s, 9, 14.6, 6.5, 1.5, () => 'z');
  crown(
    s,
    [
      [8, 10, 5.5],
      [4.8, 9.5, 3.6],
      [11.2, 9.5, 3.6],
      [8, 6.8, 4.2],
    ],
    31,
  );
  outline(s, () => 'k');
  return { w: 16, h: 16, palette: { ...LEAF, z: SHADOW }, frames: { a: rowsOf(s) } };
}

/** A small flower: petals p above and left, their shade q below and right, a heart c. */
function bloom(s: Sketch, x: number, y: number, p: string, q: string, c: string): void {
  set(s, x, y - 1, p);
  set(s, x - 1, y, p);
  set(s, x + 1, y, q);
  set(s, x, y + 1, q);
  set(s, x, y, c);
}

function flowerbed(): PixelSprite {
  const s = sketch(16, 16);
  for (let x = 4; x <= 15; x++) set(s, x, 15, 'z');
  for (let y = 11; y <= 14; y++) set(s, 15, y, 'z');
  // Leaves heaped up in the bed.
  ellipse(s, 7.5, 9.5, 6.5, 4.2, (dx, dy) => (dy > 0.25 ? '2' : dx + dy < -0.5 ? '5' : dx + dy < 0.1 ? '4' : '3'));
  speckle(s, 41, 0.12, { '3': '2', '4': '3', '5': '4' });
  bloom(s, 4, 6, 'P', 'x', 'y');
  bloom(s, 8, 4, 'Y', 'y', 'c');
  bloom(s, 11, 6, 'V', 'v', 'y');
  bloom(s, 6, 8, 'T', 't', 'c');
  bloom(s, 10, 9, 'P', 'x', 'y');
  set(s, 2, 8, 'Y');
  set(s, 13, 8, 'Y');
  // The wooden box.
  for (let x = 1; x <= 14; x++) {
    set(s, x, 10, x < 6 ? 'O' : 'o');
    for (let y = 11; y <= 13; y++) set(s, x, y, x === 5 || x === 10 ? 'd' : y === 11 ? 'o' : 'p');
  }
  outline(s, (c) => ('Oopd'.includes(c) ? 'K' : 'k'));
  return {
    w: 16,
    h: 16,
    palette: {
      ...LEAF,
      ...WOOD,
      P: P.petalPink,
      x: '#c47a9e',
      Y: P.petalGold,
      y: '#c79f4c',
      V: P.petalLilac,
      v: '#8a7ad0',
      T: P.petalTeal,
      t: '#24a393',
      c: '#fff4d8',
      z: SHADOW,
    },
    frames: { a: rowsOf(s) },
  };
}

function rock(): PixelSprite {
  const s = sketch(16, 16);
  ellipse(s, 9.5, 14.4, 6.8, 1.7, () => 'z');
  // Two boulders, the small one in front; faces lit from the top left.
  const face = (dx: number, dy: number) => (dy < -0.4 ? (dx < 0.25 ? 'A' : 'B') : dx < -0.45 ? 'B' : dx + dy > 0.75 ? 'D' : 'C');
  ellipse(s, 7.5, 10, 5.5, 4.5, face);
  ellipse(s, 11.5, 12, 3.2, 2.6, face);
  // A crack and a little moss on top.
  set(s, 6, 10, 'D');
  set(s, 7, 11, 'D');
  set(s, 7, 12, 'D');
  for (const [x, y, c] of [[5, 6, 'm'], [6, 6, 'M'], [7, 6, 'M'], [8, 6, 'm'], [6, 7, 'm'], [4, 7, 'm']] as const) set(s, x, y, c);
  outline(s, () => 'k');
  return {
    w: 16,
    h: 16,
    palette: { A: P.stone4, B: P.stone3, C: P.stone2, D: P.stone1, M: P.moss1, m: P.moss0, k: '#14161b', z: SHADOW },
    frames: { a: rowsOf(s) },
  };
}

function stump(): PixelSprite {
  const s = sketch(16, 16);
  ellipse(s, 9, 14.4, 6.5, 1.6, () => 'z');
  // Roots, then the bark, then the cut top with its rings.
  for (const [x, y, c] of [[2, 13, 'c'], [3, 13, 'B'], [3, 12, 'c'], [12, 12, 'b'], [12, 13, 'b'], [13, 13, 'd']] as const) set(s, x, y, c);
  for (let y = 8; y <= 13; y++) {
    for (let x = 4; x <= 11; x++) set(s, x, y, x <= 4 ? 'c' : x <= 6 ? 'B' : x <= 9 ? 'b' : 'd');
  }
  for (const [x, y] of [[6, 10], [6, 11], [9, 9], [9, 10], [8, 12]] as const) set(s, x, y, 'd');
  ellipse(s, 8, 8, 4.6, 2.4, (dx, dy) => {
    const d = Math.hypot(dx, dy);
    if (d > 0.78) return dy > 0 ? 'b' : 'B';
    if (d > 0.42 && d < 0.62) return 'o';
    return dx + dy < -0.2 ? 'O' : 'o';
  });
  set(s, 8, 8, 'p');
  set(s, 7, 8, 'p');
  set(s, 10, 13, 'M');
  set(s, 11, 13, 'm');
  set(s, 11, 12, 'M');
  outline(s, () => 'K');
  return {
    w: 16,
    h: 16,
    palette: { ...WOOD, ...BARK, M: P.moss1, m: P.moss0, z: SHADOW },
    frames: { a: rowsOf(s) },
  };
}

export const PROP_ART: Record<PropKind, PixelSprite> = {
  lamp: LAMP,
  bench: BENCH,
  barrel: BARREL,
  crate: CRATE,
  flowerbed: flowerbed(),
  bush: bush(),
  rock: rock(),
  mailbox: MAILBOX,
  well: WELL,
  tree: tree(),
  pine: pine(),
  stump: stump(),
  lantern: LANTERN,
};
