// The game half of the page, in the Phaser chunk: loaded after the title card is up.
// Creates the Phaser game with its one scene and resolves once the village is built.
import Phaser from 'phaser';
import { VillageScene } from './VillageScene.ts';
import type { Input } from './input.ts';
import type { Sound } from '../audio/sound.ts';
import type { UI } from '../ui/index.ts';
import type { TimeMode } from './lighting.ts';
import type { Lang } from '../i18n/lang.ts';

export type Shot = { x: number; y: number; mode: TimeMode };

/** Render at device pixels (up to 2x) so the art stays crisp on sharp screens. */
const dpr = () => Math.min(2, Math.max(1, window.devicePixelRatio || 1));
const size = () => ({ width: Math.round(window.innerWidth * dpr()), height: Math.round(window.innerHeight * dpr()) });

/** `lang` reads main.ts's current language: the visitor may switch it while the game loads. */
export function boot(keys: Input, sound: Sound, ui: UI, shot: Shot | null, lang: () => Lang): Promise<VillageScene> {
  const scene = new VillageScene(keys, sound, lang);
  scene.ui = ui;
  scene.shot = shot;
  // Development only (stripped from the build): a handle for playtesting from the console.
  if (import.meta.env.DEV) Object.assign(window, { __village: scene });
  const ready = new Promise<VillageScene>((resolve) => {
    scene.onReady = () => resolve(scene);
  });

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    backgroundColor: '#0b0c0f',
    banner: false,
    audio: { noAudio: true },
    input: { keyboard: false, mouse: false, touch: false, gamepad: false },
    // maxTextures 1: Phaser compiles a batch shader per texture count it meets; with one texture
    // per batch only one is ever built, so walking never stalls on a shader compile.
    render: { smoothPixelArt: true, antialias: true, maxTextures: 1 },
    scale: { mode: Phaser.Scale.ScaleModes.NONE, ...size(), zoom: 1 / dpr() },
    scene: [scene],
  });

  window.addEventListener('resize', () => {
    const s = size();
    game.scale.setZoom(1 / dpr());
    game.scale.resize(s.width, s.height);
  });

  // For measuring: frames per second and time to the first frame.
  Object.defineProperty(window, 'dalil', {
    value: Object.freeze({
      fps: () => Math.round(game.loop.actualFps),
      firstFrameMs: () => Math.round(performance.getEntriesByName('dalil:first-frame')[0]?.startTime ?? -1),
    }),
  });
  return ready;
}
