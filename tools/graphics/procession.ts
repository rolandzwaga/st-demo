/**
 * The procession: hooded monks with torches come out of a cathedral, stop, and look up. The tables for src/effects/monks.s, and a
 * model of it for the tests. tools/procession draws the pictures. Pure, but for reading assets/procession.bin.
 *
 * A picture has three inks and black, so it needs two of the four planes. The ST shows two planes while it draws the next picture
 * into the other two, and changes over with the colours. When the hoods are up, the other two planes are for the eyes.
 */

import type { Frame } from '../frames/frame.ts';
import { readProcession } from '../procession/asset.ts';
import { firstMoving, raises, steps, view } from '../procession/scene.ts';
import type { Eyes } from '../procession/scene.ts';
import { processionBegins, processionTimes, stepFrames, walkedSteps } from '../procession/times.ts';
import { allOpen, displayedColumns, displayedLines, toOverscanMemory } from './overscan.ts';
import { firstLine, groupBytes, hidden, lineBytes, placeInMemory } from './still.ts';

const { width, height } = view;
const { eyes, pictures: drawn } = readProcession();

// The pictures: those of a step, of which the second half are the first ones mirrored, then those in which the hoods come up, and
// one that is empty.
const kept = steps / 2;
const mirror = (picture: Uint8Array): Uint8Array =>
  picture.map((_, pixel) => picture[pixel - (pixel % width) + width - 1 - (pixel % width)] ?? 0);
const first = drawn[0] ?? new Uint8Array();
/** What does not move is the same in all of them, also where the mirror would change it. */
const pictures = [
  ...drawn.slice(0, kept), ...drawn.slice(0, kept).map(mirror), ...drawn.slice(kept),
].map((picture) => picture.map((ink, pixel) => (pixel < firstMoving * width ? first[pixel] ?? 0 : ink)));
export const pictureCount = steps + raises;
const [lastPicture, emptyPicture] = [pictureCount - 1, pictureCount] as const;

// What happens.
const smooth = (value: number): number => {
  const part = Math.min(1, Math.max(0, value));
  return part * part * (3 - 2 * part);
};
const between = (frame: number, from: number, to: number): number => Math.min(1, Math.max(0, (frame - from) / (to - from)));
const chance = (index: number): number => {
  const value = Math.sin(index * 127.1) * 43758.5453;
  return value - Math.floor(value);
};
const wave = (at: number): number => {
  const index = Math.floor(at);
  return chance(index) + (chance(index + 1) - chance(index)) * smooth(at - index);
};

/** How often the picture has changed. */
const changesAt = (frame: number): number => {
  const { stops, lifts, each } = processionTimes;
  const walked = walkedSteps * steps;
  return frame < stops ? Math.floor((frame / stepFrames) * steps)
    : frame < lifts ? walked : walked + Math.min(raises, 1 + Math.floor((frame - lifts) / each));
};
const pictureAfter = (changes: number): number => {
  const walked = walkedSteps * steps;
  return changes <= walked ? changes % steps : changes <= walked + raises ? steps - 1 + changes - walked : emptyPicture;
};

/** How bright the light can be. */
const strengths = [0, 0.07, 0.14, 0.22, 0.3, 0.39, 0.48, 0.57, 0.66, 0.74, 0.8, 0.85, 0.9, 0.95, 1, 1.04] as const;
const strengthNear = (wanted: number): number =>
  strengths.reduce<number>((best, each, index) => (Math.abs(each - wanted) < Math.abs((strengths[best] ?? 0) - wanted) ? index : best), 0);

/** Of the eyes: around them, and inside of the larger ones. */
const eyeColours = [[0x000, 0x000], [0x710, 0x751]] as const;

export type Moment = {
  /** The strengths of the light in the gate and of that of the torches. */
  readonly gate: number;
  readonly torches: number;
  readonly picture: number;
  /** Whether planes 0 and 1 are shown, or 2 and 3, or 0 and 1 with the eyes in the others. */
  readonly shown: 'low' | 'high' | 'eyes';
  /** What is drawn into the planes that are not shown, and which half of it. */
  readonly next: number;
  readonly half: 0 | 1;
  readonly eyes: number;
};

