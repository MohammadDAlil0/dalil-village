// Dev-only art gallery (never built): http://localhost:5173/dalil-village/gallery.html?only=places&scale=4
// Renders every character, prop, place style, a terrain sample and the font, so art
// can be checked by eye or by a headless-browser screenshot.
import type { CharacterArt, PixelSprite, PlaceArt, TerrainPainter } from '../art/types.ts';
import { stamp, rect } from '../art/draw.ts';
import { drawText } from '../art/font.ts';
import { drawWordmark, WORDMARK } from '../art/wordmark.ts';
import { STYLES, PROPS, type TerrainKind } from '../world/catalog.ts';

const q = new URLSearchParams(location.search);
const only = q.get('only');
const S = Number(q.get('scale') ?? 3);
const out = document.getElementById('out')!;
const mods = import.meta.glob('../art/*.ts');

function section(title: string): HTMLElement {
  const h = document.createElement('h2');
  h.textContent = title;
  const row = document.createElement('div');
  row.className = 'row';
  out.append(h, row);
  return row;
}
function figure(row: HTMLElement, label: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.style.width = `${w * S}px`;
  c.style.height = `${h * S}px`;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  try {
    draw(ctx);
  } catch (e) {
    label += ` ERROR: ${(e as Error).message}`;
  }
  const f = document.createElement('figure');
  const cap = document.createElement('figcaption');
  cap.textContent = label;
  f.append(c, cap);
  row.append(f);
}
function error(msg: string) {
  const p = document.createElement('p');
  p.className = 'err';
  p.textContent = msg;
  out.append(p);
}
async function load<T>(name: string): Promise<T | null> {
  const m = mods[`../art/${name}.ts`];
  if (!m) {
    error(`src/art/${name}.ts does not exist yet`);
    return null;
  }
  try {
    return (await m()) as T;
  } catch (e) {
    error(`src/art/${name}.ts failed: ${(e as Error).stack ?? e}`);
    return null;
  }
}
function sprites(row: HTMLElement, name: string, s: PixelSprite) {
  for (const frame of Object.keys(s.frames)) figure(row, `${name}.${frame}`, s.w, s.h, (ctx) => stamp(ctx, s, frame, 0, 0));
}

async function main() {
  if (!only || only === 'characters') {
    const m = await load<{ CHARACTERS: Record<string, CharacterArt>; VISITOR: PixelSprite }>('characters');
    if (m) {
      sprites(section('Visitor'), 'visitor', m.VISITOR);
      for (const [k, c] of Object.entries(m.CHARACTERS)) sprites(section(`Character: ${k}`), k, c);
    }
  }
  if (!only || only === 'props') {
    const m = await load<{ PROP_ART: Record<string, PixelSprite> }>('props');
    if (m) {
      const row = section('Props');
      for (const k of Object.keys(PROPS)) {
        const s = m.PROP_ART[k];
        if (!s) error(`props: no art for ${k}`);
        else sprites(row, k, s);
      }
    }
  }
  if (!only || only === 'places') {
    const m = await load<{ PLACE_ART: Record<string, PlaceArt> }>('places');
    if (m) {
      for (const [k, def] of Object.entries(STYLES)) {
        const art = m.PLACE_ART[k];
        const row = section(`Place style: ${k} (${def.w} x ${def.h} tiles, overhang ${def.overhang}px, door ${def.door})`);
        if (!art) {
          error(`places: no art for ${k}`);
          continue;
        }
        const frames = 'frames' in def ? def.frames : 1;
        const w = def.w * 16;
        const h = def.h * 16 + def.overhang;
        figure(row, `${k} (all frames)`, w * frames, h, (ctx) => {
          for (let f = 0; f < frames; f++) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(f * w, 0, w, h);
            ctx.clip();
            art.paint(ctx, f);
            ctx.restore();
          }
        });
        figure(row, `${k} + footprint, door, lights`, w, h, (ctx) => {
          art.paint(ctx, 0);
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          for (let x = 0; x < w; x += 2) ctx.fillRect(x, def.overhang, 1, 1);
          if (def.door !== null) rect(ctx, def.door * 16 + 7, h - 1, 2, 1, '#f43f5e');
          for (const l of art.lights) {
            ctx.strokeStyle = 'rgba(253,224,71,0.8)';
            ctx.strokeRect(l.x - 1.5, l.y - 1.5, 3, 3);
          }
        });
        const ar = art.paintAr;
        if (ar) figure(row, `${k} (Arabic lettering)`, w, h, (ctx) => ar.call(art, ctx, 0));
      }
    }
  }
  if (!only || only === 'terrain') {
    const m = await load<{ paintTerrain: TerrainPainter }>('terrain');
    if (m) {
      const sample = [
        '..,,..==....~~~~....',
        '..,,..==...~~~~~~...',
        '......==...~~bb~~...',
        '####..==...~~bb~~...',
        '......=====~~bb~~...',
        '..hhh.==:::::==.....',
        '..hhh.==:::::==.ss..',
        '......==:::::==.ss..',
        '.,,,,.==.......f.f..',
        '......===========...',
        '..#####.....,,,,....',
        '....................',
      ];
      const key: Record<string, TerrainKind> = {
        '.': 'grass', ',': 'flowers', '=': 'road', ':': 'plaza', '~': 'water', b: 'bridge',
        h: 'hedge', '#': 'fence', s: 'sand', f: 'fence',
      };
      const grid = sample.map((r) => [...r].map((ch) => key[ch] ?? 'grass'));
      const row = section('Terrain sample (frames 0, 1, 2)');
      for (let f = 0; f < 3; f++) {
        figure(row, `frame ${f}`, 20 * 16, 12 * 16, (ctx) => m.paintTerrain(ctx, grid, f));
      }
    }
  }
  if (!only || only === 'font') {
    const row = section('Font');
    figure(row, 'font', 300, 30, (ctx) => {
      drawText(ctx, 'DALIL VILLAGE · WORK ST', 2, 2, '#5eead4');
      drawText(ctx, "0123456789 .,'-:!?/&<>+", 2, 12, '#ecebe8');
    });
    figure(row, `wordmark (${WORDMARK.w} x ${WORDMARK.h})`, WORDMARK.w + 4, WORDMARK.h + 4, (ctx) => {
      drawWordmark(ctx, 2, 3, '#0f3d38');
      drawWordmark(ctx, 1, 2, '#5eead4');
    });
  }
}
main();
