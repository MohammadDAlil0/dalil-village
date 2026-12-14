// The dialog box. Text types itself out (a word at a time in Arabic, so no letter is seen in
// a shape it won't keep); any key finishes the page; E, Space or Enter goes on; Esc closes.
// Choices (links) appear after the last page and open in a new tab only when chosen.
import { scriptFor, type DialogScript } from '../content/index.ts';
import type { Action } from '../game/input.ts';
import { count, dirOf, setLang, type Lang } from '../i18n/lang.ts';
// The script is `s` in this file, so the strings helper is `t` here.
import { s as t } from '../i18n/strings.ts';
import { el, graphemes, reducedMotion } from './dom.ts';

const CHARS_PER_SECOND = 60;
const CHOICE_GUARD_MS = 250;

/** Who or what is talking. The dialog keeps it, so a language switch can fetch the same words in the other language. */
export interface Subject {
  kind: 'resident' | 'place';
  id: string;
}

/** Where each word ends, counted in glyphs: Arabic types whole words, and the last stop is the end. */
function wordEnds(glyphs: string[]): number[] {
  const ends: number[] = [];
  glyphs.forEach((g, i) => {
    const next = glyphs[i + 1];
    if (!/\s/.test(g) && (next === undefined || /\s/.test(next))) ends.push(i + 1);
  });
  if (ends.at(-1) !== glyphs.length) ends.push(glyphs.length);
  return ends;
}

export class Dialog {
  private readonly root: HTMLElement;
  private readonly speaker = el('span', { class: 'dialog-speaker', id: 'dialog-speaker' });
  private readonly role = el('span', { class: 'dialog-role' });
  private readonly pageNo = el('span', { class: 'dialog-page', 'aria-hidden': 'true' });
  private readonly text = el('p', { class: 'dialog-text', 'aria-hidden': 'true' });
  private readonly live = el('p', { class: 'sr-only', 'aria-live': 'polite' });
  private readonly foot = el('div', { class: 'dialog-foot' });
  private readonly hint = el('span', { class: 'dialog-hint' });

  private subject: Subject | null = null;
  private script: DialogScript | null = null;
  private page = 0;
  private glyphs: string[] = [];
  /** Arabic only: the glyph counts typing may stop at (word ends). Empty: any glyph. */
  private stops: number[] = [];
  private shown = 0;
  private typing = false;
  private startedAt = 0;
  private raf = 0;
  private choices: HTMLElement[] = [];
  private selected = 0;
  private choicesAt = 0;
  private onClose: (() => void) | null = null;
  private onChoose: ((label: string) => void) | null = null;
  private lang: Lang;

  constructor(parent: HTMLElement, lang: Lang) {
    this.lang = lang;
    this.root = el(
      'section',
      { class: 'dialog hidden', role: 'dialog', 'aria-labelledby': 'dialog-speaker' },
      el('div', { class: 'dialog-head' }, this.speaker, this.role, this.pageNo),
      this.text,
      this.live,
      this.foot,
    );
    this.setDirection();
    parent.append(this.root);
  }

  get isOpen(): boolean {
    return this.script !== null;
  }

  /** Opens the dialog for a resident or a place. False if it has nothing to say. */
  open(subject: Subject, onClose: () => void, onChoose?: (label: string) => void): boolean {
    const script = scriptFor(subject.kind, subject.id, this.lang);
    if (!script || !script.pages.length) return false;
    this.subject = subject;
    this.script = script;
    this.onClose = onClose;
    this.onChoose = onChoose ?? null;
    this.renderHead();
    this.root.classList.remove('hidden');
    this.showPage(0);
    return true;
  }

  /**
   * The same subject in another language: the same page, shown whole (typing finished), and the
   * same choice selected. If the words don't line up (another page count), the dialog closes.
   */
  setLanguage(lang: Lang): void {
    this.lang = lang;
    this.setDirection();
    if (!this.subject || !this.script) return;
    const script = scriptFor(this.subject.kind, this.subject.id, lang);
    if (!script || script.pages.length !== this.script.pages.length) {
      this.close();
      return;
    }
    const selected = this.choices.length ? this.selected : -1;
    // The choices are made again: one that had the keyboard focus (Tab) gets it back.
    const focused = this.choices.indexOf(document.activeElement as HTMLElement);
    cancelAnimationFrame(this.raf);
    this.typing = false;
    this.script = script;
    this.renderHead();
    this.showPage(this.page, true);
    if (selected >= 0) this.select(selected);
    if (focused >= 0) this.choices[focused]?.focus({ preventScroll: true });
  }

  close(): void {
    if (!this.script) return;
    cancelAnimationFrame(this.raf);
    this.script = null;
    this.subject = null;
    this.typing = false;
    this.root.classList.add('hidden');
    this.foot.replaceChildren();
    this.choices = [];
    const cb = this.onClose;
    this.onClose = null;
    cb?.();
  }

