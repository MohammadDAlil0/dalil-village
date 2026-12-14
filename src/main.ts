// Dalil Village: shows the title card at once, then loads the game (Phaser, its own
// chunk) behind it. A start press that comes early waits for the game.
// The language lives here: English or Arabic, one at a time, never mixed.
import { CONTENT, contentFor } from './content/index.ts';
import { browserStorage, LANGS, other, readInitialLang, setLang, storeLang, type Lang } from './i18n/lang.ts';
import { s } from './i18n/strings.ts';
import { layoutWorld } from './world/layout.ts';
import { Input } from './game/input.ts';
import { Sound } from './audio/sound.ts';
import { createUI } from './ui/index.ts';
import { graphemes } from './ui/dom.ts';
import type { VillageScene } from './game/VillageScene.ts';
import type { Shot } from './game/boot.ts';

/** The plain HTML directory, in each language. */
const directoryHref = (l: Lang) => `${import.meta.env.BASE_URL}${l === 'ar' ? 'ar/' : ''}directory/`;

if (import.meta.env.DEV) {
  // In development, check the content of both languages as `npm run check` does (it checks more).
  void import('./content/validate.ts').then(async ({ validateContent }) => {
    const { CHARACTERS } = await import('./art/characters.ts');
    const errors = LANGS.flatMap((l) =>
      validateContent(contentFor(l), Object.keys(CHARACTERS), l).map((e) => `${l}: ${e}`),
    );
    if (errors.length) console.warn(`Content check: ${errors.length} problem(s)\n- ${errors.join('\n- ')}`);
  });
}

/** The language of every word on screen: a valid ?lang= (which is also stored), else the stored choice, else English. */
let lang: Lang = readInitialLang(window.location.search, browserStorage());

/** The page around the UI: <html lang dir>, the tab's title, the description, and the skip link's words and directory. */
function applyDocument(l: Lang): void {
  setLang(document.documentElement, l);
  document.title = s(l, 'page.title');
  document.querySelector('meta[name="description"]')?.setAttribute('content', s(l, 'page.description'));
  const skip = document.querySelector<HTMLAnchorElement>('body > a.sr-only');
  if (skip) {
    skip.textContent = s(l, 'page.skip');
    skip.href = directoryHref(l);
  }
}
// Before the UI is built, so the first paint is already in this language.
applyDocument(lang);

const keys = new Input();
const sound = new Sound();
let scene: VillageScene | null = null;

const talkable = new Set(layoutWorld(CONTENT).interactables.filter((i) => i.kind === 'place').map((i) => i.id));
const ui = createUI(lang, contentFor(lang), talkable, directoryHref(lang), {
  start: () => scene?.beginPlay(),
  where: () => scene?.act('where'),
  sound: () => scene?.act('sound'),
  time: () => scene?.act('time'),
  lang: () => setLanguage(other(lang)),
});
ui.title.setLoading(true);

/**
 * The one place the language changes. The HUD button, the title card's choice and the L key call
 * it directly, never through the scene, so it works on the title card before the game has loaded,
 * with a dialog open (typing or at its choices) and with "Where is…?" open. Each piece swaps its
 * words in place and keeps its state.
 */
function setLanguage(next: Lang): void {
  if (next === lang) return;
  lang = next;
  storeLang(next);
  applyDocument(next);
  ui.setLanguage(next, contentFor(next), directoryHref(next));
  scene?.setLanguage(next);
  // A ?lang= in the address wins over the stored choice on reload, so it follows the switch. Last,
  // and allowed to fail: browsers limit how often a page may rewrite its address (Safari throws).
  const url = new URL(window.location.href);
  if (url.searchParams.has('lang')) {
    url.searchParams.set('lang', next);
    try {
      history.replaceState(history.state, '', url);
    } catch {
      // Too many switches in a row: the address keeps the old ?lang= until the next one.
    }
  }
}

// Every key press comes here first (the only listener). L switches the language wherever the
// visitor is; anything else goes to the game. Until the game is ready, Enter (or Esc) on the
// title card asks to start, and the card waits.
keys.onPress((action) => {
  if (action === 'lang') {
    setLanguage(other(lang));
    return true;
  }
  if (scene) return scene.act(action);
  if (!ui.title.visible || (action !== 'interact' && action !== 'cancel')) return false;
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
  .then(({ boot }) => boot(keys, sound, ui, shot, () => lang))
  .then((ready) => {
    scene = ready;
    // Make the text segmenter now, so the first dialog doesn't wait for it.
    graphemes('ا');
    ui.title.setLoading(false);
  })
  .catch((err: unknown) => {
    console.error(err);
    ui.title.failed();
  });
