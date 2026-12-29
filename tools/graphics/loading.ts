/**
 * The blood that rises through the letters of the loading screen: the waves on it for
 * src/demo/loading.s, and a model of what that shows. Pure.
 */

import { lowRes } from './planar.ts';
import type { Indexed } from './planar.ts';
import { encodeTable } from './tables.ts';

export const columns = 40;
/** Frames until the waves are where they were. */
const turn = 64;
/** loading_level counts in parts of a line. */
export const levelOfLine = 128;

/** One that goes to the left and one that goes to the right, in lines, long enough for any frame. */
const wave = (height: number, length: number, count: number): readonly number[] =>
  Array.from({ length: count }, (_, index) =>
    Math.round(height * Math.sin((2 * Math.PI * index * length) / turn)) + 0);
const waves = { left: wave(2.4, 3, turn + columns), right: wave(1.8, 5, turn + columns) } as const;

const steepest = 4;

/**
 * The waves, as offsets into what is behind them: the line, times 160 bytes, that a surface
 * is at, for all heights from below the screen to above it.
 */
export const loadingTable = (): Buffer => {
  const places = [
    ...[...waves.left, ...waves.right].map((height) => height * 2),
    ...Array.from({ length: lowRes.height + 1 + 3 * steepest }, (_, index) =>
      (lowRes.height - Math.min(lowRes.height, Math.max(0, index - steepest))) * 160),
  ];
  return encodeTable({ entry: 'word', length: places.length, valueAt: (index) => places[index] ?? 0 });
};

/** How many lines of each column are below the surface, if they all follow it at once. */
export const bloodHeights = (level: number, frame: number): readonly number[] =>
  Array.from({ length: columns }, (_, column) => {
    const time = frame % turn;
    const height =
      Math.floor(level / levelOfLine) + (waves.left[time + column] ?? 0) + (waves.right[turn - time + column] ?? 0);
    return Math.min(lowRes.height, Math.max(0, height));
  });

/** The picture with blood up to these heights: colours 8 to 15 are 0 to 7 without it. */
export const withBlood = (picture: Indexed, heights: readonly number[]): Indexed => ({
  ...picture,
  pixels: picture.pixels.map((colour, index) => {
    const [x, y] = [index % picture.width, Math.floor(index / picture.width)];
    return picture.height - 1 - y < (heights[x >> 3] ?? 0) ? colour : colour & 7;
  }),
});
