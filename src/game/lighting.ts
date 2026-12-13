// Day and night. A light map (ambient colour plus a glow at every lamp and lit
// window) is multiplied over the world, and soft additive glows make lights bloom.
// It follows the visitor's local clock; N cycles clock -> dusk -> night -> day.
import Phaser from 'phaser';
import { PLACE_ART } from '../art/places.ts';
import type { ArtLight } from '../art/types.ts';
import { PROPS, TILE, type LightColor } from '../world/catalog.ts';
import type { World } from '../world/layout.ts';

export type TimeMode = 'clock' | 'dusk' | 'night' | 'day';
export const TIME_LABEL: Record<TimeMode, string> = {
  clock: 'your local time',
  dusk: 'dusk',
  night: 'night',
  day: 'day',
};

interface WorldLight extends ArtLight {
  /** Light-map strength multiplier. */
  power: number;
}

const RGB: Record<LightColor, [number, number, number]> = {
  teal: [94, 234, 212],
  warm: [255, 190, 110],
  green: [74, 222, 128],
  amber: [251, 191, 36],
  white: [236, 235, 232],
};

/** Ambient light (multiplied over the world) and how strongly lights glow, through the day. */
interface Sky {
  ambient: [number, number, number];
  lights: number;
}
const DAY: Sky = { ambient: [246, 240, 232], lights: 0.12 };
const DUSK: Sky = { ambient: [196, 150, 170], lights: 0.6 };
const NIGHT: Sky = { ambient: [62, 72, 118], lights: 1 };
// Hour -> sky keyframes for the clock mode.
const CLOCK: [number, Sky][] = [
  [0, NIGHT],
  [5, NIGHT],
  [6.5, DUSK],
  [8, DAY],
  [16.5, DAY],
  [18.25, DUSK],
  [20, NIGHT],
  [24, NIGHT],
];

function mix(a: Sky, b: Sky, t: number): Sky {
  const m = (x: number, y: number) => x + (y - x) * t;
  return {
    ambient: [m(a.ambient[0], b.ambient[0]), m(a.ambient[1], b.ambient[1]), m(a.ambient[2], b.ambient[2])],
    lights: m(a.lights, b.lights),
  };
}

export function skyAt(mode: TimeMode, date = new Date()): Sky {
  if (mode === 'day') return DAY;
  if (mode === 'dusk') return mix(DUSK, NIGHT, 0.35);
  if (mode === 'night') return NIGHT;
  const h = date.getHours() + date.getMinutes() / 60;
  for (let i = 0; i < CLOCK.length - 1; i++) {
    const [h0, s0] = CLOCK[i]!;
    const [h1, s1] = CLOCK[i + 1]!;
    if (h >= h0 && h <= h1) return mix(s0, s1, h1 === h0 ? 0 : (h - h0) / (h1 - h0));
  }
  return NIGHT;
}

/** Every light in the village, in world px. */
export function collectLights(world: World, statusColors: Map<string, string>): WorldLight[] {
  const lights: WorldLight[] = [];
  for (const p of world.props) {
    const def = PROPS[p.kind];
    if (!('light' in def) || !def.light) continue;
    const left = p.x * TILE + TILE / 2 - def.w / 2;
    const top = (p.y + 1) * TILE - def.h;
    lights.push({ ...def.light, x: left + def.light.x, y: top + def.light.y, flicker: p.kind === 'lantern', power: 1 });
  }
  for (const pl of world.places) {
    const art = PLACE_ART[pl.place.style];
    const left = pl.x * TILE;
    const top = pl.y * TILE - pl.def.overhang;
    for (const l of art.lights) lights.push({ ...l, x: left + l.x, y: top + l.y, power: 0.9 });
    const status = statusColors.get(pl.place.id);
    if (status && art.statusLamp) {
      const color: LightColor = status === '#4ade80' ? 'green' : status === '#fbbf24' ? 'amber' : 'teal';
      lights.push({ x: left + art.statusLamp.x, y: top + art.statusLamp.y, radius: 16, color, power: 1 });
    }
  }
  return lights;
}

export class Lighting {
  private readonly scene: Phaser.Scene;
  private readonly lights: WorldLight[];
  private readonly canvas: HTMLCanvasElement;
  private readonly overlay: Phaser.GameObjects.Image;
  private readonly glows: Phaser.GameObjects.Image[] = [];
  private readonly fireflies: Phaser.GameObjects.Image[] = [];
  private mode: TimeMode = 'clock';
  private lastKey = '';
  private sky: Sky = NIGHT;

