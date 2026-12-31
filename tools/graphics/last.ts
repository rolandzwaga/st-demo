/**
 * The end: the number you are, and the logo, whose blood runs out. The same whole numbers as in `src/effects/last.s`, and the
 * pictures and tables for that. Pure.
 */

import { chance, smooth } from '../ending/shapes.ts';
import type { Ink } from '../ending/shapes.ts';
import { endingTimes } from '../ending/times.ts';
import { dimmed, inColumns, lakeLines } from './lake.ts';
import { polish } from './ribbon.ts';
import { loadingPicture } from './title.ts';
import { letter, logoPalette } from './uncial.ts';

const width = 320;
const upTo = <T>(count: number, make: (index: number) => T): readonly T[] => Array.from({ length: count }, (_, index) => make(index));
const once = <T>(make: () => T): (() => T) => {
  let made: { readonly value: T } | undefined;
  return () => (made ??= { value: make() }).value;
};

/* The number. 25 pictures a second, 320 x 272, as below the surface. */

export const [firstCount, tickPicture, runsPicture] = [endingTimes.counts / 2, endingTimes.ticks / 2, endingTimes.runs / 2] as const;
/** So many pictures after it begins to bleed there is nothing left of it. */
export const runningPictures = 46;
export const lastCount = runsPicture + runningPictures;

/** A digit, in a cell that begins with a column. Of its lines and columns these have ink. */
export const [digitWidth, digitLines, digitSpace, digitsLeft, digitsTop] = [64, 72, 48, 80, 102] as const;
export const [firstStrip, digitStrips] = [5, 22] as const;
const drawDigit = (character: string): Ink => {
  const glyph = polish(letter(character, { left: 11, top: 3, scaleX: 1, scaleY: 1 }),
    { width: digitWidth, height: digitLines, ramp: [1, 2, 3, 4, 5, 6, 7, 7], outline: 0, edge: 2.2, bands: 47 });
  return { width: digitWidth, height: digitLines, pixels: Uint8Array.from(glyph, (ink) => Math.max(0, ink)) };
};
export const digits = once((): readonly Ink[] => ['6', '7'].map(drawDigit));

export const countLevels = 16;
export const countPalettes = (): readonly (readonly number[])[] => upTo(countLevels + 1, (level) =>
  [0, 0x100, 0x200, 0x300, 0x400, 0x500, 0x610, 0x721].map((colour) => dimmed(colour, level / countLevels)));
/** How bright it is in each picture. */
export const countBright = (): readonly number[] => upTo(lastCount - firstCount + 1, (index) => {
  const frame = endingTimes.counts + 2 * index;
  const tick = frame >= endingTimes.ticks && frame < endingTimes.runs ? Math.exp(-(frame - endingTimes.ticks) / 20) : 0;
  return Math.round(countLevels * smooth(index / 25) * (0.8 + 0.2 * tick) * (1 - smooth((frame - endingTimes.runs - 50) / (2 * runningPictures - 50))));
});

/** The strips of two pixels do not all begin to run at once. */
export const stripDelays = (): readonly number[] => upTo(3 * digitStrips, (strip) => Math.floor(13 * chance(strip * 3.1 + 7)));
/** The lower a line, the further it falls. */
export const lineWeights = (): readonly number[] => upTo(digitLines, (line) => Math.round(256 * (0.35 + (0.65 * line) / digitLines)));
/** Where a line is after so many pictures. */
export const fallen = (pictures: number, line: number): number =>
  digitsTop + line + ((((pictures * pictures * 23) >> 1) * (lineWeights()[line] ?? 0)) >> 14);

export type LastPicture = { readonly pixels: Uint8Array; readonly colours: readonly (readonly number[])[] };
/** The number in a picture. */
export const countPicture = (picture: number): LastPicture => {
  const pixels = new Uint8Array(width * lakeLines);
  const [six, seven] = digits();
  const delays = stripDelays();
  [six, six, picture < tickPicture ? six : seven].forEach((digit, place) => upTo(digitStrips, (strip) => {
    const x = 2 * (firstStrip + strip);
    const late = Math.max(0, picture - runsPicture - (delays[place * digitStrips + strip] ?? 0));
    upTo(digitLines, (line) => {
      const [y, at] = [fallen(late, line), line * digitWidth + x];
      if (y >= lakeLines) return;
      const to = y * width + digitsLeft + place * digitSpace + x;
      [0, 1].forEach((side) => { pixels[to + side] = (pixels[to + side] ?? 0) | (digit?.pixels[at + side] ?? 0); });
    });
  }));
  const colours = countPalettes()[countBright()[picture - firstCount] ?? 0] ?? [];
  return { pixels, colours: upTo(lakeLines, () => [...colours, ...upTo(8, () => 0)]) };
};