export const momentAt = (frame: number): Moment => {
  const { appears, bright, stops, watches, dims, dark, blinks, ends } = processionTimes;
  const changes = changesAt(frame);
  const since = Array.from({ length: 8 }, (_, ago) => ago).find((ago) => changesAt(frame - ago - 1) !== changes) ?? 0;
  const isOver = frame < appears || frame >= dark;
  const life = isOver ? 0 : smooth(between(frame, appears, bright)) * (1 - smooth(between(frame, dims, dark)));
  // The gate glows with every step.
  const drum = frame < stops ? Math.exp(-(frame % stepFrames) / 14) : 0;
  return {
    gate: strengthNear(life * (0.86 + 0.14 * drum)),
    torches: strengthNear(life * (0.88 + 0.14 * wave(frame / 4))),
    picture: pictureAfter(changes),
    // The last one has to be in the low planes.
    shown: frame >= watches ? 'eyes' : (changes + walkedSteps * steps + raises) % 2 === 0 ? 'low' : 'high',
    next: pictureAfter(changes + 1),
    half: since % 2 === 0 ? 0 : 1,
    eyes: Math.abs(frame - blinks) < 4 || frame >= ends ? 0 : 1,
  };
};
const moments = Array.from({ length: processionTimes.ends }, (_, frame) => momentAt(frame));

// The inks: three for each line, from the top of the monitor to the bottom, in red, green and blue.
type Colour = readonly [number, number, number];
const inks: readonly (readonly Colour[])[] = [
  [[2, 0, 1], [2, 0, 0], [2, 0, 0], [1, 0, 1], [1, 0, 1]],
  [[4, 0, 0], [5, 1, 0], [5, 2, 0], [4, 2, 1], [4, 2, 1]],
  [[6, 2, 0], [7, 4, 1], [7, 6, 3], [7, 6, 4], [7, 6, 4]],
];
const roundings = [0.125, 0.625, 0.375, 0.875] as const;
/** When it gets dark, green and blue go first, as in a dying fire. */
const fading = [1, 1.7, 2.2] as const;
const inkOf = (ink: number, line: number, strength: number): number => {
  const stops = inks[ink] ?? [];
  const at = (line / (height - 1)) * (stops.length - 1);
  const [index, part, bright] = [Math.min(stops.length - 2, Math.floor(at)), at % 1, strengths[strength] ?? 0];
  return fading.reduce((colour, power, axis) => {
    const [from, to] = [stops[index]?.[axis] ?? 0, stops[index + 1]?.[axis] ?? 0];
    const value = from + (to - from) * part;
    const level = Math.floor(value * Math.min(bright, bright ** power) + (roundings[line & 3] ?? 0) * Math.min(1, value * bright));
    return colour * 16 + Math.min(7, level);
  }, 0);
};
/** The colours of line y are those of row y - 1; the first line has those of the second. The last row comes too late for its line. */
const rows = 274;
const rowOf = (line: number): number => Math.max(0, line - 1);
const inkTable = strengths.map((_, strength) =>
  Array.from({ length: rows }, (_unused, row) => [0, 1, 2].map((ink) => inkOf(ink, row + 1, strength))));

// The eyes.
const [leftOut, wide] = [1, 2] as const; // how far one is open
const lastPair = eyes.reduce((best, each) =>
  (each.row === 1 && each.seen.length === 2 && (best.row !== 1 || Math.abs(each.column + 0.5) < Math.abs(best.column + 0.5)) ? each : best));
const opennessOf = (pair: Eyes, frame: number): number => {
  const luck = chance(pair.row * 31 + pair.column);
  const opens = processionTimes.opens + pair.row * 2 + Math.floor(luck * 16);
  const closes = pair === lastPair ? processionTimes.last : processionTimes.out - Math.floor((pair.row + luck * 4) * 2.9);
  if (frame < opens || frame >= closes + 3) return 0;
  return frame < opens + 4 || frame >= closes ? leftOut : wide;
};
/** The eye on the left, by its size, as it opens and wide open. The outer end is the higher one. The glow in it is `o`. */
const eyeShapes: readonly { readonly from: number; readonly opening: readonly string[]; readonly open: readonly string[] }[] = [
  { from: 2, opening: ['##.......', '..###....', '.....###.'], open: ['##.......', '#oo##....', '.#oooo##.', '..##oooo#', '....####.'] },
  { from: 1.4, opening: ['##....', '..###.'], open: ['##....', '#oo##.', '.#ooo#', '..###.'] },
  { from: 1.05, opening: ['#...', '.##.'], open: ['##..', '#oo#', '.###'] },
  { from: 0.8, opening: ['.##'], open: ['##.', '.##'] },
  { from: 0.5, opening: ['#.'], open: ['##'] },
  { from: 0, opening: ['#'], open: ['#'] },
];
/** The pixels of an eye: 1 around it, 2 inside. */
const eyePixels = (pair: Eyes, openness: number): readonly (readonly [x: number, y: number, part: 1 | 2])[] => {
  const middle = pair.seen.reduce((sum, { x }) => sum + x, 0) / pair.seen.length;
  return openness === 0 ? [] : pair.seen.flatMap(({ x, y, radius }) => {
    const isLeft = pair.seen.length === 1 || x < middle;
    const shape = eyeShapes.find(({ from }) => radius >= from);
    const lines = (openness === wide ? shape?.open : shape?.opening) ?? [];
    return lines.flatMap((line, down) => [...line].flatMap((dot, across) => dot === '.' ? [] : [[
      Math.floor(x + (isLeft ? 1 : -1) * (across - (line.length - 1) / 2)), Math.floor(y + down - (lines.length - 1) / 2), dot === 'o' ? 2 : 1,
    ] as const]));
  }).filter(([x, y]) => x >= 0 && x < width && y >= firstMoving && y < height);
};
const eyesAt = (frame: number): ReadonlyMap<number, 1 | 2> =>
  new Map(eyes.flatMap((pair) => eyePixels(pair, opennessOf(pair, frame))).map(([x, y, part]) => [y * width + x, part]));

