// The title card: the village's name, one line on what this is, the controls, "Press Enter to
// start", and the switch to the other language. On touch-only devices it offers the directory.
// A language switch changes every word in place and keeps the loading (or failure) state.
import { CONTENT } from '../content/index.ts';
import type { Site } from '../content/types.ts';
import type { Lang } from '../i18n/lang.ts';
import { s, type StringKey } from '../i18n/strings.ts';
import { drawText, textWidth } from '../art/font.ts';
import { drawWordmark, WORDMARK } from '../art/wordmark.ts';
import { el, rich, touchOnly } from './dom.ts';
import { langSwitch, noMouseFocus } from './overlay.ts';

/**
 * The pixel logo, with a shadow: DALIL VILLAGE in the 5 x 7 font, or the hand-drawn قرية دليل
 * (the font has no Arabic). Both are drawn at start-up; a switch swaps them.
 */
function logo(lang: Lang): HTMLCanvasElement {
  const c = document.createElement('canvas');
  if (lang === 'ar') {
    c.width = WORDMARK.w + 4;
    c.height = WORDMARK.h + 4;
    const ctx = c.getContext('2d')!;
    drawWordmark(ctx, 2, 3, '#0f3d38');
    drawWordmark(ctx, 1, 2, '#5eead4');
    c.className = 'title-logo title-wordmark';
  } else {
    const label = CONTENT.site.name.toUpperCase();
    c.width = textWidth(label) + 4;
    c.height = 11;
    const ctx = c.getContext('2d')!;
    drawText(ctx, label, 2, 3, '#0f3d38');
    drawText(ctx, label, 1, 2, '#5eead4');
    c.className = 'title-logo';
  }
  c.setAttribute('role', 'img');
  return c;
}

export class Title {
  private readonly root: HTMLElement;
  private readonly onStart: () => void;
  private readonly touch = touchOnly();
  private readonly logos: Record<Lang, HTMLCanvasElement> = { en: logo('en'), ar: logo('ar') };
  private logo: HTMLCanvasElement;
  private readonly heading = el('h1', { class: 'sr-only' });
  private readonly tagline = el('p', { class: 'title-tagline' });
  private readonly about = el('p', { class: 'title-about' });
  private readonly controls = el('dl', { class: 'title-controls' });
  private readonly note = el('p', { class: 'touch-note' });
  private readonly startButton = el('button', { class: 'start', type: 'button' });
  private readonly openDirectory = el('a', { class: 'start' });
  private readonly directory = el('a');
  private readonly alt = el('p', { class: 'title-alt' });
  private readonly switcher: ReturnType<typeof langSwitch>;
  private lang: Lang;
  private site: Site;
  private directoryHref: string;
  private started = false;
  private loading = false;
  private wanted = false;
  private broken = false;

  constructor(parent: HTMLElement, site: Site, directoryHref: string, onStart: () => void, onLang: () => void, lang: Lang) {
    this.onStart = onStart;
    this.lang = lang;
    this.site = site;
    this.directoryHref = directoryHref;
    this.logo = this.logos[lang];
    this.startButton.addEventListener('click', () => this.start());
    this.switcher = langSwitch(onLang, 'title-lang');
    noMouseFocus(this.switcher.button);
    const card = el(
      'div',
      { class: 'title-card' },
      el('div', { class: 'title-top' }, this.switcher.button),
      this.heading,
      this.logo,
      this.tagline,
      this.about,
      this.touch ? this.note : this.controls,
      this.touch ? this.openDirectory : this.startButton,
      this.alt,
    );
    this.root = el('div', { class: 'title' }, card);
    this.render();
    parent.append(this.root);
  }

  get visible(): boolean {
    return !this.started;
  }

  /** Every word in the new language, in place: the loading or failure text and the focus stay. */
  setLanguage(lang: Lang, site: Site, directoryHref: string): void {
    const focused = document.activeElement;
    this.lang = lang;
    this.site = site;
    this.directoryHref = directoryHref;
    // Gone after Start (it stays connected while it fades out, and still follows a switch then).
    if (!this.root.isConnected) return;
    const logo = this.logos[lang];
    if (logo !== this.logo) {
      this.logo.replaceWith(logo);
      this.logo = logo;
    }
    this.render();
    // Lines with a link or button in them are rebuilt around it: if it had the focus, give it back.
    if (focused instanceof HTMLElement && focused !== document.activeElement && this.root.contains(focused)) {
      focused.focus({ preventScroll: true });
    }
  }

  /** While the game loads, a start press waits (and says so); it goes ahead once loaded. */
  setLoading(loading: boolean): void {
    this.loading = loading;
    this.startButton.setAttribute('aria-busy', String(loading));
    this.renderStart();
    if (!loading && this.wanted) this.start();
  }

  /** The game could not load: point to the directory instead. */
  failed(): void {
    this.loading = true;
    this.broken = true;
    this.renderStart();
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

  private render(): void {
    const t = (key: StringKey) => s(this.lang, key);
    this.heading.textContent = this.site.name;
    this.logo.setAttribute('aria-label', this.site.name);
    this.tagline.textContent = this.site.tagline;
    this.about.textContent = this.site.about;
    this.directory.href = this.directoryHref;
    this.directory.textContent = t('title.directory');
    if (this.touch) {
      this.note.replaceChildren(...rich(t('title.touch'), { directory: this.directory }));
      this.openDirectory.href = this.directoryHref;
      this.openDirectory.textContent = t('title.openDirectory');
      this.alt.replaceChildren(...rich(t('title.haveKeyboard'), { start: this.startButton }));
    } else {
      this.controls.replaceChildren(
        el('dt', {}, ...rich(t('title.walkKeys'))),
        el('dd', {}, t('title.walk')),
        el('dt', {}, ...rich(t('title.talkKeys'))),
        el('dd', {}, t('title.talk')),
        el('dt', {}, ...rich(t('title.closeKeys'))),
        el('dd', {}, t('title.close')),
        el('dt', {}, ...rich(t('title.moreKeys'))),
        el('dd', {}, t('title.more')),
      );
      this.alt.replaceChildren(...rich(t('title.preferReading'), { directory: this.directory }));
    }
    this.renderStart();
    this.switcher.setLanguage(this.lang);
  }

  private renderStart(): void {
    const b = this.startButton;
    if (this.broken) b.replaceChildren(s(this.lang, 'title.failed'));
    else if (this.loading && this.wanted) b.replaceChildren(s(this.lang, 'title.loading'));
    else b.replaceChildren(...rich(s(this.lang, 'title.start')));
  }
}
