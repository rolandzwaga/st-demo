/**
 * What is below the surface of the lake: the moon gets smaller and smaller, and past you rise those who went before. The same
 * whole numbers as in `src/effects/deep.s`, and the pictures and tables for that. Pure.
 *
 * Everybody has columns of their own as long as they are there, so that nothing has to be drawn in front of anything: only
 * bubbles go across, and those are one plane.
 */

import { readEnding } from '../ending/asset.ts';
import { bodySizes, sunken } from '../ending/scene.ts';
import { clamp, smooth } from '../ending/shapes.ts';
import type { Ink } from '../ending/shapes.ts';
import { beats, endingTimes } from '../ending/times.ts';
import { chance } from '../ending/shapes.ts';
import { dimmed, inColumns, lakeLines } from './lake.ts';

const width = 320;
const upTo = <T>(count: number, make: (index: number) => T): readonly T[] => Array.from({ length: count }, (_, index) => make(index));

/** Pictures: the first one, and how many. */
export const [firstDeep, deepPictures] = [endingTimes.under / 2, (endingTimes.dark - endingTimes.under) / 2] as const;
/** How far you have sunk, 0 to 1. */
const sunk = (index: number): number => index / deepPictures;

/* The moon. */

/** How large it should be. It is as large as there has been time to make it. */
export const radiusTable = (): readonly number[] => upTo(deepPictures, (index) =>
  Math.max(1, Math.round(sunken.radius * (1 - sunk(index)) ** 1.25)));
/** Lines above and below its middle, and columns to each side, with 5 empty pixels more: 2 for the waves, and it never gets 3 smaller at once. */
export const moonLines = (radius: number): number => Math.ceil((7 * (radius + 5)) / 5);
export const moonColumns = (radius: number): number => (moonLines(radius) + 15) >> 4;
export const moonLine = (picture: number): number => 88 - (((picture - firstDeep) * 9) >> 8);
/** From one pixel to the next in the large one, in 1024ths. */
export const moonStep = (radius: number): number => Math.floor((sunken.radius * 1024) / radius);
const from = (index: number, radius: number): number => {
  const step = moonStep(radius) * 64;
  return ((sunken.size / 2) * 65536 + (step >> 1) + index * step) >> 16;
};
/** A pixel of the moon with that radius, counted from its middle. */
const moonAt = (x: number, y: number, radius: number): number => {
  const [column, line] = [from(x, radius), from(y, radius)];
  return column < 0 || line < 0 || column >= sunken.size || line >= sunken.size ? 0 : readMoon()[line * sunken.size + column] ?? 0;
};
let made: Uint8Array | undefined;
const readMoon = (): Uint8Array => (made ??= readEnding().moon.pixels);

/** The water between you and it: a line shows another one. */
export const swell = (): readonly number[] => upTo(256, (phase) => Math.round(2.2 * Math.sin((2 * Math.PI * phase) / 256)));
export const [swellLine, swellPicture] = [8, 7] as const;
/** Below this radius it is half as much. */
export const smallMoon = 20;

/* Those who went before. */

export type Body = { readonly size: number; readonly kind: number; readonly column: number; readonly begins: number };
/** By how much they rise in a picture, in 256ths of a line, by size. */
export const bodySpeeds = [538, 369, 256] as const;
export const bodies: readonly Body[] = [
  { size: 2, kind: 0, column: 4, begins: 846 },
  { size: 1, kind: 1, column: 0, begins: 846 },
  { size: 2, kind: 1, column: 12, begins: 870 },
  { size: 0, kind: 0, column: 14, begins: 873 },
  { size: 2, kind: 2, column: 6, begins: 900 },
  { size: 1, kind: 2, column: 16, begins: 960 },
  { size: 2, kind: 2, column: 12, begins: 960 },
  { size: 2, kind: 1, column: 10, begins: 975 },
  { size: 2, kind: 0, column: 17, begins: 1040 },
  { size: 1, kind: 0, column: 6, begins: 1032 },
  { size: 0, kind: 1, column: 0, begins: 1044 },
  { size: 1, kind: 1, column: 13, begins: 1068 },
];
/** The first line of one, or undefined before it has begun and when it is gone. */
export const bodyLine = ({ size, begins }: Body, picture: number): number | undefined => {
  const age = picture - begins;
  const line = lakeLines - ((age * (bodySpeeds[size] ?? 0)) >> 8);
  return age <= 0 || line <= -(bodySizes[size]?.[1] ?? 0) ? undefined : line;
};

/* Your air. */

