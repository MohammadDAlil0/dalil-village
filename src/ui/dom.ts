// A tiny DOM helper. Text always goes in through textContent, never innerHTML.
type Attrs = Record<string, string | boolean | undefined>;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: (Node | string | null | undefined | false)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k === 'class') node.className = String(v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children) if (c) node.append(c);
  return node;
}

/**
 * A UI string (src/i18n/strings.ts) as nodes: "[Key]" becomes <kbd>Key</kbd>, and "{name}"
 * becomes slots.name (an element, such as a link). Everything else stays plain text. Keys side
 * by side, such as [W][A][S][D], are one left-to-right group, as on the keyboard, in Arabic too.
 */
export function rich(text: string, slots: Readonly<Record<string, Node>> = {}): (Node | string)[] {
  const out: (Node | string)[] = [];
  let at = 0;
  let keys: HTMLElement | null = null;
  for (const m of text.matchAll(/\[([^\]]+)\]|\{(\w+)\}/g)) {
    const key = m[1] !== undefined ? el('kbd', {}, m[1]) : null;
    const node = key ?? slots[m[2]!];
    if (!node) continue;
    if (m.index > at) out.push(text.slice(at, m.index));
    const prev = out.at(-1);
    if (key && m.index === at && prev instanceof HTMLElement && (prev === keys || prev.tagName === 'KBD')) {
      if (prev !== keys) {
        keys = el('span', { class: 'keys', dir: 'ltr' }, prev);
        out[out.length - 1] = keys;
      }
      keys.append(key);
    } else {
      out.push(node);
    }
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

/** True when the visitor asked for less motion. */
export const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A touch screen with no fine pointer and no hover: very likely no keyboard. */
export const touchOnly = (): boolean =>
  window.matchMedia('(hover: none) and (pointer: coarse)').matches && !window.matchMedia('(any-pointer: fine)').matches;

/** One segmenter for the page, made on first use (making one is slow the first time); null without Intl.Segmenter. */
let segmenter: Intl.Segmenter | null | undefined;

/**
 * Splits text into user-perceived characters (so Arabic marks and emoji stay whole). main.ts calls
 * it once when the game has loaded, so the first dialog doesn't wait for the segmenter.
 */
export function graphemes(text: string): string[] {
  segmenter ??= typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
  return segmenter ? Array.from(segmenter.segment(text), (s) => s.segment) : Array.from(text);
}