/** Where a long with planes 2 and 3 is, and what it is, for all that are not empty. */
const eyeLongs = (frame: number): ReadonlyMap<number, number> => {
  const longs = new Map<number, number>();
  eyesAt(frame).forEach((part, pixel) => {
    const [x, y] = [pixel % width, Math.floor(pixel / width)];
    const at = placeInMemory(x, y) + groupBytes / 2;
    const bit = 2 ** (15 - ((x + hidden) & 15));
    // Plane 2 is the high word.
    longs.set(at, ((longs.get(at) ?? 0) | (part === 1 ? bit * 0x10000 : bit)) >>> 0);
  });
  return longs;
};
type Change = { readonly at: number; readonly value: number };
/** What the ST writes when it has drawn a frame: what is different in the next one. */
const changes: readonly (readonly Change[])[] = moments.map((_, frame) => {
  if (frame < processionTimes.watches) return [];
  const [before, now] = [eyeLongs(frame), eyeLongs(frame + 1)];
  return [...new Set([...before.keys(), ...now.keys()])]
    .filter((at) => before.get(at) !== now.get(at))
    .map((at) => ({ at, value: now.get(at) ?? 0 }));
});
/** The most longs of the eyes that are written in one frame. */
export const eyeWrites = Math.max(...changes.map(({ length }) => length));

// The tables.
const [groups, movingLines] = [27, height - firstMoving] as const;
/** A picture's lines that move: a long for 16 pixels, two planes. */
const pictureLongs = (picture: Uint8Array): Uint16Array => {
  const words = new Uint16Array(movingLines * groups * 2);
  for (let line = 0; line < movingLines; line += 1) for (let x = 0; x < width; x += 1) {
    const ink = picture[(line + firstMoving) * width + x] ?? 0;
    const at = (line * groups + ((x + hidden) >> 4)) * 2;
    [0, 1].filter((plane) => ((ink >> plane) & 1) === 1).forEach((plane) => {
      words[at + plane] = (words[at + plane] ?? 0) | (0x8000 >> ((x + hidden) & 15));
    });
  }
  return words;
};
const bigEndian = (words: Uint16Array): Buffer => Buffer.from(Uint16Array.from(words, (word) => ((word & 0xff) << 8) | (word >> 8)).buffer);

/** The order in which the ST makes the pictures. Each is packed as what is different from the one before it. */
export const pictureOrder: readonly number[] = [
  ...Array.from({ length: raises }, (_, index) => lastPicture - index), ...Array.from({ length: kept }, (_, index) => index),
];
/**
 * What is different, column by column, each of double words: 16 pixels in both planes. Columns of words would pack 6% better, but the
 * ST puts these together in three quarters of the time.
 */
export const pictureChanges = (): readonly Buffer[] => {
  const all = pictureOrder.map((index) => pictureLongs(pictures[index] ?? new Uint8Array()));
  const across = groups * 2;
  return all.map((words, index) =>
    bigEndian(words.map((_, at) => {
      const from = ((at >> 1) % movingLines) * across + Math.floor(at / (2 * movingLines)) * 2 + (at & 1);
      return (words[from] ?? 0) ^ (all[index - 1]?.[from] ?? 0);
    })));
};

