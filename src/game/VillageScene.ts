// The village: ground, props, places, residents and the visitor, with y-sorted
// depth, a following camera, day and night, and talking.
import Phaser from 'phaser';
import { CONTENT, nameFor, promptFor, statusFor } from '../content/index.ts';
import { layoutWorld, type Interactable, type World } from '../world/layout.ts';
import { TILE, type StyleId } from '../world/catalog.ts';
import { CHARACTERS } from '../art/characters.ts';
import { PROP_ART } from '../art/props.ts';
import { PLACE_ART } from '../art/places.ts';
import { buildTextures, placeKey, TERRAIN_FRAMES } from './textures.ts';
import { HURRY, SPEED, Walker } from './movement.ts';
import { Lighting, collectLights, type TimeMode } from './lighting.ts';
import type { Action, Input } from './input.ts';
import type { UI } from '../ui/index.ts';
import type { Sound } from '../audio/sound.ts';
import { reducedMotion } from '../ui/dom.ts';
import { s } from '../i18n/strings.ts';
import type { Lang } from '../i18n/lang.ts';

type Facing = 'down' | 'up' | 'side';

export class VillageScene extends Phaser.Scene {
  private readonly keys: Input;
  private readonly sound2: Sound;
  ui!: UI;
  /** Photo mode (?shot=x,y,mode), used to make the Open Graph picture: no UI, a still camera. */
  shot: { x: number; y: number; mode: TimeMode } | null = null;
  /** Called once the village is built and the scene can take input. */
  onReady: (() => void) | null = null;
  /** The language of every word the scene shows: prompts, dialogs, notices and the gate's lettering. */
  lang: Lang = 'en';
  /** main.ts's language, read when the village is built (the visitor may switch while it loads). */
  private readonly langAtStart: () => Lang;
  private world!: World;
  private walker!: Walker;
  private player!: Phaser.GameObjects.Sprite;
  private lighting!: Lighting;
  private facing: Facing = 'up';
  private target: Interactable | null = null;
  private playing = false;
  private residentSprites = new Map<string, Phaser.GameObjects.Sprite>();
  /** Places with lettering (the gate): their texture follows the language. */
  private lettered: { sprite: Phaser.GameObjects.Sprite; style: StyleId }[] = [];
  /** The "Where is…?" destination: kept as kind and id, so its name is looked up in the current language. */
  private guide: { x: number; y: number; until: number; kind: 'resident' | 'place'; id: string } | null = null;
  private stepAt = 0;
  private firstFrame = false;
  private readonly reduced = reducedMotion();

  constructor(keys: Input, sound: Sound, lang: () => Lang) {
    super('village');
    this.keys = keys;
    this.sound2 = sound;
    this.langAtStart = lang;
  }

