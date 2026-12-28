/**
 * Pictures for a screen with some or all of its borders open, and how they are
 * laid out in memory. docs/borders.md has the measurements behind the numbers.
 */

import type { Frame } from '../frames/frame.ts';
import { drawIndexed, toPlanar } from './planar.ts';
import type { Indexed } from './planar.ts';
import { testPattern } from './test-pattern.ts';

/** Which borders are open. */
export type Borders = {
  readonly top: boolean;
  readonly bottom: boolean;
  readonly left: boolean;
  readonly right: boolean;
};

export const allOpen: Borders = { top: true, bottom: true, left: true, right: true };

/** What a capture shows: the picture and as much of the border as Hatari displays. */
export const visible = { width: 416, height: 276 } as const;

/** Where the ordinary 320 x 200 screen is in it. */
export const normal = { left: 48, top: 29, width: 320, height: 200 } as const;

const normalLineBytes = 160;
const normalRight = normal.left + normal.width;
const normalBottom = normal.top + normal.height;

/**
 * The last line that can be seen with the bottom border open. The hardware goes
 * on reading for two more, but the vertical blank has begun and they stay black.
 */
const lastLine = 273;
const blankedLines = 2;

/** Bytes the hardware reads for one line, except for the first. */
export const lineBytes = ({ left, right }: Borders): number =>
  normalLineBytes + (left ? 26 : 0) + (right ? 44 : 0);

/** The displayed lines, as positions in a capture; `end` is the first after them. */
export const displayedLines = ({ top, bottom }: Borders) => ({
  start: top ? 0 : normal.top,
  end: bottom ? lastLine + 1 : normalBottom,
});

/**
 * The code synchronises on the first displayed line, so that one keeps its side
 * borders. On a line with the left border open Hatari shows the picture 4 pixels
 * further left, so it also ends 4 pixels earlier.
 */
export const displayedColumns = (borders: Borders, y: number) =>
  y === displayedLines(borders).start
    ? { start: normal.left, end: normalRight }
    : {
        start: borders.left ? 0 : normal.left,
        end: (borders.right ? visible.width : normalRight) - (borders.left ? 4 : 0),
      };

const isDisplayed = (borders: Borders, x: number, y: number): boolean => {
  const lines = displayedLines(borders);
  const columns = displayedColumns(borders, y);
  return y >= lines.start && y < lines.end && x >= columns.start && x < columns.end;
};

const groupBytes = 8;
const groupPixels = 16;

/** The picture as it has to be in memory for these borders. */
export const toOverscanMemory = (picture: Indexed, borders: Borders): Buffer => {
  const { start, end } = displayedLines(borders);
  const line = (y: number, bytes: number, left: number): Buffer =>
    toPlanar(
      drawIndexed(Math.ceil(bytes / groupBytes) * groupPixels, 1, (x) => {
        const column = x + left;
        return column >= 0 && column < visible.width
          ? (picture.pixels[y * visible.width + column] ?? 0)
          : 0;
      }),
    ).subarray(0, bytes);
  const left = borders.left ? -4 : normal.left;
  const linesRead = end - start + (borders.bottom ? blankedLines : 0);
  return Buffer.concat([
    line(start, normalLineBytes, normal.left),
    ...Array.from({ length: linesRead - 1 }, (_, index) =>
      line(start + 1 + index, lineBytes(borders), left),
    ),
  ]);
};

const white = 1;
const edge = { top: 2, bottom: 3, left: 4, right: 5 } as const;
const edgePixels = 4;
/** The last column shown when both side borders are open. */
const right = visible.width - 5;
const bottom = lastLine;

/** Is there a mark at this position, this many pixels in from the coloured edge? */
const onMark = (position: number, spacing: number, depth: number): boolean =>
  depth >= 0 && position % spacing === 0 && depth < (position % (spacing * 4) === 0 ? 8 : 4);

const outerColour = (x: number, y: number): number => {
  if (y < edgePixels) return edge.top;
  if (y > bottom - edgePixels) return edge.bottom;
  if (x < edgePixels) return edge.left;
  if (x > right - edgePixels) return edge.right;
  if (onMark(x, 16, Math.min(y, bottom - y) - edgePixels)) return white;
  if (onMark(y, 8, Math.min(x, right - x) - edgePixels)) return white;
  if ((x + y) % 32 === 0) return white;
  // One-pixel checkerboards, in a colour of their own on each side.
  const inBlock = Math.floor(y / 16) % 3 === 1;
  if (inBlock && x >= 16 && x < 32) return (x + y) % 2 === 0 ? 0b0101 : 0b1010;
  if (inBlock && x >= 384 && x < 400) return (x + y) % 2 === 0 ? 0b0011 : 0b1100;
  return 0;
};

/**
 * The diagnostic picture for the whole visible area. In the middle is the
 * ordinary test screen; around it are coloured edges, rulers, diagonals and
 * checkerboards. Opening a border shows more of the same picture, so every
 * combination can be checked against it.
 */
export const overscanPattern: Indexed = drawIndexed(visible.width, visible.height, (x, y) =>
  x >= normal.left && x < normalRight && y >= normal.top && y < normalBottom
    ? (testPattern.pixels[(y - normal.top) * normal.width + (x - normal.left)] ?? 0)
    : outerColour(x, y),
);

/** The columns in which the raster shows behind the picture, measured. */
export const rasterBar = { left: 149, width: 80 } as const;

const linesPerHue = 46;

/**
 * Palette words for the raster, one for each line read after the first: a ramp
 * from dark to bright in each of the six hues from blue (1) to yellow (6). The
 * blanked lines at the end get none, because Hatari would show it there.
 */
export const rasterColours: readonly number[] = Array.from({ length: 275 }, (_, line) => {
  if (line >= lastLine) return 0;
  const hue = Math.floor(line / linesPerHue) + 1;
  const level = Math.floor((line % linesPerHue) / 6);
  const [red, green, blue] = [hue >> 2, (hue >> 1) & 1, hue & 1];
  return ((red << 8) | (green << 4) | blue) * level;
});

const shades = 0x22;

/** An ST colour as Hatari captures it. */
const rgbOf = (colour: number): readonly number[] =>
  [8, 4, 0].map((shift) => ((colour >> shift) & 7) * shades);

/**
 * The capture a picture should give: black wherever a border is closed, and
 * where the picture has colour 0, the raster if there is one.
 */
export const expectedCapture = (
  picture: Indexed,
  palette: readonly number[],
  borders: Borders,
  raster: readonly number[] = [],
): Frame => {
  const { start } = displayedLines(borders);
  const colourAt = (x: number, y: number): number => {
    if (!isDisplayed(borders, x, y)) return 0;
    const index = picture.pixels[y * visible.width + x] ?? NaN;
    const inBar = x >= rasterBar.left && x < rasterBar.left + rasterBar.width;
    const background = inBar ? raster[y - start - 1] : undefined;
    return index === 0 && background !== undefined ? background : (palette[index] ?? NaN);
  };
  return {
    width: visible.width,
    height: visible.height,
    rgb: Buffer.from(
      Array.from({ length: visible.width * visible.height }, (_, at) =>
        rgbOf(colourAt(at % visible.width, Math.floor(at / visible.width))),
      ).flat(),
    ),
  };
};
