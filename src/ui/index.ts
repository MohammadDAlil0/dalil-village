// Builds every piece of on-screen UI (all plain DOM over the game canvas).
import './ui.css';
import type { Content } from '../content/types.ts';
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
}

export interface UIHandlers {
  start: () => void;
  where: () => void;
  sound: () => void;
  time: () => void;
}

export function createUI(content: Content, talkable: Set<string>, directoryHref: string, h: UIHandlers): UI {
  const root = document.getElementById('ui') ?? document.body;
  return {
    hud: new Hud(root, content.site.name, directoryHref, { where: h.where, sound: h.sound, time: h.time }),
    prompt: new Prompt(root),
    hint: new Hint(root),
    guide: new Guide(root),
    toast: new Toast(root),
    dialog: new Dialog(root),
    where: new WhereIs(root, content, directoryHref, talkable),
    title: new Title(root, content.site, directoryHref, h.start),
  };
}
