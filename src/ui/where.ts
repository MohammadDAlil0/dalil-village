// "Where is...?": everyone and everything you can talk to, by district. Pick one
// and an arrow beside the visitor points the way.
import type { Content } from '../content/types.ts';
import type { Action } from '../game/input.ts';
import { el } from './dom.ts';

export interface WhereTarget {
  kind: 'resident' | 'place';
  id: string;
  name: string;
}

export class WhereIs {
  private readonly root: HTMLElement;
  private readonly items: { button: HTMLButtonElement; target: WhereTarget }[] = [];
  private selected = 0;
  private open = false;
  private onPick: (t: WhereTarget) => void = () => {};
  private onClose: () => void = () => {};

  constructor(parent: HTMLElement, content: Content, directoryHref: string, talkable: Set<string>) {
    const sections: HTMLElement[] = [];
    for (const d of content.districts) {
      const entries: WhereTarget[] = [
        ...content.residents.filter((r) => r.district === d.id).map((r) => ({ kind: 'resident' as const, id: r.id, name: r.name, sub: r.role })),
        ...content.places
          .filter((p) => p.district === d.id && talkable.has(p.id))
          .map((p) => ({ kind: 'place' as const, id: p.id, name: p.work ? (content.work.find((w) => w.slug === p.work)?.title ?? p.name) : p.name })),
      ];
      if (!entries.length) continue;
      sections.push(el('h3', {}, d.name));
      for (const t of entries) {
        const sub = 'sub' in t ? (t as { sub: string }).sub : '';
        const button = el('button', { class: 'where-item', type: 'button', role: 'option' }, t.name, sub ? el('small', {}, sub) : null);
        const target: WhereTarget = { kind: t.kind, id: t.id, name: t.name };
        button.addEventListener('click', () => this.pick(target));
        this.items.push({ button, target });
        sections.push(button);
      }
    }
    this.root = el(
      'div',
      { class: 'where hidden' },
      el(
        'div',
        { class: 'where-card', role: 'dialog', 'aria-label': 'Where is…?' },
        el('h2', {}, 'Where is…?'),
        el('p', {}, 'Pick someone or somewhere and an arrow will point the way. ', el('kbd', {}, '↑'), el('kbd', {}, '↓'), ' choose · ', el('kbd', {}, 'E'), ' go · ', el('kbd', {}, 'Esc'), ' close. Or read ', el('a', { href: directoryHref }, 'the directory'), '.'),
        el('div', { role: 'listbox', 'aria-label': 'Residents and places' }, ...sections),
      ),
    );
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.close();
    });
    parent.append(this.root);
  }

  get isOpen(): boolean {
    return this.open;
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
