// The village's Arabic name, قرية دليل, hand-drawn once as a pixel grid ('#' is ink): the 5 x 7
// font has no Arabic letters, and Arabic is never drawn with fillText. One line, 11 px tall so
// the dots and the tails fit, joined right to left as Arabic is written. Read from the right:
// ق joined to ر, then ي joined to ة; a space; then د, and ل joined to ي and to the last ل.
// The gate's Arabic banner and the Arabic title card both draw it.

const ROWS = [
  '....#.....#.............................',
  '....#.....#.............................',
  '....#.....#.............................',
  '....#.....#...........#.#............#.#',
  '....#.....#...#.........................',
  '....#.....#....#......##.............##.',
  '....#..#..#.....#....#..#....#......#..#',
  '....#..#..#.....#....#..#....#...#..#..#',
  '#...#######..####.....########...######.',
  '#...#...........................#.......',
  '.###..#.#.................#.#..#........',
] as const;

export const WORDMARK = {
  w: ROWS[0].length,
  h: ROWS.length,
  rows: ROWS,
  /** Columns before this one are دليل (on the left); from here on, قرية. The space between is empty. */
  split: 19,
} as const;

/**
 * Draws the wordmark with its top-left at (x, y), one ink pixel per '#'. In two colours (as the
 * English gate has DALIL and VILLAGE), دليل takes `dalil` and قرية takes `village`.
 */
export function drawWordmark(ctx: CanvasRenderingContext2D, x: number, y: number, village: string, dalil = village): void {
  for (let r = 0; r < WORDMARK.h; r++) {
    const row = WORDMARK.rows[r]!;
    for (let c = 0; c < WORDMARK.w; c++) {
      if (row[c] !== '#') continue;
      ctx.fillStyle = c < WORDMARK.split ? dalil : village;
      ctx.fillRect(Math.round(x) + c, Math.round(y) + r, 1, 1);
    }
  }
}