  create(): void {
    this.lang = this.langAtStart();
    const world = (this.world = layoutWorld(CONTENT));
    if (world.errors.length) console.warn('Dalil Village content problems:\n' + world.errors.join('\n'));
    this.walker = new Walker(world.solid, world.width, world.height);
    buildTextures(this, world.terrain);

    // Ground, with water that shimmers.
    const ground = this.add.image(0, 0, 'terrain:0').setOrigin(0, 0).setDepth(-100000);
    if (!this.reduced) {
      let f = 0;
      this.time.addEvent({
        delay: 520,
        loop: true,
        callback: () => ground.setTexture(`terrain:${(f = (f + 1) % TERRAIN_FRAMES)}`),
      });
    }

    // Props: trees, lamps, benches... (depth = the tile's bottom edge, so the visitor can walk behind them).
    for (const p of world.props) {
      const x = p.x * TILE + TILE / 2;
      const y = (p.y + 1) * TILE;
      const s = this.add.sprite(x, y, `prop:${p.kind}`, 'a').setOrigin(0.5, 1).setDepth(y);
      if ('b' in PROP_ART[p.kind].frames && !this.reduced) {
        const key = `prop:${p.kind}`;
        if (!this.anims.exists(key)) {
          this.anims.create({ key, frames: [{ key, frame: 'a' }, { key, frame: 'b' }], frameRate: 2.2, repeat: -1 });
        }
        s.play({ key, startFrame: (p.x + p.y) % 2 });
      }
    }

    // Places: buildings and structures, plus the status light on each Work Street sign.
    for (const pl of world.places) {
      const style = pl.place.style;
      const x = pl.x * TILE;
      const y = (pl.y + pl.def.h) * TILE;
      const key = placeKey(style, this.lang);
      const s = this.add.sprite(x, y, key, '0').setOrigin(0, 1).setDepth(y);
      if (PLACE_ART[style].paintAr) this.lettered.push({ sprite: s, style });
      const frames = pl.def.frames ?? 1;
      if (frames > 1 && !this.reduced) {
        const anim = `anim:${style}`;
        if (!this.anims.exists(anim)) {
          this.anims.create({
            key: anim,
            frames: Array.from({ length: frames }, (_, i) => ({ key, frame: String(i) })),
            frameRate: 1000 / (pl.def.frameMs ?? 400),
            repeat: -1,
          });
        }
        s.play(anim);
      }
      const status = statusFor(pl.place.id, this.lang);
      const lamp = PLACE_ART[style].statusLamp;
      if (status && lamp) {
        const top = y - (pl.def.h * TILE + pl.def.overhang);
        const dot = this.add
          .image(x + lamp.x, top + lamp.y, 'dot')
          .setTint(Phaser.Display.Color.HexStringToColor(status.color).color)
          .setScale(1.34)
          .setDepth(y + 0.5);
        if (!this.reduced) this.tweens.add({ targets: dot, alpha: { from: 1, to: 0.65 }, duration: 1400, yoyo: true, repeat: -1 });
      }
    }

    // Residents, each with an idle loop.
    for (const r of world.residents) {
      const art = CHARACTERS[r.resident.sprite];
      if (!art) continue;
      const key = `char:${r.resident.sprite}`;
      const x = r.x * TILE + TILE / 2;
      const y = (r.y + 1) * TILE;
      const s = this.add.sprite(x, y, key, art.idle.frames[0]).setOrigin(0.5, 1).setDepth(y);
      if (r.resident.facing === 'left') s.setFlipX(true);
      s.setData('idleFlip', s.flipX);
      const anim = `idle:${r.resident.sprite}`;
      if (!this.anims.exists(anim)) {
        this.anims.create({
          key: anim,
          frames: art.idle.frames.map((frame) => ({ key, frame })),
          frameRate: 1000 / art.idle.frameMs,
          repeat: -1,
        });
      }
      s.play({ key: anim, startFrame: (r.x * 7 + r.y * 3) % art.idle.frames.length });
      this.residentSprites.set(r.resident.id, s);
    }

    // The visitor.
    const sx = world.spawn.x * TILE + TILE / 2;
    const sy = world.spawn.y * TILE + TILE - 2;
    this.player = this.add.sprite(sx, sy, 'visitor', 'up0').setOrigin(0.5, 1).setDepth(sy);
    for (const dir of ['down', 'up', 'side'] as const) {
      this.anims.create({
        key: `walk-${dir}`,
        frames: [`${dir}1`, `${dir}0`, `${dir}2`, `${dir}0`].map((frame) => ({ key: 'visitor', frame })),
        frameRate: 8,
        repeat: -1,
      });
    }

    // Light and dark.
    const statusColors = new Map<string, string>();
    for (const pl of world.places) {
      const st = statusFor(pl.place.id, this.lang);
      if (st) statusColors.set(pl.place.id, st.color);
    }
    this.lighting = new Lighting(this, world, collectLights(world, statusColors), this.reduced);

    // Camera.
    const cam = this.cameras.main;
    cam.setBackgroundColor('#0b0c0f');
    cam.setBounds(0, 0, world.width * TILE, world.height * TILE);
    cam.startFollow(this.player, false, 0.14, 0.14, 0, 10);
    this.fitZoom();
    this.scale.on('resize', () => this.fitZoom());

    // Key presses arrive through act(), from main.ts (which handles the language key first).
    if (this.shot) {
      cam.stopFollow();
      cam.centerOn(this.shot.x * TILE, this.shot.y * TILE);
      this.lighting.set(this.shot.mode);
    }
    this.onReady?.();
  }