  /** Handles a key press while open. Always consumes it. */
  handle(action: Action): boolean {
    if (!this.script) return false;
    if (action === 'cancel') {
      this.close();
      return true;
    }
    if (this.typing) {
      // Any key finishes the page.
      this.finishTyping();
      return true;
    }
    const last = this.page >= this.script.pages.length - 1;
    if (this.choices.length) {
      // The choices are a row that runs right to left in Arabic: ← always moves the highlight left on screen.
      const rtl = dirOf(this.lang) === 'rtl';
      if (action === 'up' || action === (rtl ? 'right' : 'left')) return this.select(this.selected - 1), true;
      if (action === 'down' || action === (rtl ? 'left' : 'right')) return this.select(this.selected + 1), true;
      if (action === 'interact' && performance.now() - this.choicesAt > CHOICE_GUARD_MS) {
        this.choices[this.selected]?.click();
      }
      return true;
    }
    if (action === 'interact') {
      if (last) this.close();
      else this.showPage(this.page + 1);
    }
    return true;
  }

  /** The text and its screen-reader copy have their language and direction set, never guessed. */
  private setDirection(): void {
    for (const node of [this.text, this.live]) setLang(node, this.lang);
  }

  private renderHead(): void {
    const s = this.script!;
    this.speaker.textContent = s.speaker;
    this.role.replaceChildren();
    if (s.status) {
      const dot = el('span', { class: 'dot', 'aria-hidden': 'true' });
      this.role.style.color = s.status.color;
      this.role.append(dot, el('span', { class: 'role-text' }, s.role ?? s.status.label));
    } else {
      this.role.style.color = '';
      if (s.role) this.role.append(s.role);
    }
  }

  private showPage(n: number, whole = false): void {
    const s = this.script!;
    this.page = n;
    const body = s.pages[n] ?? '';
    this.pageNo.textContent = s.pages.length > 1 ? count(n + 1, s.pages.length, this.lang) : '';
    this.live.textContent = t(this.lang, 'dialog.spoken', { speaker: s.speaker, text: body });
    this.foot.replaceChildren();
    this.choices = [];
    this.glyphs = graphemes(body);
    this.stops = this.lang === 'ar' ? wordEnds(this.glyphs) : [];
    if (whole || reducedMotion()) {
      this.shown = this.glyphs.length;
      this.text.textContent = body;
      this.afterTyping();
      return;
    }
    this.shown = 0;
    this.text.textContent = '';
    this.typing = true;
    this.startedAt = performance.now();
    this.hint.textContent = t(this.lang, 'dialog.skip');
    this.foot.append(this.hint);
    const tick = () => {
      const due = Math.min(this.glyphs.length, Math.floor(((performance.now() - this.startedAt) / 1000) * CHARS_PER_SECOND) + 1);
      const want = this.upTo(due);
      if (want !== this.shown) {
        this.shown = want;
        this.text.textContent = this.glyphs.slice(0, want).join('');
      }
      if (this.shown >= this.glyphs.length) this.finishTyping();
      else this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  /** How many glyphs to show once `due` are due: any number in English, whole words in Arabic (the first at once). */
  private upTo(due: number): number {
    if (!this.stops.length) return due;
    let n = this.stops[0]!;
    for (const end of this.stops) {
      if (end > due) break;
      n = end;
    }
    return n;
  }

  private finishTyping(): void {
    cancelAnimationFrame(this.raf);
    this.typing = false;
    this.text.textContent = this.glyphs.join('');
    this.afterTyping();
  }

  private afterTyping(): void {
    const s = this.script!;
    const lang = this.lang;
    const last = this.page >= s.pages.length - 1;
    this.foot.replaceChildren();
    if (last && s.links.length) {
      // Every link opens an English page; in Arabic, link.label says so.
      const labels = s.links.map((link) => t(lang, 'link.label', { label: link.label }));
      s.links.forEach((link, i) => {
        const a = el(
          'a',
          { class: 'choice', href: link.href, hreflang: lang === 'en' ? undefined : 'en', target: '_blank', rel: 'noopener noreferrer', role: 'option' },
          `${labels[i]} ${t(lang, 'link.arrow')}`,
        );
        a.addEventListener('click', () => {
          this.onChoose?.(link.label);
          this.close();
        });
        this.choices.push(a);
      });
      const notNow = t(lang, 'dialog.notNow');
      const stay = el('button', { class: 'choice', type: 'button', role: 'option' }, notNow);
      stay.addEventListener('click', () => this.close());
      this.choices.push(stay);
      const list = el('div', { role: 'listbox', 'aria-label': t(lang, 'dialog.choices'), class: 'dialog-choices' }, ...this.choices);
      this.foot.append(list);
      this.select(0);
      this.choicesAt = performance.now();
      this.hint.textContent = t(lang, 'dialog.choose');
      const choices = [...labels, notNow].join(t(lang, 'list.sep'));
      this.live.textContent += ` ${t(lang, 'dialog.spokenChoices', { choices })}`;
    } else {
      this.hint.textContent = t(lang, last ? 'dialog.close' : 'dialog.next');
    }
    this.foot.append(this.hint);
  }

  private select(i: number): void {
    if (!this.choices.length) return;
    this.selected = (i + this.choices.length) % this.choices.length;
    this.choices.forEach((c, j) => c.setAttribute('aria-selected', String(j === this.selected)));
  }
}
