// "Where is...?": everyone and everything you can talk to, by district. Pick one
// and an arrow beside the visitor points the way.
import type { Content } from '../content/types.ts';
import type { Action } from '../game/input.ts';
import type { Lang } from '../i18n/lang.ts';
import { s } from '../i18n/strings.ts';
import { nameFor } from '../content/index.ts';
import { el, rich } from './dom.ts';

export interface WhereTarget {
  kind: 'resident' | 'place';
  id: string;
  name: string;
}

interface Item {
  button: HTMLButtonElement;
  name: HTMLElement;
  /** A resident's role, under the name. */
  role: HTMLElement | null;
  target: WhereTarget;
}

export class WhereIs {
  private readonly root: HTMLElement;
  private readonly card: HTMLElement;
  private readonly heading = el('h2');
  private readonly help = el('p');
  private readonly directory = el('a');
  private readonly list: HTMLElement;
  private readonly districts: { heading: HTMLElement; id: string }[] = [];
  private readonly items: Item[] = [];
  private selected = 0;
  private open = false;
  private onPick: (t: WhereTarget) => void = () => {};
  private onClose: () => void = () => {};

  constructor(parent: HTMLElement, content: Content, directoryHref: string, talkable: Set<string>, lang: Lang) {
    // The list is built once, in the same order in both languages; a switch only changes its words.
    const sections: HTMLElement[] = [];
    for (const d of content.districts) {
      const entries = [
        ...content.residents.filter((r) => r.district === d.id).map((r) => ({ kind: 'resident' as const, id: r.id })),
        ...content.places.filter((p) => p.district === d.id && talkable.has(p.id)).map((p) => ({ kind: 'place' as const, id: p.id })),
      ];
      if (!entries.length) continue;
      const heading = el('h3');
      this.districts.push({ heading, id: d.id });
      sections.push(heading);
      for (const { kind, id } of entries) {
        const name = el('span');
        const role = kind === 'resident' ? el('small') : null;
        const button = el('button', { class: 'where-item', type: 'button', role: 'option' }, name, role);
        const target: WhereTarget = { kind, id, name: '' };
        button.addEventListener('click', () => this.pick(target));
        this.items.push({ button, name, role, target });
        sections.push(button);
      }
    }
    this.list = el('div', { role: 'listbox' }, ...sections);
    this.card = el('div', { class: 'where-card', role: 'dialog' }, this.heading, this.help, this.list);
    this.root = el('div', { class: 'where hidden' }, this.card);
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.close();
    });
    this.setLanguage(lang, content, directoryHref);
    parent.append(this.root);
  }

  get isOpen(): boolean {
    return this.open;
  }

  /** Every word in the new language; the selection and the keyboard focus stay where they are. */
  setLanguage(lang: Lang, content: Content, directoryHref: string): void {
    const focused = document.activeElement;
    this.card.setAttribute('aria-label', s(lang, 'where.title'));
    this.heading.textContent = s(lang, 'where.title');
    this.directory.href = directoryHref;
    this.directory.textContent = s(lang, 'where.directory');
    this.help.replaceChildren(...rich(s(lang, 'where.help'), { directory: this.directory }));
    this.list.setAttribute('aria-label', s(lang, 'where.list'));
    const district = new Map(content.districts.map((d) => [d.id, d.name]));
    const role = new Map(content.residents.map((r) => [r.id, r.role]));
    for (const d of this.districts) d.heading.textContent = district.get(d.id) ?? '';
    for (const it of this.items) {
      it.target.name = nameFor(it.target.kind, it.target.id, lang);
      it.name.textContent = it.target.name;
      if (it.role) it.role.textContent = role.get(it.target.id) ?? '';
    }
    // Arabic rows are taller, so the selected one may have moved out of view: bring it back.
    if (this.open) this.items[this.selected]?.button.scrollIntoView({ block: 'nearest' });
    // The help line is rebuilt around its link: if the link had the focus, give it back.
    if (focused instanceof HTMLElement && focused !== document.activeElement && this.root.contains(focused)) {
      focused.focus({ preventScroll: true });
    }
  }

  show(onPick: (t: WhereTarget) => void, onClose: () => void): void {
    this.onPick = onPick;
    this.onClose = onClose;
    this.open = true;
    this.root.classList.remove('hidden');
    this.select(this.selected);
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.root.classList.add('hidden');
    this.onClose();
  }

  handle(action: Action): boolean {
    if (!this.open) return false;
    if (action === 'cancel' || action === 'where') this.close();
    else if (action === 'up' || action === 'left') this.select(this.selected - 1);
    else if (action === 'down' || action === 'right') this.select(this.selected + 1);
    else if (action === 'interact') this.items[this.selected]?.button.click();
    return true;
  }

  private pick(t: WhereTarget): void {
    this.close();
    this.onPick(t);
  }

  private select(i: number): void {
    if (!this.items.length) return;
    this.selected = (i + this.items.length) % this.items.length;
    this.items.forEach((it, j) => it.button.setAttribute('aria-selected', String(j === this.selected)));
    const button = this.items[this.selected]!.button;
    button.scrollIntoView({ block: 'nearest' });
    if (this.open) button.focus({ preventScroll: true });
  }
}