  /** Called by the title card. */
  beginPlay(): void {
    this.playing = true;
    this.ui.hint.flash();
  }

  /**
   * English or Arabic, from main.ts: the gate's lettering swaps to the other baked texture, and
   * prompts and notices use the new language from the next frame on. The canvas is never mirrored.
   */
  setLanguage(lang: Lang): void {
    this.lang = lang;
    for (const { sprite, style } of this.lettered) sprite.setTexture(placeKey(style, lang), '0');
  }

  update(time: number, delta: number): void {
    if (!this.firstFrame) {
      this.firstFrame = true;
      performance.mark('dalil:first-frame');
    }
    const dt = Math.min(delta, 50) / 1000;
    const busy = !this.playing || this.ui.dialog.isOpen || this.ui.where.isOpen;
    const d = busy ? { x: 0, y: 0, hurry: false } : this.keys.direction();

    if (d.x !== 0 || d.y !== 0) {
      const len = Math.hypot(d.x, d.y);
      const speed = SPEED * (d.hurry ? HURRY : 1);
      const next = this.walker.move(this.player.x, this.player.y, (d.x / len) * speed * dt, (d.y / len) * speed * dt);
      if (d.x !== 0 && (d.y === 0 || this.facing === 'side' || this.facing === (d.y < 0 ? 'down' : 'up'))) {
        this.facing = 'side';
      } else if (d.y !== 0) {
        this.facing = d.y < 0 ? 'up' : 'down';
      }
      if (this.facing === 'side') this.player.setFlipX(d.x < 0);
      else this.player.setFlipX(false);
      this.player.play(`walk-${this.facing}`, true);
      this.player.anims.timeScale = d.hurry ? HURRY : 1;
      this.player.setPosition(next.x, next.y).setDepth(next.y);
      if (time > this.stepAt) {
        this.sound2.step();
        this.stepAt = time + (d.hurry ? 200 : 300);
      }
      this.ui.hint.hide();
    } else if (this.player.anims.isPlaying) {
      this.player.anims.stop();
      this.player.setFrame(`${this.facing}0`);
    }

    this.updateTarget(busy);
    this.updateGuide(time);
    this.sound2.near(this.nearestFountain());
  }

  // ---------------------------------------------------------------- talking

  /** Handles a key press or a HUD button. Returns true if it was used. */
  act(action: Action): boolean {
    const ui = this.ui;
    if (ui.title.visible) {
      if (action === 'interact' || action === 'cancel') {
        ui.title.start();
        return true;
      }
      if (action === 'sound') return this.toggleSound(), true;
      return false;
    }
    if (ui.dialog.isOpen) return ui.dialog.handle(action);
    if (ui.where.isOpen) return ui.where.handle(action);
    switch (action) {
      case 'interact':
        return this.talk();
      case 'where':
        ui.where.show(
          (t) => this.guideTo(t.kind, t.id),
          () => {},
        );
        return true;
      case 'sound':
        this.toggleSound();
        return true;
      case 'time': {
        const mode = this.lighting.cycle();
        ui.toast.say(s(this.lang, 'toast.time', { time: s(this.lang, `time.${mode}`) }));
        return true;
      }
      case 'cancel':
        if (this.guide) {
          this.guide = null;
          ui.guide.hide();
          return true;
        }
        return false;
      default:
        return false;
    }
  }

  private talk(): boolean {
    const t = this.target;
    if (!t || !this.playing) return false;
    const sprite = t.kind === 'resident' ? this.residentSprites.get(t.id) : undefined;
    // The dialog keeps who is talking (kind and id), so a language switch can fetch their words again.
    const opened = this.ui.dialog.open(
      { kind: t.kind, id: t.id },
      () => sprite?.setFlipX(sprite.getData('idleFlip') === true),
      () => this.sound2.blip(true),
    );
    if (!opened) return false;
    this.player.anims.stop();
    this.player.setFrame(`${this.facing}0`);
    this.ui.prompt.hide();
    // Residents turn toward the visitor, and back to their usual way when the talk ends.
    if (sprite) sprite.setFlipX(this.player.x < sprite.x - 2);
    this.sound2.blip();
    return true;
  }