  constructor(scene: Phaser.Scene, world: World, lights: WorldLight[], reducedMotion: boolean) {
    this.scene = scene;
    this.lights = lights;
    const w = world.width * TILE;
    const h = world.height * TILE;
    this.canvas = document.createElement('canvas');
    this.canvas.width = w;
    this.canvas.height = h;
    const tex = scene.textures.addCanvas('lightmap', this.canvas)!;
    tex.setSmoothPixelArt(false);
    this.overlay = scene.add.image(0, 0, 'lightmap').setOrigin(0, 0).setDepth(100000);
    this.overlay.setBlendMode(Phaser.BlendModes.MULTIPLY);

    for (const l of lights) {
      const [r, g, b] = RGB[l.color];
      const glow = scene.add
        .image(l.x, l.y, 'glow')
        .setDepth(100001)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(Phaser.Display.Color.GetColor(r, g, b));
      glow.setScale((l.radius * 0.9) / 32);
      this.glows.push(glow);
      if (l.flicker && !reducedMotion) {
        scene.tweens.add({
          targets: glow,
          scale: { from: glow.scale * 0.92, to: glow.scale * 1.05 },
          duration: 300 + (this.glows.length % 5) * 90,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
      }
    }

    // Fireflies drift over the grass at night.
    if (!reducedMotion) {
      const spots = grassSpots(world, 28);
      for (const [x, y] of spots) {
        const f = scene.add
          .image(x, y, 'dot')
          .setDepth(100002)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setTint(0xb8ffcf)
          .setAlpha(0);
        this.fireflies.push(f);
        scene.tweens.add({
          targets: f,
          x: x + Phaser.Math.Between(-24, 24),
          y: y + Phaser.Math.Between(-16, 16),
          duration: Phaser.Math.Between(2600, 5200),
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
        scene.tweens.add({
          targets: f,
          alpha: { from: 0, to: 1 },
          duration: Phaser.Math.Between(700, 1500),
          delay: Phaser.Math.Between(0, 3000),
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
      }
    }

    this.update(true);
    scene.time.addEvent({ delay: 30_000, loop: true, callback: () => this.update() });
  }

  get timeMode(): TimeMode {
    return this.mode;
  }

  set(mode: TimeMode): void {
    this.mode = mode;
    this.update(true);
  }

  /** clock -> dusk -> night -> day -> clock. */
  cycle(): TimeMode {
    const order: TimeMode[] = ['clock', 'dusk', 'night', 'day'];
    this.mode = order[(order.indexOf(this.mode) + 1) % order.length]!;
    this.update(true);
    return this.mode;
  }

  private update(force = false): void {
    const sky = skyAt(this.mode);
    const key = `${sky.ambient.map(Math.round).join(',')}:${sky.lights.toFixed(2)}`;
    if (!force && key === this.lastKey) return;
    this.lastKey = key;
    this.sky = sky;
    this.paint();
    for (const g of this.glows) g.setAlpha(0.4 * sky.lights);
    const fliesOn = sky.lights > 0.55;
    for (const f of this.fireflies) f.setVisible(fliesOn);
  }

  private paint(): void {
    const ctx = this.canvas.getContext('2d')!;
    const { ambient, lights: power } = this.sky;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgb(${ambient.map(Math.round).join(',')})`;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (power > 0.01) {
      ctx.globalCompositeOperation = 'lighter';
      for (const l of this.lights) {
        const [r, g, b] = RGB[l.color];
        const k = power * l.power;
        const radius = l.radius * 1.6;
        const grad = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, radius);
        grad.addColorStop(0, `rgba(${r},${g},${b},${0.95 * k})`);
        grad.addColorStop(0.35, `rgba(${r},${g},${b},${0.55 * k})`);
        grad.addColorStop(0.7, `rgba(${r},${g},${b},${0.16 * k})`);
        grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(l.x - radius, l.y - radius, radius * 2, radius * 2);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    (this.scene.textures.get('lightmap') as Phaser.Textures.CanvasTexture).refresh();
  }
}

/** Up to n grass tiles spread over the map, for fireflies. */
function grassSpots(world: World, n: number): [number, number][] {
  const spots: [number, number][] = [];
  const step = Math.max(1, Math.floor((world.width * world.height) / (n * 3)));
  let i = 0;
  for (let y = 1; y < world.height - 1; y++) {
    for (let x = 1; x < world.width - 1; x++) {
      const t = world.terrain[y]![x];
      if ((t === 'grass' || t === 'flowers') && !world.solid[y]![x] && i++ % step === 0) {
        spots.push([x * TILE + 8, y * TILE + 4]);
      }
    }
  }
  return spots.filter((_, j) => j % Math.max(1, Math.floor(spots.length / n)) === 0).slice(0, n);
}
