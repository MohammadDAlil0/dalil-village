// Builds every piece of on-screen UI (all plain DOM over the game canvas).
import './ui.css';
import type { Content } from '../content/types.ts';
import { setLang, type Lang } from '../i18n/lang.ts';
import { s } from '../i18n/strings.ts';
import { Dialog } from './dialog.ts';
import { Title } from './title.ts';
import { Guide, Hint, Hud, Prompt, Toast } from './overlay.ts';
import { WhereIs } from './where.ts';

export interface UI {
  title: Title;
  dialog: Dialog;
  prompt: Prompt;
  hud: Hud;
  toast: Toast;
  hint: Hint;
  guide: Guide;
  where: WhereIs;
  /**
   * Every piece in another language, in place and keeping its state, then a notice that says so
   * in the new language. (The prompt follows on the next frame: the scene re-renders it.)
   */
  setLanguage(lang: Lang, content: Content, directoryHref: string): void;
}

export interface UIHandlers {
  start: () => void;
  where: () => void;
  sound: () => void;
  time: () => void;
  lang: () => void;
}

export function createUI(lang: Lang, content: Content, talkable: Set<string>, directoryHref: string, h: UIHandlers): UI {
  const root = document.getElementById('ui') ?? document.body;
  // #ui's language and direction, inherited by every piece.
  setLang(root, lang);
  const hud = new Hud(root, content.site.name, directoryHref, { where: h.where, sound: h.sound, time: h.time, lang: h.lang }, lang);
  // The title card covers the HUD: until it goes, Tab skips the HUD's controls.
  hud.setInert(true);
  const start = () => {
    hud.setInert(false);
    h.start();
  };
  const pieces = {
    hud,
    prompt: new Prompt(root),
    hint: new Hint(root, lang),
    guide: new Guide(root),
    toast: new Toast(root, lang),
    dialog: new Dialog(root, lang),
    where: new WhereIs(root, content, directoryHref, talkable, lang),
    title: new Title(root, content.site, directoryHref, start, h.lang, lang),
  };
  return {
    ...pieces,
    setLanguage(next, c, href) {
      setLang(root, next);
      pieces.title.setLanguage(next, c.site, href);
      pieces.hud.setLanguage(next, c.site.name, href);
      pieces.hint.setLanguage(next);
      pieces.where.setLanguage(next, c, href);
      pieces.dialog.setLanguage(next);
      pieces.toast.setLanguage(next);
      pieces.toast.say(s(next, 'lang.now'));
    },
  };
}
