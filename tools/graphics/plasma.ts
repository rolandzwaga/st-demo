/**
 * The data of src/effects/plasma.s. The picture never changes: it says which of 16
 * steps of a cycle of colours a pixel has. The effect moves the cycle on, line by line.
 * Pure.
 */

import { outside, shape } from './blades.ts';
import { allOpen, toOverscanMemory, visible } from './overscan.ts';
import { encodeTable } from './tables.ts';

export const steps = 16;
/** Positions of the cycle of colours; a step of the picture is several of them. */
export const cycle = 128;

/** For a pixel of the picture, how many cycles of colours it is from the start. */
export type Field = (x: number, y: number) => number;

const centre = { x: 206, y: 137 };

/** Waves that come out of a pentagram. */
export const pentagramField: Field = (() => {
  const radius = 118;
  const corner = (index: number): string => {
    const angle = Math.PI / 2 + (4 * Math.PI * index) / 5;
    return `${centre.x + radius * Math.cos(angle)},${centre.y + radius * Math.sin(angle)},1`;
  };
  const star = shape([0, 1, 2, 3, 4, 5].map(corner).join(' '));
  return (x, y) => {
    const near = Math.max(0, outside(star, x, y));
    const ring = Math.abs(Math.hypot(x - centre.x, y - centre.y) - radius - 8);
    // The two run into each other smoothly.
    const both = -Math.log(Math.exp(-near / 7) + Math.exp(-ring / 7)) * 7;
    return both / 62;
  };
})();

const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const;

export const plasmaPicture = (field: Field): Buffer =>
  toOverscanMemory(
    {
      ...visible,
      pixels: Array.from({ length: visible.width * visible.height }, (_, index) => {
        const [x, y] = [index % visible.width, Math.floor(index / visible.width)];
        const threshold = ((bayer[(y % 4) * 4 + (x % 4)] ?? 0) + 0.5) / 16;
        return ((Math.floor(field(x, y) * steps + threshold) % steps) + steps) % steps;
      }),
    },
    allOpen,
  );

type Colour = readonly [number, number, number];

/** Once around: out of the dark through fire to a cold light, and back. */
const stops: readonly Colour[] = [
  [0, 0, 0], [1, 0, 0], [3, 0, 0], [5, 0, 0], [7, 1, 0], [7, 3, 0], [7, 5, 1], [7, 7, 4],
  [7, 6, 7], [6, 4, 7], [4, 2, 7], [3, 0, 6], [2, 0, 4], [1, 0, 2],
];

const colourAt = (position: number): number => {
  const place = (((position % cycle) + cycle) % cycle) * (stops.length / cycle);
  const [from, to] = [Math.floor(place), Math.ceil(place) % stops.length];
  return [0, 1, 2].reduce((word, part) => {
    const [low, high] = [stops[from]?.[part] ?? 0, stops[to]?.[part] ?? 0];
    return (word << 4) | Math.round(low + (high - low) * (place - from));
  }, 0);
};

/** How far the two waves move a line, in positions. */
export const waves = [
  { swing: 32, turns: 1 },
  { swing: 20, turns: 3 },
] as const;
const waveLength = 256;
const lines = 276;

/** Bytes to add for each line: positions of 32 bytes. Repeats after 256 lines. */
export const waveTable = ({ swing, turns }: (typeof waves)[number]): Buffer =>
  encodeTable({
    entry: 'word',
    length: waveLength + lines,
    valueAt: (index) =>
      32 * Math.round(swing + swing * Math.sin((2 * Math.PI * turns * index) / waveLength)),
  });

/** 16 colours for every position the waves can reach from a start within the cycle. */
export const plasmaColours = (): Buffer => {
  const positions = cycle + waves.reduce((sum, { swing }) => sum + 2 * swing, 0) + 1;
  return encodeTable({
    entry: 'word',
    length: positions * steps,
    valueAt: (index) =>
      colourAt(Math.floor(index / steps) - (index % steps) * (cycle / steps)),
  });
};
