// The art format. Every picture in the village is made in code: small pixel grids
// for characters and props, and painter functions for buildings and the ground.
// No image files, no downloaded asset packs.
import type { LightColor, TerrainKind } from '../world/catalog.ts';

/**
 * A pixel sprite: each frame is `h` strings of `w` characters. Each character is a
 * key in `palette` ('#rrggbb' or '#rrggbbaa'); '.' and ' ' are transparent.
 */
export interface PixelSprite {
  w: number;
  h: number;
  palette: Record<string, string>;
  frames: Record<string, string[]>;
}

/** A character: 16 x 24 px frames, feet on the bottom row. */
export interface CharacterArt extends PixelSprite {
  /** Idle loop: frame names in order and ms per step (e.g. blink: ['a','a','a','a','b'], 280). */
  idle: { frames: string[]; frameMs: number };
}

/** The visitor: frames down0..2, up0..2, side0..2 (side faces right; left is mirrored). 0 is standing. */
export type VisitorFrame =
  | 'down0' | 'down1' | 'down2'
  | 'up0' | 'up1' | 'up2'
  | 'side0' | 'side1' | 'side2';

/** A light painted into the night light map, in px from the art's top-left corner. */
export interface ArtLight {
  x: number;
  y: number;
  radius: number;
  color: LightColor;
  /** Gentle flicker (lamps, lanterns, fires). */
  flicker?: boolean;
}

/**
 * Paints one place style. The canvas is (w * 16 * frames) x (h * 16 + overhang) px;
 * paint frame f into the slot starting at x = f * w * 16. Pixel-precise fillRect
 * calls and stamped PixelSprite decals only: no anti-aliased paths, gradients or text.
 */
export interface PlaceArt {
  paint(ctx: CanvasRenderingContext2D, frame: number): void;
  /**
   * Places with lettering only (one frame): the same art lettered in Arabic. The game bakes both
   * at start-up and swaps them when the language changes.
   */
  paintAr?(ctx: CanvasRenderingContext2D, frame: number): void;
  /** Lights relative to one frame's top-left corner. */
  lights: ArtLight[];
  /**
   * Work Street styles only: the centre of a small blank sign plate (at least 5 x 5 px)
   * where the game draws the case study's glowing status light (green, amber or teal).
   */
  statusLamp?: { x: number; y: number };
}

/** Paints the whole ground: grid[y][x] is the terrain under each tile. frame 0..2 animates water. */
export type TerrainPainter = (
  ctx: CanvasRenderingContext2D,
  grid: readonly (readonly TerrainKind[])[],
  frame: number,
) => void;

/** A 5 x 7 pixel font: glyph rows use '#' for ink. Unknown characters draw as a space. */
export interface PixelFont {
  w: number;
  h: number;
  glyphs: Record<string, string[]>;
}