  /** The nearest thing within reach, preferring what the visitor faces. */
  private updateTarget(busy: boolean): void {
    if (busy) {
      this.ui.prompt.hide();
      return;
    }
    const px = this.player.x;
    const py = this.player.y - 3;
    const fx = this.facing === 'side' ? (this.player.flipX ? -1 : 1) : 0;
    const fy = this.facing === 'up' ? -1 : this.facing === 'down' ? 1 : 0;
    let best: Interactable | null = null;
    let bestScore = Infinity;
    for (const it of this.world.interactables) {
      const dx = it.ax - px;
      const dy = it.ay - py;
      const dist = Math.hypot(dx, dy);
      if (dist > it.radius) continue;
      const facingBonus = dist > 0 && (dx * fx + dy * fy) / dist > 0.3 ? 8 : 0;
      const score = dist - facingBonus;
      if (score < bestScore) [best, bestScore] = [it, score];
    }
    this.target = best;
    if (!best) {
      this.ui.prompt.hide();
      return;
    }
    const { x, y } = this.toScreen(this.player.x, this.player.y - 27);
    const status = best.kind === 'place' ? statusFor(best.id, this.lang) : null;
    this.ui.prompt.show(promptFor(best.kind, best.id, this.lang), x, y, status?.color);
  }

  // ---------------------------------------------------------------- where is...?

  private guideTo(kind: 'resident' | 'place', id: string): void {
    const it = this.world.interactables.find((i) => i.kind === kind && i.id === id);
    if (!it) return;
    this.guide = { x: it.ax, y: it.ay, until: this.time.now + 45_000, kind, id };
    this.ui.toast.say(s(this.lang, 'toast.follow', { name: nameFor(kind, id, this.lang) }));
  }

  private updateGuide(time: number): void {
    const g = this.guide;
    if (!g) return;
    const dx = g.x - this.player.x;
    const dy = g.y - (this.player.y - 8);
    if (Math.hypot(dx, dy) < 30 || time > g.until) {
      if (time <= g.until) this.ui.toast.say(s(this.lang, 'toast.here', { name: nameFor(g.kind, g.id, this.lang) }));
      this.guide = null;
      this.ui.guide.hide();
      return;
    }
    const c = this.toScreen(this.player.x, this.player.y - 12);
    this.ui.guide.point(c.x, c.y, Math.atan2(dy, dx));
  }

  // ---------------------------------------------------------------- sound

  private toggleSound(): void {
    const on = this.sound2.toggle();
    this.ui.hud.setSound(on);
    this.ui.toast.say(s(this.lang, on ? 'sound.on' : 'sound.off'));
  }

  private nearestFountain(): number {
    let best = Infinity;
    for (const pl of this.world.places) {
      if (pl.place.style !== 'fountain') continue;
      const cx = (pl.x + pl.def.w / 2) * TILE;
      const cy = (pl.y + pl.def.h / 2) * TILE;
      best = Math.min(best, Math.hypot(cx - this.player.x, cy - this.player.y));
    }
    return best;
  }

  // ---------------------------------------------------------------- camera

  /** World px -> CSS px on screen. */
  private toScreen(wx: number, wy: number): { x: number; y: number } {
    const cam = this.cameras.main;
    const z = cam.zoom / this.dpr();
    return { x: (wx - cam.worldView.x) * z, y: (wy - cam.worldView.y) * z };
  }

  private dpr(): number {
    return this.scale.zoom > 0 ? 1 / this.scale.zoom : 1;
  }

  /** About 28 x 16 tiles on screen, in half-steps of zoom, never showing past the map. */
  private fitZoom(): void {
    const dpr = this.dpr();
    const w = this.scale.width;
    const h = this.scale.height;
    const cssW = w / dpr;
    const cssH = h / dpr;
    let z = Math.max(2, Math.round(Math.min(cssW / (28 * TILE), cssH / (16 * TILE)) * 2) / 2) * dpr;
    const cover = Math.max(w / (this.world.width * TILE), h / (this.world.height * TILE));
    if (z < cover) z = cover;
    this.cameras.main.setZoom(z);
  }
}
