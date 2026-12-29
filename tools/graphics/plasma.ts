/**
 * The data of src/effects/plasma.s. The picture never changes: it says which of 7
 * steps of a cycle of colours a pixel has, in three planes. The effect moves the cycle on,
 * line by line. The fourth plane is the shadow of a text (shadow.ts).
 * Pure.
 */

import { faded, fullLevel } from './fade.ts';
import type { Frame } from '../frames/frame.ts';
import { outside, shape } from './blades.ts';
import { allOpen, displayedColumns, displayedLines, toOverscanMemory, visible } from './overscan.ts';
import { isInShadow, shadowLast, shadowSpeed } from './shadow.ts';
import { encodeTable } from './tables.ts';

/** Colour 0 is not one of them. It is black, as is the border. */
export const steps = 7;
/** What the shadow adds to a colour. */
const shadow = 8;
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

/** The colour of every pixel, 1 to 7. */
export const plasmaColour = (field: Field, x: number, y: number): number => {
  const threshold = ((bayer[(y % 4) * 4 + (x % 4)] ?? 0) + 0.5) / 16;
  return 1 + (((Math.floor(field(x, y) * steps + threshold) % steps) + steps) % steps);
};

export const plasmaPicture = (field: Field): Buffer =>
  toOverscanMemory(
    {
      ...visible,
      pixels: Array.from({ length: visible.width * visible.height }, (_, index) =>
        plasmaColour(field, index % visible.width, Math.floor(index / visible.width)),
      ),
    },
    allOpen,
  );

type Colour = readonly [number, number, number];

/**
 * Once around: out of the dark through fire to a cold light, and back. Never black: a shadow
 * could not be seen there.
 */
const stops: readonly Colour[] = [
  [2, 0, 1], [2, 0, 0], [4, 0, 0], [5, 0, 0], [7, 1, 0], [7, 3, 0], [7, 5, 1], [7, 7, 4],
  [7, 6, 7], [6, 4, 7], [4, 2, 7], [3, 0, 6], [2, 0, 5], [2, 0, 3],
];

/** Red, green and blue in the light, and how much of it is left in the shadow, which is a little blue. */
const lit = [1, 1, 1] as const;
const shaded = [0.28, 0.2, 0.34] as const;

const colourAt = (position: number, light: readonly [number, number, number]): number => {
  const place = (((position % cycle) + cycle) % cycle) * (stops.length / cycle);
  const [from, to] = [Math.floor(place), Math.ceil(place) % stops.length];
  return light.reduce((word, brightness, part) => {
    const [low, high] = [stops[from]?.[part] ?? 0, stops[to]?.[part] ?? 0];
    return (word << 4) | Math.round((low + (high - low) * (place - from)) * brightness);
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

/** The palette of one position in the cycle: in the light, and in the shadow. */
export const plasmaPalette = (position: number): readonly number[] =>
  [lit, shaded].flatMap((light) => [
    0,
    ...Array.from({ length: steps }, (_, step) => colourAt((position % cycle) - step * (cycle / steps), light)),
  ]);

/**
 * What the effect shows in a frame, as a capture of the whole monitor sees it: the
 * description the tests hold it to. `volume` is that of voice B, `level` the brightness
 * during a fade.
 */
export const plasmaFrame = (field: Field, frame: number, volume: number, level = fullLevel): Frame => {
  const [first, second] = waves.map(waveTable) as [Buffer, Buffer];
  const pushed = (3 * frame + 2 * volume) % waveLength;
  const moved = Math.min(shadowSpeed * frame, shadowLast);
  const positionOf = (line: number): number =>
    ((2 * frame) % cycle) +
    (first.readInt16BE(2 * (pushed + line)) +
      second.readInt16BE(2 * ((((-2 * frame) % waveLength) + waveLength) % waveLength + line))) / 32;
  const palettes = Array.from({ length: lines }, (_, line) =>
    plasmaPalette(positionOf(line)).map((colour) => faded(colour, level)),
  );
  // The line at which the bottom border is opened has no time for colours 8 to 15.
  const without = 229;
  const word = (x: number, y: number): number => {
    const { start, end } = displayedColumns(allOpen, y);
    if (y >= displayedLines(allOpen).end || x < start || x >= end) return 0;
    const colour = plasmaColour(field, x, y) + (isInShadow(x, y, moved, pushed) ? shadow : 0);
    // Colours 1 to 7 of the next line come in while the end of this one is drawn.
    const ahead = y > 0 && colour < 8 && x >= 373 + 4 * colour ? 1 : 0;
    const line = Math.max(0, y - 1) + ahead - (y === without && colour >= 8 ? 1 : 0);
    return palettes[line]?.[colour] ?? 0;
  };
  return {
    ...visible,
    rgb: Buffer.from(
      Array.from({ length: visible.width * visible.height }, (_, index) => {
        const colour = word(index % visible.width, Math.floor(index / visible.width));
        return [(colour >> 8) * 0x22, ((colour >> 4) & 7) * 0x22, (colour & 7) * 0x22];
      }).flat(),
    ),
  };
};

/** The palettes of all positions the waves can reach from a start within the cycle. */
export const plasmaColours = (): Buffer => {
  const positions = cycle + waves.reduce((sum, { swing }) => sum + 2 * swing, 0) + 1;
  const colours = Array.from({ length: positions }, (_, position) => plasmaPalette(position)).flat();
  return encodeTable({ entry: 'word', length: colours.length, valueAt: (index) => colours[index] ?? 0 });
};