/* The logo. 50 pictures a second, an ordinary screen of 200 lines. */

const lines = 200;
const logo = once(() => loadingPicture().pixels);
const [seal, metal] = [[0, 1, 2, 3, 4, 5, 6], [8, 9, 10, 11, 12, 13, 14]] as const;
const iron = [0x000, 0x111, 0x222, 0x333, 0x444, 0x555, 0x666] as const;
const drop = 0x500;
const colour = (index: number): number => logoPalette[index] ?? 0;
/** So much of a colour, and still the same one: iron has to stay grey. */
const part = (shade: number, left: number): number =>
  [8, 4, 0].reduce((sum, shift) => sum | (Math.round(((shade >> shift) & 7) * left) << shift), 0);
/** The lines of the eyes: a drop is not seen there, and they are not either, until the end. */
export const [firstEye, eyeLines] = [93, 9] as const;

/** All colours: 17 looks while it appears, and then 17 while it gets darker, when there is only iron left. */
export const lookSteps = 16;
export const looks = (): readonly (readonly number[])[] => [
  ...upTo(lookSteps + 1, (step) => {
    const there = step / lookSteps;
    return [...seal.map((index) => part(dimmed(colour(index), there), 0.75)), dimmed(colour(7), there),
      ...metal.map((index) => dimmed(colour(index), there)), dimmed(drop, there)];
  }),
  ...upTo(lookSteps + 1, (step) => {
    const dark = step / lookSteps;
    return [...seal.map((index) => part(colour(index), 0.75 - 0.42 * dark)), part(0x777, 1 - 0.25 * dark),
      ...iron.map((shade) => part(shade, 1 - 0.25 * dark)), drop];
  }),
];
const [appears, darkens] = [90, 200] as const;
const darkensAt = endingTimes.empty + 40;
/** The frame, counted from the first one of the logo, from which on each of them is seen. */
export const looksAt = (): readonly number[] => [[0, appears], [darkensAt - endingTimes.logo, darkens]].flatMap(([from = 0, long = 1]) =>
  upTo(lookSteps + 1, (step) => from + Math.max(0, upTo(long + 1, (frame) => Math.round(lookSteps * smooth(frame / long))).findIndex((there) => there >= step))));

/** The blood sinks in the letters: how far it is down in each frame, in quarters of a line. */
export const emptyingFrames = 400;
const surfaceOf = (index: number): number =>
  Math.round(4 * ((index / (endingTimes.empty - endingTimes.bleeds)) * 206 - 4 + 1.5 * Math.sin((endingTimes.bleeds + index) / 14)));
export const firstSurface = surfaceOf(-1);
export const surfaceSteps = (): readonly number[] => upTo(emptyingFrames, (index) => surfaceOf(index) - surfaceOf(index - 1));
/** From blood to iron: over eight lines. */
export const drainSteps = 32;
export const drained = (): readonly (readonly number[])[] => upTo(drainSteps + 1, (step) => [...metal.map((index, at) => {
  const [from, to] = [colour(index), iron[at] ?? 0];
  const mixed = (shift: number): number => Math.round((((from >> shift) & 7) * (drainSteps - step) + ((to >> shift) & 7) * step) / drainSteps);
  return (mixed(8) << 8) | (mixed(4) << 4) | mixed(0);
}), drop]);