export type Bubble = { readonly x: number; readonly begins: number; readonly radius: number; readonly speed: number };
export const bubbles: readonly Bubble[] = [
  ...[1566, 1570, 1577, 1583, 1590, 1602, 1610, 1625, 1650, 1658, 1664, 1700, 1706, 1716, 1760, 1768, 1830, 1838, 1846, 1905, 1916,
    1990, 1996, 2060].map((at, index) => ({
    x: 160 + Math.round((chance(index * 3.3) - 0.5) * 70),
    begins: (at >> 1) + 14,
    radius: 2 + Math.floor(4 * chance(index * 7.7)),
    speed: Math.round(512 * (1.9 + 1.3 * chance(index * 5.1))),
  })),
  { x: 166, begins: 1075, radius: 5, speed: 870 },
];
export const bubbleRadii = [2, 3, 4, 5] as const;
/** The pixels of one, 16 in a line. */
export const bubbleShape = (radius: number): readonly number[] => upTo(2 * radius + 1, (row) => upTo(2 * radius + 1, (column) => {
  const [dx, dy] = [column - radius, row - radius];
  const r = Math.hypot(dx, dy);
  return (r <= radius + 0.3 && r > radius - 0.9) || (radius > 3 && dx === dy && dx === -(radius >> 1)) ? 0x8000 >> column : 0;
}).reduce((sum, bit) => sum | bit, 0));
/** They do not rise straight. */
export const drift = (): readonly number[] => upTo(64, (phase) => Math.round(5 * Math.sin((2 * Math.PI * phase) / 64)));

/* Light. */

const byte = (value: number): number => value & 0xff;
/** How much of the light from above there is in a line, 0 to 127. */
export const glowTable = (): readonly number[] => upTo(lakeLines, (line) => Math.round(127 * Math.exp(-(((line - 88) / 165) ** 2))));
const deepAt = (index: number): number => (1 - sunk(index)) ** 0.8;
const comeAt = (index: number): number => smooth((2 * index) / 70);
/** For each picture how much that counts, and what there is besides, in 64ths of a step of red. */
export const murkTable = (): readonly (readonly [number, number])[] => upTo(deepPictures, (index) => {
  const frame = endingTimes.under + 2 * index;
  const beat = beats.findLast(({ at }) => at <= frame);
  const pulse = beat === undefined ? 0 : beat.loud * Math.exp(-(frame - beat.at) / 9);
  const [deep, come] = [deepAt(index), comeAt(index)];
  return [Math.round(64 * 2.6 * come * deep), Math.round(64 * (0.35 * come + 1.9 * (1 - come) + 0.5 * pulse) * deep)];
});
/** So much more or less in every line, in 8192ths, and half a step more: the steps between the shades are not seen as such. */
export const lineBias = [0, 4, 2, 6, 1, 5, 3, 7].map((rank) => Math.round(((rank - 3.5) / 15 + 0.5) * 8192));
export const deepMurk = (picture: number): readonly number[] => {
  const [glow, more] = murkTable()[picture - firstDeep] ?? [0, 0];
  return glowTable().map((light, line) => Math.min(3, (light * glow + more * 128 + (lineBias[line & 7] ?? 0)) >> 13) << 8);
};

const blood = (light: number, bright: number): number => {
  const component = (value: number): number => clamp(Math.round(value), 0, 7);
  return (component((0.9 + 6 * light ** 0.72) * bright) << 8) | (component(Math.max(0, light - 0.62) * 7 * bright) << 4)
    | component(Math.max(0, light - 0.75) * 7 * bright);
};
/** The colours, of which the first is not used, change every so many pictures. */
export const picturesPerPalette = 8;
export const deepPalettes = (): readonly (readonly number[])[] => upTo(Math.ceil(deepPictures / picturesPerPalette) + 1, (level) => {
  const index = level * picturesPerPalette;
  if (index >= deepPictures) return upTo(16, () => 0);
  const [deep, come] = [deepAt(index), comeAt(index)];
  const moon = [0.3, 0.38, 0.5, 0.64, 0.8, 1].map((light) =>
    blood(0.02 + (light - 0.02) * come, (0.35 + 0.65 * deep) * (0.75 + 0.25 * come) + 0.6 * (1 - come)));
  const others = level === 0 ? [0x000, 0x311, 0x632] : [0x000, 0x200, 0x521].map((colour) => dimmed(colour, Math.min(1, 0.1 + deep)));
  const bubble = moon[2] ?? 0;
  return [0, 0, ...moon, 0, ...others, bubble, bubble, bubble, bubble];
});

/* All of it. */

/** The hands let go: columns that are left of each in the first pictures. */
export const lettingGo = [9, 9, 8, 7, 5, 3, 1] as const;
const handTops = [30, 58] as const;

