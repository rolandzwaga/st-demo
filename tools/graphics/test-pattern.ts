/**
 * The diagnostic test screen. It is made to give mistakes away, not to look
 * good:
 *
 * - The outermost four pixels of each edge have a colour of their own, and the
 *   very first and last pixel of the screen are white: shows a display that is
 *   shifted, clipped or upside down.
 * - Rulers inside the edges mark every 16th pixel and every 8th line, each
 *   fourth mark longer.
 * - 16 bars, one per colour: a wrong or missing palette entry. They are 18
 *   pixels wide, so they do not hide mistakes at the 16-pixel groups.
 * - Four blocks, each in one bitplane only: planes in the wrong order.
 * - One-pixel patterns: checkerboard, columns, lines, and all planes changing
 *   at every pixel.
 * - Diagonals: words or lines in the wrong order.
 */

import { drawIndexed, lowRes } from './planar.ts';
import type { Indexed } from './planar.ts';

/** Every level of every component occurs. Entry 0 is also the border. */
export const testPalette: readonly number[] = [
  0x000, 0x777, 0x700, 0x070, 0x007, 0x770, 0x077, 0x707, //
  0x111, 0x222, 0x333, 0x444, 0x555, 0x666, 0x730, 0x037,
];

const background = 0;
const white = 1;
const edge = { top: 2, bottom: 3, left: 4, right: 5 } as const;

const edgePixels = 4;
const [right, bottom] = [lowRes.width - 1, lowRes.height - 1];

/** The part inside edges and rulers: 288 pixels wide, starting at 16. */
const inner = { left: 16, width: 288 } as const;
const blockWidth = inner.width / 4;

const edgeColour = (x: number, y: number): number | undefined =>
  (x === 0 && y === 0) || (x === right && y === bottom)
    ? white
    : y < edgePixels
      ? edge.top
      : y > bottom - edgePixels
        ? edge.bottom
        : x < edgePixels
          ? edge.left
          : x > right - edgePixels
            ? edge.right
            : undefined;

/** Is there a mark at this position, this many pixels in from the coloured edge? */
const onMark = (position: number, spacing: number, depth: number): boolean =>
  position % spacing === 0 && depth < (position % (spacing * 4) === 0 ? 8 : 4);

const onRuler = (x: number, y: number): boolean =>
  onMark(x, 16, Math.min(y, bottom - y) - edgePixels) ||
  onMark(y, 8, Math.min(x, right - x) - edgePixels);

const pixelPatterns: readonly ((x: number, y: number) => number)[] = [
  (x, y) => ((x + y) % 2 === 0 ? white : background),
  (x) => (x % 2 === 0 ? white : background),
  (_, y) => (y % 2 === 0 ? white : background),
  (x, y) => ((x + y) % 2 === 0 ? 0b0101 : 0b1010),
];

const innerColour = (x: number, y: number): number => {
  const column = x - inner.left;
  if (column < 0 || column >= inner.width) return background;
  const block = Math.floor(column / blockWidth);
  if (y >= 16 && y < 64) return Math.floor(column / (inner.width / lowRes.colours));
  if (y >= 72 && y < 104) return 1 << block;
  if (y >= 112 && y < 144) return pixelPatterns[block]?.(x, y) ?? background;
  if (y >= 152 && y < 184) return (x + y) % 32 === 0 ? white : background;
  return background;
};

export const testPattern: Indexed = drawIndexed(
  lowRes.width,
  lowRes.height,
  (x, y) => edgeColour(x, y) ?? (onRuler(x, y) ? white : innerColour(x, y)),
);