/** It drips from the lower edges of the letters. */
export type Drop = { readonly x: number; readonly y: number; readonly at: number; readonly long: number; readonly gains: number };
export const drops = once((): readonly Drop[] => {
  const metalAt = (x: number, y: number): boolean => y < lines && (logo()[y * width + x] ?? 0) >= 8 && logo()[y * width + x] !== 15;
  return upTo(158, (index) => 2 * index + 2).flatMap((x) => upTo(190, (index) => index + 8)
    .filter((y) => metalAt(x, y) && metalAt(x + 1, y) && ![1, 2, 3, 4, 5].some((below) => metalAt(x, y + below)) && chance(x * 1.7 + y * 3.1) > 0.5)
    .flatMap((y) => [6, 30].map((before, second) => ({
      x, y, at: Math.max(0, Math.floor(((y - before) / 200) * (endingTimes.empty - endingTimes.bleeds) + 40 * chance(x + y * 7 + second))),
    })))).sort((a, b) => a.at - b.at || a.x - b.x || a.y - b.y)
    .map((begins, index) => ({ ...begins, long: 5 + ((index * 7) & 15), gains: 6 + ((index * 5) & 7) }));
});
/** The screen after so many frames of dripping. Each one adds what is new below, and takes away what is over above. */
export const dripped = (frames: number): Uint8Array => {
  const pixels = Uint8Array.from(logo());
  const falling = drops().map((fall) => ({ ...fall, place: 0, speed: 0, head: fall.y, tail: fall.y + 1 }));
  for (let frame = 0; frame < frames; frame += 1) {
    falling.filter(({ at, tail }) => at <= frame && tail < lines).forEach((fall) => {
      fall.speed += fall.gains;
      fall.place += fall.speed;
      const now = fall.y + (fall.place >> 7);
      const tail = Math.min(lines, Math.max(fall.y + 1, now - fall.long));
      const head = Math.min(now, lines - 1);
      for (let y = fall.head + 1; y <= head; y += 1) {
        [0, 1].forEach((side) => { if ((logo()[y * width + fall.x + side] ?? 0) < 8) pixels[y * width + fall.x + side] = 15; });
      }
      for (let y = fall.tail; y < tail; y += 1) {
        [0, 1].forEach((side) => { pixels[y * width + fall.x + side] = logo()[y * width + fall.x + side] ?? 0; });
      }
      [fall.head, fall.tail] = [Math.max(head, fall.head), tail];
    });
  }
  return pixels;
};

/** The eyes open. */
export const eyeColours = (): readonly number[] => upTo(11, (frame) => dimmed(0x700, smooth(frame / 10)));

/** The logo in a frame of the ending. */
export const logoPicture = (frame: number): LastPicture => {
  const look = looks()[looksAt().findLastIndex((at) => at <= frame - endingTimes.logo)] ?? [];
  const index = frame - endingTimes.bleeds;
  const surface = surfaceSteps().slice(0, Math.max(0, index + 1)).reduce((sum, step) => sum + step, firstSurface);
  const eye = eyeColours()[Math.min(10, frame - endingTimes.wakes)] ?? 0;
  return {
    pixels: dripped(Math.max(0, index + 1)),
    colours: upTo(lines, (line) => {
      const step = Math.min(drainSteps, Math.max(0, surface - 4 * line));
      const letters = index >= 0 && frame < darkensAt ? drained()[step] ?? [] : look.slice(8);
      const sees = line >= firstEye && line < firstEye + eyeLines;
      return [...look.slice(0, 8), ...letters.slice(0, 7), sees ? eye : letters[7] ?? 0];
    }),
  };
};

/* What the ST gets. */

const words = (values: readonly number[]): Buffer => {
  const all = Buffer.alloc(values.length * 2);
  values.forEach((value, index) => all.writeUInt16BE(value & 0xffff, index * 2));
  return all;
};
const bytes = (values: readonly number[]): Buffer => Buffer.from([...values, ...(values.length % 2 === 0 ? [] : [0])].map((value) => value & 0xff));

/** The digits and the tables, with the names of where they begin. */
export const lastTables = (): Readonly<Record<string, Buffer>> => ({
  LAST_DIGITS: Buffer.concat(digits().map((digit) => inColumns(digit, 3))),
  LAST_WEIGHTS: words(lineWeights()),
  LAST_COUNT_COLOURS: words(countPalettes().flatMap((colours) => [...colours, ...upTo(8, () => 0)])),
  LAST_LOOKS: words(looks().flat()),
  LAST_LOOKS_AT: words([...looksAt(), 0x7fff]),
  LAST_DRAINED: words(drained().flat()),
  LAST_EYES: words(eyeColours()),
  LAST_BRIGHT: bytes(countBright()),
  LAST_DELAYS: bytes(stripDelays()),
  LAST_SURFACE: bytes(surfaceSteps()),
  /** Frames since the one before; and in which place, by twos, and line. */
  LAST_DROPS_AT: bytes([...drops().map(({ at }, index) => at - (drops()[index - 1]?.at ?? 0)), 0xff]),
  LAST_DROPS_X: bytes(drops().map(({ x }) => x / 2)),
  LAST_DROPS_Y: bytes(drops().map(({ y }) => y)),
});

/** Where the tables begin, and the numbers above, as names for the sources. */
export const lastNumbers = (): Readonly<Record<string, number>> => {
  const tables = Object.entries(lastTables());
  const starts = tables.reduce<readonly number[]>((sums, [, { length }]) => [...sums, (sums.at(-1) ?? 0) + length], [0]);
  return {
    ...Object.fromEntries(tables.map(([name], index) => [name, starts[index] ?? 0])),
    LAST_TABLE_BYTES: starts.at(-1) ?? 0,
    LAST_DROP_COUNT: drops().length,
    LAST_SURFACE_FIRST: firstSurface,
  };
};