export type DeepPicture = { readonly pixels: Uint8Array; readonly colours: readonly (readonly number[])[] };
/** What `deep.s` shows in a picture, with a moon of this radius: 0 is none. */
export const deepPicture = (picture: number, radius: number): DeepPicture => {
  const pixels = new Uint8Array(width * lakeLines);
  const put = (x: number, y: number, ink: number): void => {
    if (ink > 0 && x >= 0 && x < width && y >= 0 && y < lakeLines) pixels[y * width + x] = ink;
  };
  const { grip, bodies: shapes } = readEnding();
  const columns = lettingGo[picture - firstDeep] ?? 0;
  handTops.forEach((top, side) => grip.pixels.forEach((ink, at) => {
    const [x, y] = [at % grip.width, Math.floor(at / grip.width)];
    const seen = x - (grip.width - columns * 16);
    if (ink > 0 && seen >= 0) put(side === 0 ? seen : width - 1 - seen, top + y, 8 + ink);
  }));
  if (radius > 0) {
    const [lines, middle] = [moonLines(radius), moonLine(picture)];
    const wave = swell();
    for (let y = middle - lines; y < middle + lines; y += 1) {
      const full = wave[byte(y * swellLine + picture * swellPicture)] ?? 0;
      const line = y - middle + (radius < smallMoon ? full >> 1 : full);
      for (let x = -16 * moonColumns(radius); x < 16 * moonColumns(radius); x += 1) {
        put(160 + x, y, line < -lines || line >= lines ? 0 : moonAt(x, line, radius));
      }
    }
  }
  bodies.forEach((body) => {
    const line = bodyLine(body, picture);
    const shape: Ink | undefined = shapes[body.size]?.[body.kind];
    if (line === undefined || shape === undefined) return;
    shape.pixels.forEach((ink, at) => put(body.column * 16 + (at % shape.width), line + Math.floor(at / shape.width), ink > 0 ? 8 + ink : 0));
  });
  const sideways = drift();
  bubbles.forEach(({ x, begins, radius: size, speed }) => {
    const age = picture - begins;
    if (age < 0) return;
    const [left, top] = [x - size + (sideways[(age * 2 + x) & 63] ?? 0), lakeLines + 10 - ((age * speed) >> 8) - size];
    bubbleShape(size).forEach((row, line) => upTo(16, (column) => {
      const [px, py] = [left + column, top + line];
      if ((row & (0x8000 >> column)) !== 0 && py >= 0 && py < lakeLines) pixels[py * width + px] = (pixels[py * width + px] ?? 0) | 4;
    }));
  });
  const palette = deepPalettes()[(picture - firstDeep) >> 3] ?? [];
  return { pixels, colours: deepMurk(picture).map((murk) => [murk, ...palette.slice(1)]) };
};

/* What the ST gets. */

const words = (values: readonly number[]): Buffer => {
  const all = Buffer.alloc(values.length * 2);
  values.forEach((value, index) => all.writeUInt16BE(value & 0xffff, index * 2));
  return all;
};
const bytes = (values: readonly number[]): Buffer => Buffer.from([...values, ...(values.length % 2 === 0 ? [] : [0])].map(byte));

/** The moon; and those who went before, by size and kind. */
export const deepMoon = (): Buffer => inColumns(readEnding().moon, 3);
export const deepBodies = (): Buffer => Buffer.concat(readEnding().bodies.flat().map((shape) => inColumns(shape, 2)));

/** The tables, with the names of where they begin. */
export const deepTables = (): Readonly<Record<string, Buffer>> => ({
  DEEP_STEPS: words([0, ...upTo(sunken.radius, (index) => moonStep(index + 1))]),
  DEEP_PALETTES: words(deepPalettes().flat()),
  DEEP_HANGING: words(bodies.flatMap(({ size, kind, column, begins }) => [size, kind, column * 8, begins])),
  DEEP_BUBBLES: words(bubbles.flatMap(({ x, begins, radius, speed }) => [x, begins, radius, speed])),
  DEEP_SHAPES: words(bubbleRadii.flatMap((radius) => [...bubbleShape(radius), ...upTo(16 - (2 * radius + 1), () => 0)])),
  DEEP_RADII: bytes(radiusTable()),
  DEEP_MURK: bytes([...murkTable().flat(), 0, 0]), // and then it is black
  DEEP_GLOW: bytes(glowTable()),
  DEEP_SWELL: bytes(swell()),
  DEEP_DRIFT: bytes(drift()),
  DEEP_HANDS_LEFT: bytes(lettingGo),
});

/** Where the tables begin, as names for the sources, and how many there are of what. */
export const deepNumbers = (): Readonly<Record<string, number>> => {
  const tables = Object.entries(deepTables());
  const starts = tables.reduce<readonly number[]>((sums, [, { length }]) => [...sums, (sums.at(-1) ?? 0) + length], [0]);
  return {
    ...Object.fromEntries(tables.map(([name], index) => [name, starts[index] ?? 0])),
    DEEP_TABLE_BYTES: starts.at(-1) ?? 0,
    DEEP_BODY_COUNT: bodies.length,
    DEEP_BUBBLE_COUNT: bubbles.length,
    DEEP_HANDS_COUNT: lettingGo.length,
  };
};
