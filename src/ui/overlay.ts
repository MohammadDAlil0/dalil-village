// Small on-screen pieces: the "E" prompt, the top bar, the first-steps hint,
// short notices, and the guide arrow for "Where is...?".
import { el } from './dom.ts';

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
}

export class Hud {
  private readonly sound: HTMLButtonElement;
  private readonly time: HTMLButtonElement;

  constructor(parent: HTMLElement, name: string, directoryHref: string, h: HudHandlers) {
    const where = el('button', { type: 'button', title: 'Where is…? (Q)' }, 'Where is…', el('kbd', {}, 'Q'));
    where.addEventListener('click', h.where);
    this.sound = el('button', { type: 'button', title: 'Sound (M)', 'aria-pressed': 'false' }, 'Sound off', el('kbd', {}, 'M'));
    this.sound.addEventListener('click', h.sound);
    this.time = el('button', { type: 'button', title: 'Time of day (N)' }, 'Time', el('kbd', {}, 'N'));
    this.time.addEventListener('click', h.time);
    // Clicking with the mouse leaves no focus behind, so Enter and Space keep talking, not re-pressing.
    for (const b of [where, this.sound, this.time]) b.addEventListener('mousedown', (e) => e.preventDefault());
    const dir = el('a', { href: directoryHref }, 'Directory');
    parent.append(
      el('div', { class: 'hud' }, el('div', { class: 'hud-name' }, name), el('nav', { class: 'hud-buttons', 'aria-label': 'Village' }, where, this.sound, this.time, dir)),
    );
  }

  setSound(on: boolean): void {
    this.sound.firstChild!.textContent = on ? 'Sound on' : 'Sound off';
    this.sound.setAttribute('aria-pressed', String(on));
  }
}

export class Toast {
  private readonly root = el('div', { class: 'toast hidden', role: 'status' });
  private timer = 0;

  constructor(parent: HTMLElement) {
    parent.append(this.root);
  }

  say(text: string): void {
    this.root.textContent = text;
    this.root.classList.remove('hidden');
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.root.classList.add('hidden'), 1800);
  }
}

export class Hint {
  private readonly root: HTMLElement;

  constructor(parent: HTMLElement) {
    this.root = el(
      'div',
      { class: 'hint hidden', 'aria-hidden': 'true' },
      'Walk with ',
      el('kbd', {}, 'W'),
      el('kbd', {}, 'A'),
      el('kbd', {}, 'S'),
      el('kbd', {}, 'D'),
      ' · talk with ',
      el('kbd', {}, 'E'),
      ' · ',
      el('kbd', {}, 'Q'),
      ' where is…?',
    );
    parent.append(this.root);
  }

  flash(ms = 7000): void {
    this.root.classList.remove('hidden');
    window.setTimeout(() => this.root.classList.add('hidden'), ms);
  }

  hide(): void {
    this.root.classList.add('hidden');
  }
}

/** A small arrow that floats beside the visitor and points toward a destination. */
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
