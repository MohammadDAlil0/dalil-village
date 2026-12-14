// Keyboard input for the whole page, in one place. Physical key codes, so W A S D
// work on any keyboard layout. Held keys drive walking; presses drive everything else.

export type Action = 'interact' | 'cancel' | 'sound' | 'where' | 'time' | 'lang' | 'up' | 'down' | 'left' | 'right';

const MOVE: Record<string, 'up' | 'down' | 'left' | 'right'> = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
};

const PRESS: Record<string, Action> = {
  KeyE: 'interact',
  Space: 'interact',
  Enter: 'interact',
  NumpadEnter: 'interact',
  Escape: 'cancel',
  KeyM: 'sound',
  KeyQ: 'where',
  KeyN: 'time',
  KeyL: 'lang', // English or Arabic: handled in main.ts, before the scene, the dialog or "Where is…?"
};

export class Input {
  private held = new Set<string>();
  private listeners: ((action: Action, e: KeyboardEvent) => boolean | void)[] = [];

  constructor() {
    window.addEventListener('keydown', (e) => this.onDown(e));
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    // Never leave a key "stuck" when the window loses focus.
    window.addEventListener('blur', () => this.held.clear());
    document.addEventListener('visibilitychange', () => this.held.clear());
  }

  /** Listeners run newest first; one that returns true consumes the press. */
  onPress(fn: (action: Action, e: KeyboardEvent) => boolean | void): () => void {
    this.listeners.unshift(fn);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }

  /** The walking direction from held keys, not yet normalised. */
  direction(): { x: number; y: number; hurry: boolean } {
    let x = 0;
    let y = 0;
    for (const code of this.held) {
      const m = MOVE[code];
      if (m === 'left') x -= 1;
      else if (m === 'right') x += 1;
      else if (m === 'up') y -= 1;
      else if (m === 'down') y += 1;
    }
    const hurry = this.held.has('ShiftLeft') || this.held.has('ShiftRight');
    return { x: Math.sign(x), y: Math.sign(y), hurry };
  }

  clearHeld(): void {
    this.held.clear();
  }

  private onDown(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts alone
    const target = e.target as HTMLElement | null;
    const onControl = !!target?.closest?.('a, button, input, textarea, select');
    const move = MOVE[e.code];
    const action = PRESS[e.code] ?? move;
    // Enter or Space on a focused link or button is the browser's to handle.
    if (onControl && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space')) return;
    if (move || e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.held.add(e.code);
    if (!action) return;
    if (move || e.code === 'Space') e.preventDefault(); // no page scrolling
    if (e.repeat && !move) return;
    for (const l of this.listeners) {
      if (l(action, e) === true) {
        e.preventDefault();
        return;
      }
    }
  }
}
