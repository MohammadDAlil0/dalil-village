// Small on-screen pieces: the "E" prompt, the top bar, the first-steps hint,
// short notices, the guide arrow for "Where is...?", and the language switch.
import { other, setLang, type Lang } from '../i18n/lang.ts';
import { s, SWITCH_LABEL_KEY } from '../i18n/strings.ts';
import { el, rich } from './dom.ts';

/** Clicking with the mouse leaves no focus behind, so Enter and Space keep talking, not re-pressing. */
export function noMouseFocus(...controls: HTMLElement[]): void {
  for (const c of controls) c.addEventListener('mousedown', (e) => e.preventDefault());
}

/**
 * The language switch (the HUD's and the title card's): it names the other language in that
 * language's own script, "العربية" or "English", in its own element with lang and dir, and shows
 * its key, L. The click goes straight to main.ts's setLanguage.
 */
export function langSwitch(onClick: () => void, className?: string): { button: HTMLButtonElement; setLanguage: (lang: Lang) => void } {
  const label = el('span');
  const button = el('button', { type: 'button', class: className }, label, el('kbd', {}, 'L'));
  button.addEventListener('click', onClick);
  return {
    button,
    setLanguage(lang) {
      setLang(label, other(lang));
      label.textContent = s(lang, SWITCH_LABEL_KEY);
      button.title = s(lang, 'lang.switchTitle');
    },
  };
}

export class Prompt {
  private readonly root = el('div', { class: 'prompt hidden', 'aria-hidden': 'true' });
  private readonly label = el('span');
  private readonly dot = el('span', { class: 'dot' });
  private current = '';

  constructor(parent: HTMLElement) {
    this.root.append(el('kbd', {}, 'E'), this.dot, this.label);
    parent.append(this.root);
  }

  show(text: string, x: number, y: number, statusColor?: string): void {
    if (text !== this.current) {
      this.current = text;
      this.label.textContent = text;
    }
    this.dot.style.display = statusColor ? '' : 'none';
    if (statusColor) this.dot.style.color = statusColor;
    this.root.style.left = `${Math.round(x)}px`;
    this.root.style.top = `${Math.round(y)}px`;
    this.root.classList.remove('hidden');
  }

  hide(): void {
    this.root.classList.add('hidden');
  }
}

export interface HudHandlers {
  where: () => void;
  sound: () => void;
  time: () => void;
  lang: () => void;
}

export class Hud {
  private readonly root: HTMLElement;
  private readonly name = el('div', { class: 'hud-name' });
  private readonly nav = el('nav', { class: 'hud-buttons' });
  private readonly whereLabel = el('span');
  private readonly soundLabel = el('span');
  private readonly timeLabel = el('span');
  private readonly where: HTMLButtonElement;
  private readonly sound: HTMLButtonElement;
  private readonly time: HTMLButtonElement;
  private readonly switcher: ReturnType<typeof langSwitch>;
  private readonly directory = el('a');
  private lang: Lang;
  private soundOn = false;

  constructor(parent: HTMLElement, name: string, directoryHref: string, h: HudHandlers, lang: Lang) {
    this.lang = lang;
    const button = (label: HTMLElement, key: string, onClick: () => void) => {
      const b = el('button', { type: 'button' }, label, el('kbd', {}, key));
      b.addEventListener('click', onClick);
      return b;
    };
    this.where = button(this.whereLabel, 'Q', h.where);
    this.sound = button(this.soundLabel, 'M', h.sound);
    this.time = button(this.timeLabel, 'N', h.time);
    this.switcher = langSwitch(h.lang);
    noMouseFocus(this.where, this.sound, this.time, this.switcher.button);
    this.nav.append(this.where, this.sound, this.time, this.switcher.button, this.directory);
    this.root = el('div', { class: 'hud' }, this.name, this.nav);
    parent.append(this.root);
    this.setLanguage(lang, name, directoryHref);
  }

  /** Inert: out of the Tab order and unclickable, while something (the title card) covers it. */
  setInert(inert: boolean): void {
    this.root.inert = inert;
  }

  setSound(on: boolean): void {
    this.soundOn = on;
    this.soundLabel.textContent = s(this.lang, on ? 'sound.on' : 'sound.off');
    this.sound.setAttribute('aria-pressed', String(on));
  }

  /** Every label and title in the new language, and the directory in it; the sound state stays. */
  setLanguage(lang: Lang, name: string, directoryHref: string): void {
    this.lang = lang;
    this.name.textContent = name;
    this.nav.setAttribute('aria-label', s(lang, 'hud.nav'));
    this.whereLabel.textContent = s(lang, 'hud.where');
    this.where.title = s(lang, 'hud.whereTitle');
    this.sound.title = s(lang, 'hud.soundTitle');
    this.setSound(this.soundOn);
    this.timeLabel.textContent = s(lang, 'hud.time');
    this.time.title = s(lang, 'hud.timeTitle');
    this.switcher.setLanguage(lang);
    this.directory.href = directoryHref;
    this.directory.textContent = s(lang, 'hud.directory');
  }
}

export class Toast {
  private readonly root = el('div', { class: 'toast hidden', role: 'status' });
  private timer = 0;

  constructor(parent: HTMLElement, lang: Lang) {
    this.setLanguage(lang);
    parent.append(this.root);
  }

  /** A live region is read out on its own, so it carries its language and direction too. */
  setLanguage(lang: Lang): void {
    setLang(this.root, lang);
  }

  say(text: string): void {
    this.root.textContent = text;
    this.root.classList.remove('hidden');
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.root.classList.add('hidden'), 1800);
  }
}

export class Hint {
  private readonly root = el('div', { class: 'hint hidden', 'aria-hidden': 'true' });

  constructor(parent: HTMLElement, lang: Lang) {
    this.setLanguage(lang);
    parent.append(this.root);
  }

  setLanguage(lang: Lang): void {
    this.root.replaceChildren(...rich(s(lang, 'hint.keys')));
  }

  flash(ms = 7000): void {
    this.root.classList.remove('hidden');
    window.setTimeout(() => this.root.classList.add('hidden'), ms);
  }

  hide(): void {
    this.root.classList.add('hidden');
  }
}

/** A small arrow that floats beside the visitor and points toward a destination. Never mirrored. */
export class Guide {
  private readonly root = el('div', { class: 'guide hidden', 'aria-hidden': 'true' });

  constructor(parent: HTMLElement) {
    parent.append(this.root);
  }

  point(x: number, y: number, angle: number): void {
    const r = 34;
    const px = x + Math.cos(angle) * r;
    const py = y + Math.sin(angle) * r;
    this.root.style.left = `${Math.round(px - 7)}px`;
    this.root.style.top = `${Math.round(py - 7)}px`;
    this.root.style.transform = `rotate(${angle + Math.PI / 2}rad)`;
    this.root.classList.remove('hidden');
  }

  hide(): void {
    this.root.classList.add('hidden');
  }
}
