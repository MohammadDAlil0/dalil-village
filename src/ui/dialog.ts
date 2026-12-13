// The dialog box. Text types itself out; any key finishes the page; E, Space or
// Enter goes on; Esc closes. Choices (links) appear after the last page and open
// in a new tab only when chosen.
import type { DialogScript } from '../content/index.ts';
import type { Action } from '../game/input.ts';
import { el, graphemes, reducedMotion } from './dom.ts';

const CHARS_PER_SECOND = 60;
const CHOICE_GUARD_MS = 250;

export class Dialog {
  private readonly root: HTMLElement;
  private readonly speaker = el('span', { class: 'dialog-speaker', id: 'dialog-speaker' });
  private readonly role = el('span', { class: 'dialog-role' });
  private readonly pageNo = el('span', { class: 'dialog-page', 'aria-hidden': 'true' });
  private readonly text = el('p', { class: 'dialog-text', 'aria-hidden': 'true', dir: 'auto' });
  private readonly live = el('p', { class: 'sr-only', 'aria-live': 'polite' });
  private readonly foot = el('div', { class: 'dialog-foot' });
  private readonly hint = el('span', { class: 'dialog-hint' });

  private script: DialogScript | null = null;
  private page = 0;
  private glyphs: string[] = [];
  private shown = 0;
  private typing = false;
  private startedAt = 0;
  private raf = 0;
  private choices: HTMLElement[] = [];
  private selected = 0;
  private choicesAt = 0;
  private onClose: (() => void) | null = null;
  private onChoose: ((label: string) => void) | null = null;

  constructor(parent: HTMLElement) {
    this.root = el(
      'section',
      { class: 'dialog hidden', role: 'dialog', 'aria-labelledby': 'dialog-speaker' },
      el('div', { class: 'dialog-head' }, this.speaker, this.role, this.pageNo),
      this.text,
      this.live,
      this.foot,
    );
    parent.append(this.root);
  }

  get isOpen(): boolean {
    return this.script !== null;
  }

  open(script: DialogScript, onClose: () => void, onChoose?: (label: string) => void): void {
    this.script = script;
    this.onClose = onClose;
    this.onChoose = onChoose ?? null;
    this.speaker.textContent = script.speaker;
    this.role.replaceChildren();
    if (script.status) {
      const dot = el('span', { class: 'dot', 'aria-hidden': 'true' });
      this.role.style.color = script.status.color;
      this.role.append(dot, el('span', { class: 'role-text' }, script.role ?? script.status.label));
    } else {
      this.role.style.color = '';
      if (script.role) this.role.append(script.role);
    }
    this.root.classList.remove('hidden');
    this.showPage(0);
  }

  close(): void {
    if (!this.script) return;
    cancelAnimationFrame(this.raf);
    this.script = null;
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
      if (action === 'up' || action === 'left') return this.select(this.selected - 1), true;
      if (action === 'down' || action === 'right') return this.select(this.selected + 1), true;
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

  private showPage(n: number): void {
    const s = this.script!;
    this.page = n;
    const body = s.pages[n] ?? '';
    this.pageNo.textContent = s.pages.length > 1 ? `${n + 1}/${s.pages.length}` : '';
    this.live.textContent = `${s.speaker}: ${body}`;
    this.foot.replaceChildren();
    this.choices = [];
    this.glyphs = graphemes(body);
    if (reducedMotion()) {
      this.shown = this.glyphs.length;
      this.text.textContent = body;
      this.afterTyping();
      return;
    }
    this.shown = 0;
    this.text.textContent = '';
    this.typing = true;
    this.startedAt = performance.now();
    this.hint.textContent = 'E: skip · Esc: close';
    this.foot.append(this.hint);
    const tick = () => {
      const want = Math.min(this.glyphs.length, Math.floor(((performance.now() - this.startedAt) / 1000) * CHARS_PER_SECOND) + 1);
      if (want !== this.shown) {
        this.shown = want;
        this.text.textContent = this.glyphs.slice(0, want).join('');
      }
      if (this.shown >= this.glyphs.length) this.finishTyping();
      else this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  private finishTyping(): void {
    cancelAnimationFrame(this.raf);
    this.typing = false;
    this.text.textContent = this.glyphs.join('');
    this.afterTyping();
  }

  private afterTyping(): void {
    const s = this.script!;
    const last = this.page >= s.pages.length - 1;
    this.foot.replaceChildren();
    if (last && s.links.length) {
      for (const link of s.links) {
        const a = el('a', { class: 'choice', href: link.href, target: '_blank', rel: 'noopener noreferrer', role: 'option' }, `${link.label} ↗`);
        a.addEventListener('click', () => {
          this.onChoose?.(link.label);
          this.close();
        });
        this.choices.push(a);
      }
      const stay = el('button', { class: 'choice', type: 'button', role: 'option' }, 'Not now');
      stay.addEventListener('click', () => this.close());
      this.choices.push(stay);
      const list = el('div', { role: 'listbox', 'aria-label': 'Choices', class: 'dialog-choices' }, ...this.choices);
      this.foot.append(list);
      this.select(0);
      this.choicesAt = performance.now();
      this.hint.textContent = '←/→ choose · E: pick · Esc: close';
      const labels = this.choices.map((c) => c.textContent?.replace(' ↗', '')).join(', ');
      this.live.textContent += ` Choices: ${labels}. Left and right arrows choose; E picks.`;
    } else {
      this.hint.textContent = last ? 'E or Esc: close' : 'E: next · Esc: close';
    }
    this.foot.append(this.hint);
  }

  private select(i: number): void {
    if (!this.choices.length) return;
    this.selected = (i + this.choices.length) % this.choices.length;
    this.choices.forEach((c, j) => c.setAttribute('aria-selected', String(j === this.selected)));
  }
}
