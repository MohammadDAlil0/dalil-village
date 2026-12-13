// The title card: the name in English and Arabic, one line on what this is, the
// controls, and "Press Enter to start". On touch-only devices it offers the directory.
import type { Site } from '../content/types.ts';
import { drawText, textWidth } from '../art/font.ts';
import { el, touchOnly } from './dom.ts';

export class Title {
  private readonly root: HTMLElement;
  private readonly onStart: () => void;
  private readonly startButton: HTMLElement;
  private started = false;
  private loading = false;
  private wanted = false;
  private broken = false;

  constructor(parent: HTMLElement, site: Site, directoryHref: string, onStart: () => void) {
    this.onStart = onStart;
    const logo = document.createElement('canvas');
    const label = site.name.toUpperCase();
    logo.width = textWidth(label) + 4;
    logo.height = 11;
    const ctx = logo.getContext('2d')!;
    drawText(ctx, label, 2, 3, '#0f3d38');
    drawText(ctx, label, 1, 2, '#5eead4');
    logo.className = 'title-logo';
    logo.setAttribute('role', 'img');
    logo.setAttribute('aria-label', site.name);

    const touch = touchOnly();
    const start = el('button', { class: 'start', type: 'button' }, 'Press ', el('kbd', {}, 'Enter'), ' to start');
    start.addEventListener('click', () => this.start());
    this.startButton = start;
    const directory = el('a', { href: directoryHref }, 'the village directory');

    const controls = el(
      'dl',
      { class: 'title-controls' },
      el('dt', {}, el('kbd', {}, 'W'), el('kbd', {}, 'A'), el('kbd', {}, 'S'), el('kbd', {}, 'D'), ' or arrows'),
      el('dd', {}, 'walk (hold Shift to hurry)'),
      el('dt', {}, el('kbd', {}, 'E'), ' ', el('kbd', {}, 'Space'), ' ', el('kbd', {}, 'Enter')),
      el('dd', {}, 'talk, read, go on'),
      el('dt', {}, el('kbd', {}, 'Esc')),
      el('dd', {}, 'close'),
      el('dt', {}, el('kbd', {}, 'Q'), ' ', el('kbd', {}, 'M'), ' ', el('kbd', {}, 'N')),
      el('dd', {}, 'where is…? · sound · time of day'),
    );

    const card = el(
      'div',
      { class: 'title-card' },
      el('h1', { class: 'sr-only' }, `${site.name} · ${site.nameAr}`),
      logo,
      el('p', { class: 'title-ar', lang: 'ar', dir: 'rtl' }, site.nameAr),
      el('p', { class: 'title-tagline' }, site.tagline),
      el('p', { class: 'title-about' }, site.about),
      touch
        ? el(
            'p',
            { class: 'touch-note' },
            'The village is walked with a keyboard for now (touch controls are coming). Everything in it is in ',
            directory,
            '.',
          )
        : controls,
      touch ? el('a', { class: 'start', href: directoryHref }, 'Open the directory') : start,
      el(
        'p',
        { class: 'title-alt' },
        touch ? 'Have a keyboard? ' : 'Prefer reading? Everyone and everything is in ',
        touch ? start : el('a', { href: directoryHref }, 'the village directory'),
        touch ? '' : '.',
      ),
    );
    this.root = el('div', { class: 'title' }, card);
    parent.append(this.root);
  }

  get visible(): boolean {
    return !this.started;
  }

  /** While the game loads, a start press waits (and says so); it goes ahead once loaded. */
  setLoading(loading: boolean): void {
    this.loading = loading;
    this.startButton.setAttribute('aria-busy', String(loading));
    if (loading && this.wanted) this.startButton.replaceChildren('Loading the village…');
    else this.startButton.replaceChildren('Press ', el('kbd', {}, 'Enter'), ' to start');
    if (!loading && this.wanted) this.start();
  }

  /** The game could not load: point to the directory instead. */
  failed(): void {
    this.loading = true;
    this.broken = true;
    this.startButton.replaceChildren('The village didn’t load. Try reloading, or read the directory.');
  }

  start(): void {
    if (this.started || this.broken) return;
    if (this.loading) {
      this.wanted = true;
      this.setLoading(true);
      return;
    }
    this.started = true;
    this.root.classList.add('hidden');
    window.setTimeout(() => this.root.remove(), 600);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    this.onStart();
  }
}
