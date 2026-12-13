// Dalil Village: shows the title card at once, then loads the game (Phaser, its own
// chunk) behind it. A start press that comes early waits for the game.
import { CONTENT } from './content/index.ts';
import { layoutWorld } from './world/layout.ts';
import { Input } from './game/input.ts';
import { Sound } from './audio/sound.ts';
import { createUI } from './ui/index.ts';
import type { VillageScene } from './game/VillageScene.ts';
import type { Shot } from './game/boot.ts';

const DIRECTORY = `${import.meta.env.BASE_URL}directory/`;

if (import.meta.env.DEV) {
  // In development, check the content the same way `npm run check` does.
  void import('./content/validate.ts').then(async ({ validateContent }) => {
    const { CHARACTERS } = await import('./art/characters.ts');
    const errors = validateContent(CONTENT, Object.keys(CHARACTERS));
    if (errors.length) console.warn(`Content check: ${errors.length} problem(s)\n- ${errors.join('\n- ')}`);
  });
}

const keys = new Input();
const sound = new Sound();
let scene: VillageScene | null = null;

const talkable = new Set(layoutWorld(CONTENT).interactables.filter((i) => i.kind === 'place').map((i) => i.id));
const ui = createUI(CONTENT, talkable, DIRECTORY, {
  start: () => scene?.beginPlay(),
  where: () => scene?.act('where'),
  sound: () => scene?.act('sound'),
  time: () => scene?.act('time'),
});
ui.title.setLoading(true);

// Until the game is ready, Enter (or Esc) on the title card asks to start; the card waits.
const early = keys.onPress((action) => {
  if (scene || !ui.title.visible || (action !== 'interact' && action !== 'cancel')) return false;
  ui.title.start();
  return true;
});

// Photo mode for the Open Graph picture: ?shot=x,y,mode (tile coordinates; mode dusk, night, day or clock).
let shot: Shot | null = null;
const shotParam = new URLSearchParams(window.location.search).get('shot');
if (shotParam) {
  const [x, y, mode] = shotParam.split(',');
  const m = ['dusk', 'night', 'day', 'clock'].includes(mode ?? '') ? (mode as Shot['mode']) : 'dusk';
  shot = { x: Number(x) || 0, y: Number(y) || 0, mode: m };
  document.getElementById('ui')?.setAttribute('hidden', '');
}

import('./game/boot.ts')
  .then(({ boot }) => boot(keys, sound, ui, shot))
  .then((ready) => {
    scene = ready;
    early();
    ui.title.setLoading(false);
  })
  .catch((err: unknown) => {
    console.error(err);
    ui.title.failed();
  });