const words = (values: readonly number[]): Buffer => bigEndian(Uint16Array.from(values));
const shownCodes = { low: 0, high: 4, eyes: 8 } as const;
/** What monks_init unpacks, in the order in which monks.s expects it. */
export const processionParts = () => {
  const offsets = changes.reduce<readonly number[]>((all, { length }) => [...all, (all.at(-1) ?? 0) + length * 8], [0]);
  const memory = toOverscanMemory({ width, height, pixels: [...first] }, allOpen);
  const top = Array.from({ length: firstMoving }, (_, line) => {
    const [from, many] = line === 0 ? [0, firstLine / groupBytes] : [firstLine + (line - 1) * lineBytes, groups];
    return Buffer.concat(Array.from({ length: many }, (_unused, group) => memory.subarray(from + group * groupBytes, from + group * groupBytes + 4)));
  });
  return {
    MONKS_INKS: words(inkTable.flatMap((lines) => lines.flatMap((three) => [0, ...three]))),
    MONKS_SCRIPT: Buffer.concat([...moments, momentAt(0)].map(({ gate, torches, shown, next, half, eyes: colour }, frame) => {
      const [from, to] = [offsets[frame] ?? 0, shown === 'high' ? 0 : 2];
      const at = frame < moments.length ? from : offsets.at(-1) ?? 0;
      return Buffer.from([gate, torches, shownCodes[shown], colour, 2 * next + (next === emptyPicture ? 0 : half), to + half, at >> 8, at & 255]);
    })),
    MONKS_CHANGES: Buffer.concat(changes.flat().map(({ at, value }) => {
      const entry = Buffer.alloc(8);
      entry.writeUInt32BE(at, 0);
      entry.writeUInt32BE(value, 4);
      return entry;
    })),
    MONKS_EYE_INKS: words(eyeColours.flatMap(([around, inside]) => [around, around, inside, inside])),
    MONKS_TOP: Buffer.concat(top),
  };
};

/** Numbers for monks.s. */
export const processionSizes: Readonly<Record<string, number>> = {
  MONKS_BEGINS: processionBegins,
  MONKS_FRAMES: processionTimes.ends,
  MONKS_STEPS: steps,
  MONKS_RAISES: raises,
  MONKS_FIRST: firstMoving,
  MONKS_LINES: movingLines,
  MONKS_GROUPS: groups,
  MONKS_ROWS: rows,
  MONKS_STRENGTHS: strengths.length,
};

/**
 * What the ST shows in a frame, as a capture of the whole monitor sees it. The colours change while the right edge is drawn, and
 * when a pixel there gets the new one also depends on the two planes that are not shown. So there are three frames, and a pixel is as
 * in one of them: `early` has the colours of the next line at the edge, and `late` those of the line before where the bottom border is
 * opened, as there is no time for half of them.
 */
export const processionFrame = (frame: number): { readonly shown: Frame; readonly early: Frame; readonly late: Frame } => {
  const { gate, torches, picture, shown, eyes: colour } = moments[frame] ?? momentAt(0);
  const [pixels, watching] = [pictures[picture] ?? first, shown === 'eyes' ? eyesAt(frame) : new Map<number, 1 | 2>()];
  const colourOf = (x: number, y: number, row: number): number => {
    const eye = watching.get(y * width + x);
    if (eye !== undefined) return eyeColours[colour]?.[eye - 1] ?? 0;
    const ink = pixels[y * width + x] ?? 0;
    return ink === 0 ? 0 : inkTable[row < firstMoving - 1 ? gate : torches]?.[row]?.[ink - 1] ?? 0;
  };
  const busyRow = 228;
  const frameWith = (otherRow: (x: number, y: number) => number): Frame => {
    const rgb = Buffer.alloc(width * height * 3);
    for (let y = 0; y < displayedLines(allOpen).end; y += 1) {
      const { start, end } = displayedColumns(allOpen, y);
      for (let x = start; x < end; x += 1) {
        const value = colourOf(x, y, rowOf(y) + (y === 0 ? 0 : otherRow(x, y)));
        rgb.set([(value >> 8) * 0x22, ((value >> 4) & 7) * 0x22, (value & 7) * 0x22], (y * width + x) * 3);
      }
    }
    return { width, height, rgb };
  };
  return {
    shown: frameWith(() => 0),
    early: frameWith((x) => (x >= 373 ? 1 : 0)),
    late: frameWith((_, y) => (rowOf(y) === busyRow ? -1 : 0)),
  };
};
