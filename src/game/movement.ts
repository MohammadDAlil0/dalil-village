// Walking with tile collisions. The visitor's body is a small box at the feet;
// it slides along walls, and a near miss on a corner nudges it round.
import { TILE } from '../world/catalog.ts';

export const BODY = { halfW: 5, h: 6 } as const;
export const SPEED = 64; // px per second: 4 tiles a second
export const HURRY = 1.6; // with Shift
const NUDGE = 6; // px of corner forgiveness

export class Walker {
  private readonly solid: boolean[][];
  private readonly w: number;
  private readonly h: number;

  constructor(solid: boolean[][], widthTiles: number, heightTiles: number) {
    this.solid = solid;
    this.w = widthTiles;
    this.h = heightTiles;
  }

  /** True if the feet box at (x, y) (bottom-centre) overlaps a blocking tile or leaves the map. */
  blocked(x: number, y: number): boolean {
    const left = x - BODY.halfW;
    const right = x + BODY.halfW - 0.001;
    const top = y - BODY.h;
    const bottom = y - 0.001;
    if (left < 0 || top < 0 || right >= this.w * TILE || bottom >= this.h * TILE) return true;
    const tx0 = Math.floor(left / TILE);
    const tx1 = Math.floor(right / TILE);
    const ty0 = Math.floor(top / TILE);
    const ty1 = Math.floor(bottom / TILE);
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) if (this.solid[ty]?.[tx]) return true;
    }
    return false;
  }

  /** Moves from (x, y) by (dx, dy), one axis at a time. Returns the new position. */
  move(x: number, y: number, dx: number, dy: number): { x: number; y: number } {
    let nx = x;
    let ny = y;
    if (dx !== 0) {
      if (!this.blocked(nx + dx, ny)) nx += dx;
      else {
        nx = this.approach(nx, ny, dx, 0);
        if (dy === 0) ny = this.nudge(nx, ny, dx, 0, Math.abs(dx));
      }
    }
    if (dy !== 0) {
      if (!this.blocked(nx, ny + dy)) ny += dy;
      else {
        ny = this.approach(nx, ny, 0, dy);
        if (dx === 0) nx = this.nudge(nx, ny, 0, dy, Math.abs(dy));
      }
    }
    return { x: nx, y: ny };
  }

  /** Blocked: creep up to the wall in quarter-pixel steps so no gap is left. */
  private approach(x: number, y: number, dx: number, dy: number): number {
    const steps = Math.ceil(Math.abs(dx + dy) * 4);
    let at = dx !== 0 ? x : y;
    for (let i = 0; i < steps; i++) {
      const next = at + (dx + dy) / steps;
      if (dx !== 0 ? this.blocked(next, y) : this.blocked(x, next)) break;
      at = next;
    }
    return at;
  }

  /**
   * Blocked while walking straight: if sliding sideways by up to NUDGE px would
   * clear the way, slide toward the opening (returns the adjusted cross-axis value).
   */
  private nudge(x: number, y: number, dx: number, dy: number, step: number): number {
    for (let off = 1; off <= NUDGE; off++) {
      for (const sign of [-1, 1]) {
        if (dx !== 0) {
          const cy = y + sign * off;
          if (!this.blocked(x, cy) && !this.blocked(x + dx, cy)) return y + sign * Math.min(step, off);
        } else {
          const cx = x + sign * off;
          if (!this.blocked(cx, y) && !this.blocked(cx, y + dy)) return x + sign * Math.min(step, off);
        }
      }
    }
    return dx !== 0 ? y : x;
  }
}
