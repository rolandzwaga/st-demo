/**
 * The first half of the last part: a lake of blood below a moon that is a skull. Arms come out of it, notice you, and pull you in.
 * This is what src/effects/lake.s does, with the same whole numbers, and the tables it needs. Pure.
 *
 * Above line `mixed` the picture has 8 shades for the sky in three planes, and does not change until hands are in front of it. From
 * there on two planes are for the sky and the water, with new colours in every line, and the other two for arms and hands.
 */

import { readEnding } from '../ending/asset.ts';
import { armSizes, mixed, poses, turns, view } from '../ending/scene.ts';
import { chance, clamp, mirrored, smooth } from '../ending/shapes.ts';
import type { Ink } from '../ending/shapes.ts';
import { beats, endingTimes, tugs } from '../ending/times.ts';
import { fullLevel } from './fade.ts';

export const lakeLines = 272;
const { width, horizon } = view;
/** Lines of the water, and those in which water and arms are put together. */
export const waterLines = lakeLines - horizon;
export const mixedLines = lakeLines - mixed;

const word = (value: number): number => value & 0xffff;
const byte = (value: number): number => value & 0xff;
/** As in vectors_sine, but every fourth. */
const sine = Array.from({ length: 256 }, (_, index) => Math.round(16384 * Math.sin((2 * Math.PI * index) / 256)));
const sineAt = (phase: number): number => sine[phase & 0xff] ?? 0;
const upTo = <T>(count: number, make: (index: number) => T): readonly T[] => Array.from({ length: count }, (_, index) => make(index));

/* The water: for each line another line of the sky, and how bright it is. */

/** Both waves have so many phases. */
export const wavePhases = 64;
/** How far they go in a picture, in 256ths of a phase. */
export const waveSpeeds = [-815, 521] as const;
/** So many steps of brightness are half of it. */
const octave = 16;
/** Colours for this many steps, and black behind them. */
export const waterSteps = 96;

/** For each line of the water: the line of the sky, two waves, brightness and its wave, all in 256ths; and where the waves begin. */
export type WaterLine = {
  readonly from: number; readonly high: number; readonly phase: number; readonly high2: number; readonly phase2: number;
  readonly bright: number; readonly brightWave: number;
};
const turnOf = (radians: number): number => byte(Math.round((radians * 256) / (2 * Math.PI)));
export const waterTable = (): readonly WaterLine[] => upTo(waterLines, (d) => {
  const depth = d / 128;
  const light = 1 - 0.22 * depth;
  return {
    from: Math.round((horizon - 1.5 - 0.92 * d + 0.5) * 256),
    high: Math.round((0.6 + 7 * depth) * 256),
    phase: turnOf((0.9 * d) / (0.35 + 2.2 * depth)),
    high2: Math.round(6 * depth * 256),
    phase2: turnOf((0.31 * d) / (0.4 + depth)),
    bright: Math.round(0.95 * light * 100 * 256),
    brightWave: Math.round(0.3 * (0.4 + 0.6 * depth) * light * 100 * 256),
  };
});

/** For a brightness of 0 to 127: how many steps it is below the greatest. */
export const stepsBelow = (): readonly number[] => upTo(128, (value) =>
  Math.min(31, Math.max(0, Math.round(octave * Math.log2(125 / Math.max(1, value))))));

/** A shade of blood, 0 to 1, at a brightness. */
const blood = (shade: number, light: number): number => {
  const [red, green, blue] = [(0.9 + 6 * shade ** 0.72) * light, Math.max(0, shade - 0.62) * 7 * light, Math.max(0, shade - 0.85) * 7 * light];
  const component = (value: number): number => clamp(Math.round(value), 0, 7);
  return (component(red) << 8) | (component(green) << 4) | component(blue);
};
/** The four colours of the water, of which the first is black, for each step down. */
export const waterColours = (): readonly (readonly number[])[] => upTo(waterSteps, (step) => {
  const light = 1.25 * 2 ** (-step / octave);
  return [0, ...[2.5, 4.5, 6.5].map((shade) => (light < 0.08 ? 0 : blood(shade / 7, light)))];
});

/** Something and a wave of this height. Half a turn further on the wave is the same downwards: that is worked out only once. */
const waved = (middle: number, high: number, phase: number, at: number): number => {
  const half = wavePhases / 2;
  const wave = (high * sineAt(phase + 4 * (at % half)) * 4) >> 16;
  return (at < half ? middle + wave : middle - wave) >> 8;
};

/** For a phase of the first wave: the line of the sky without the second one, and the step of brightness, for every line. */
export const firstWave = once(() => upTo(wavePhases, (at) => waterTable().map(({ from, high, phase, bright, brightWave }) => ({
  line: waved(from, high, phase, at),
  step: stepsBelow()[waved(bright, brightWave, phase, at)] ?? 0,
}))));
export const secondWave = once(() => upTo(wavePhases, (at) => waterTable().map(({ high2, phase2 }) => waved(128, high2, phase2, at))));

function once<T>(make: () => T): () => T {
  let made: { readonly value: T } | undefined;
  return () => (made ??= { value: make() }).value;
}

const phaseOf = (picture: number, speed: number): number => (word(picture * speed) >> 8) & (wavePhases - 1);

/** The lines of the sky that lines `mixed` to the last one show, in a picture. */
export const linesShown = (picture: number): readonly number[] => {
  const [first, second] = [firstWave()[phaseOf(picture, waveSpeeds[0])] ?? [], secondWave()[phaseOf(picture, waveSpeeds[1])] ?? []];
  return [...upTo(horizon - mixed, (line) => mixed + line), ...first.map(({ line }, d) => line + (second[d] ?? 0))];
};

/* How bright all of it is. */

const skyColours = [0x000, 0x100, 0x200, 0x310, 0x521, 0x643, 0x754, 0x776] as const;
/** Between two of them, where there are only four shades. */
const skyBetween = [0x200, 0x521, 0x765] as const;
/** Black, and what is lit of arms and hands. */
export const armColours = [0x000, 0x311, 0x632] as const;
const [duskSteps, framesPerDusk] = [8, 40] as const;
/** Pictures at each level while the light comes. */
const picturesPerLevel = 6;

/** With so much of the light left. Red is the last to go. */
export const dimmed = (colour: number, left: number): number => {
  const component = (shift: number, power: number): number => Math.round(((colour >> shift) & 7) * left ** power);
  return (component(8, 0.7) << 8) | (component(4, 2) << 4) | component(0, 3.5);
};

/** 0 is black, then it gets brighter until `fullLevel`, and darker again. */
export const lightLevels = fullLevel + 1 + duskSteps;
export const lightAt = (picture: number): number =>
  Math.min(fullLevel, Math.floor(picture / picturesPerLevel))
  + Math.min(duskSteps, Math.max(0, Math.floor((2 * picture - endingTimes.grabs) / framesPerDusk)));

/** For every level the colours of the sky, then those where it has only four, then so many steps the water is darker. */
export const lightTable = once((): readonly { readonly sky: readonly number[]; readonly between: readonly number[]; readonly steps: number; readonly arms: readonly number[] }[] =>
  upTo(lightLevels, (level) => {
    const down = level > fullLevel ? level - fullLevel : 0;
    const left = down > 0 ? 1 - (0.4 * down) / duskSteps : level / fullLevel;
    return {
      sky: skyColours.map((colour) => dimmed(colour, left)),
      between: [0, ...skyBetween.map((colour) => dimmed(colour, left))],
      steps: level === 0 ? waterSteps - 32 : Math.round(octave * Math.log2(1 / left)),
      arms: armColours.map((colour) => dimmed(colour, Math.min(1, level / fullLevel))),
    };
  }));

/* The surface of the blood that you sink into. */

/** Pictures from the first pull until you are below. */
export const firstPull = tugs[0] / 2;
export const sinkingPictures = (endingTimes.under - tugs[0]) / 2;
/** So far below the picture is its surface before. */
const deepest = 284;
export const surfaceTable = once((): readonly number[] => upTo(sinkingPictures, (index) => {
  const frame = tugs[0] + 2 * index;
  return Math.round(tugs.reduce((height, at, tug) => height - (frame < at ? 0
    : 50 * smooth((frame - at) / 22) - 9 * smooth((frame - at - 22) / 24) + (tug === tugs.length - 1 ? 50 * smooth((frame - at) / 50) : 0)), deepest));
}));
export const surfaceAt = (picture: number): number => surfaceTable()[picture - firstPull] ?? (picture < firstPull ? deepest : -40);

/** The surface is higher or lower by this, for a phase. */
export const surfaceWave = (): readonly number[] => upTo(256, (phase) => Math.round(2.5 * Math.sin((2 * Math.PI * phase) / 256)));
/** Lines above and below the surface in which blood and picture are both seen. */
export const [above, bandLines] = [6, 16] as const;
/** For each column of 8 pixels, how many lines of the band are still the picture. */
export const surfaceTops = (picture: number): readonly number[] => {
  const wave = surfaceWave();
  return upTo(width / 8, (column) =>
    above + (wave[byte(column * 22 + picture * 10)] ?? 0) + (wave[byte(column * 37 - picture * 7)] ?? 0));
};

/** How strong the heart is, 0 to 10, in each picture until the light is gone. */
export const pulseTable = once((): readonly number[] => upTo(endingTimes.dark / 2, (picture) => {
  const last = beats.findLast(({ at }) => at <= 2 * picture);
  return last === undefined ? 0 : Math.round(10 * last.loud * Math.exp(-(2 * picture - last.at) / 9));
}));

const bias = [0, 4, 2, 6, 1, 5, 3, 7].map((rank) => 2 * rank - 7);
/** The colour below the surface: darker the deeper it is, brighter when the heart beats. */
export const murkAt = (picture: number, line: number): number => {
  const first = ((38 + (pulseTable()[picture] ?? 0)) << 8);
  const deep = line - (surfaceAt(picture) + bandLines - above);
  return ((first - 13 * deep + ((bias[line & 7] ?? 0) << 8)) >> 12) << 8;
};

/* The arms. */

export type Arm = {
  /** Its left edge in columns of 16 pixels, and the line it stands in. */
  readonly column: number; readonly line: number;
  readonly size: number; readonly kind: number;
  /** Layers: when it begins to rise, and when it turns. */
  readonly rises: number; readonly turns: number;
  /** Where in its poses it begins, in 256ths, and where it sways. */
  readonly pose: number; readonly sway: number;
};
/** Frames for which arms and hands stay as they are. */
export const layerFrames = 4;

/** The farthest ones first. */
export const arms = once((): readonly Arm[] => [[3, 2], [2, 4], [1, 5], [0, 11]].flatMap(([size = 0, count = 0]) => upTo(count, (index): Arm => {
  const [[first = 0, spread = 0] = [], [across = 16] = []] = [[[158, 10], [182, 14], [214, 16], [256, 8]][size], armSizes[size]];
  const seed = index * 5.1 + size;
  return {
    line: first + Math.floor(chance(index * 7 + size * 31) * spread),
    column: Math.floor((((index + 0.2 + 0.6 * chance(index * 3 + size * 17)) / count) * (width - across)) / 16 + 0.5),
    size,
    kind: (index + size) % 3,
    rises: Math.floor((endingTimes.rises + (3 - size) * 90 + chance(index * 11 + size) * 90) / layerFrames),
    turns: (endingTimes.turns + 4 * Math.floor(3 * chance(seed))) / layerFrames,
    pose: Math.floor(seed * 3 * 256) & 0x7ff,
    sway: Math.floor(seed * 41) & 0xff,
  };
})).toSorted((one, other) => one.line - other.line));

/** How far out of the water an arm is, in 256ths, for each layer since it began to rise. */
export const riseTable = (): readonly number[] => upTo(34, (index) => Math.round(256 * smooth((index * layerFrames) / 130)));
/** And how much more or less while it sways. */
export const swayTable = (): readonly number[] => upTo(64, (index) => Math.round(10 * Math.sin((2 * Math.PI * index) / 64)));
const [poseSpeed, swaySpeed] = [143, 9] as const;
export const armSpeeds = { poseSpeed, swaySpeed } as const;
const stopped = endingTimes.stops / layerFrames;
/** From this layer on, nothing in it changes. */
export const lastLayer = endingTimes.turns / layerFrames + 6;

const armPictures = once(() => readEnding().arms.map((kinds) => {
  const [first = []] = kinds;
  return [...kinds, first.map(mirrored)];
}));

/** Which picture of an arm is seen in a layer, and how many of its lines. */
export const armAt = (arm: Arm, layer: number): { readonly picture: Ink; readonly number: number; readonly lines: number } | undefined => {
  const still = Math.min(layer, stopped);
  if (still <= arm.rises) return undefined;
  const height = armSizes[arm.size]?.[1] ?? 0;
  const rise = riseTable()[Math.min(33, still - arm.rises)] ?? 0;
  const risen = (Math.floor(height * 0.93) * rise) >> 8;
  const sway = swayTable()[((still * swaySpeed + arm.sway) >> 2) & 63] ?? 0;
  const turned = clamp(layer - arm.turns + 1, 0, turns);
  const number = turned > 0 ? poses + turned - 1 : ((still * poseSpeed + arm.pose) >> 8) & (poses - 1);
  const picture = armPictures()[arm.size]?.[arm.kind]?.[number];
  return picture && { picture, number, lines: Math.min(height, risen + ((risen * sway) >> 8)) };
};

/** In the water an arm is seen upside down, half as high, in every other line, and black. */
export const reflectionWave = [0, 1, 2, 1, 0, -1, -2, -1] as const;
/** Lines of the reflection for 64 of the arm, and the lines of the arm, in 64ths, from one of them to the next. */
export const [reflectionPart, reflectionStep] = [35, 230] as const;

export type Layer = Uint8Array;
const putLine = (layer: Uint8Array, line: number, column: number, { width: across, pixels }: Ink, row: number, ink: (value: number) => number): void => {
  for (let x = 0; x < across; x += 1) {
    const value = pixels[row * across + x] ?? 0;
    const at = column * 16 + x;
    if (value > 0 && at >= 0 && at < width) layer[line * width + at] = ink(value);
  }
};

/** The arms from line `mixed` on: 0 is transparent. */
export const armLayer = (number: number): Layer => {
  const layerNumber = Math.min(number, lastLayer);
  const layer = new Uint8Array(width * mixedLines);
  arms().forEach((arm) => {
    const seen = armAt(arm, layerNumber);
    if (seen === undefined) return;
    const { picture, lines } = seen;
    for (let row = 0; row < lines; row += 1) putLine(layer, arm.line - mixed - lines + row, arm.column, picture, row, (value) => value);
    const pairs = (lines * reflectionPart) >> 7;
    for (let pair = 0; pair < pairs; pair += 1) {
      const line = arm.line + 2 * pair;
      const row = lines - 1 - ((pair * reflectionStep) >> 6) + (reflectionWave[(2 * pair - layerNumber) & 7] ?? 0);
      if (line < lakeLines && row >= 0 && row < picture.height) putLine(layer, line - mixed, arm.column, picture, row, () => 1);
    }
  });
  return layer;
};

/* The hands that take hold of the picture. */

export type Hand = { readonly top: number; readonly grabs: number };
export const hands = [{ top: 30, grabs: endingTimes.grabs / 2 }, { top: 58, grabs: endingTimes.grabsAgain / 2 }] as const;
/** How many columns of a hand are seen in the pictures after that. */
export const arrives = [3, 6, 9] as const;
/** By how many lines the hands go down in the pictures after a pull. */
export const pullLines = [0, 3, 5, 5, 3, 3, 3, 3, 3, 0] as const;
export const pulledAt = (picture: number): number => {
  const tug = tugs.findLast((at) => at <= 2 * picture);
  return tug === undefined ? 0 : pullLines[picture - tug / 2] ?? 0;
};

const grips = once(() => {
  const { grip } = readEnding();
  return [grip, mirrored(grip)] as const;
});
/** Draws the hands into a picture whose first line is `first`. */
const putHands = (layer: Uint8Array, first: number, lines: number, picture: number, ink: (value: number) => number): void =>
  hands.forEach(({ top, grabs }, side) => {
    const [grip, columns] = [grips()[side], arrives[Math.min(arrives.length - 1, picture - grabs)]];
    if (grip === undefined || columns === undefined || picture < grabs) return;
    const column = side === 0 ? columns - 9 : width / 16 - columns;
    for (let row = 0; row < grip.height; row += 1) {
      const line = top + pulledAt(picture) + row - first;
      if (line >= 0 && line < lines) putLine(layer, line, column, grip, row, ink);
    }
  });

/* All of it. */

export type LakePicture = {
  /** Colours 0 to 15 of every pixel, and the 16 colours of every line. */
  readonly pixels: Uint8Array;
  readonly colours: readonly (readonly number[])[];
};
/** Colours of the surface, in the sky: blood, and its edge. */
export const edgeColours = [0x200, 0x311, 0x632] as const;

/** The first line that can have colours of its own. */
const firstOwn = 6;

/** What `lake.s` shows in picture n, which is seen in frames 2n and 2n+1. Its arms are those of layer `layer`. */
export const lakePicture = (picture: number, layer: number = Math.floor(picture / 2)): LakePicture => {
  const { pixels: sky } = readEnding().sky;
  const { sky: colours, between, steps, arms: lit } = lightTable()[lightAt(picture)] ?? { sky: [], between: [], steps: 0, arms: [] };
  const pixels = new Uint8Array(width * lakeLines);
  pixels.set(sky.subarray(0, mixed * width));
  putHands(pixels, 0, mixed, picture, (value) => 8 + value);
  const front = armLayer(layer);
  putHands(front, mixed, mixedLines, picture, (value) => value);
  const only = new Uint8Array(width * mixedLines);
  putHands(only, mixed, mixedLines, picture, (value) => value);

  const surface = surfaceAt(picture);
  const [bandBegins, full] = [surface - above, surface - above + bandLines];
  const tops = surfaceTops(picture);
  const source = linesShown(picture);
  // Water, and in front of it the arms, or below the surface only the hands. Of the sky's lines above `mixed` every other shade is left.
  for (let line = mixed; line < lakeLines; line += 1) {
    const from = source[line - mixed] ?? 0;
    for (let x = 0; x < width; x += 1) {
      const at = (line - mixed) * width + x;
      const shade = sky[from * width + x] ?? 0;
      const over = (line >= full ? only : front)[at] ?? 0;
      pixels[line * width + x] = (from < mixed ? shade >> 1 : shade) | (over << 2);
    }
  }
  // The surface: two bright lines, two darker ones, and blood. The hands are in front of it.
  for (let row = 0; row < bandLines; row += 1) {
    const line = bandBegins + row;
    if (line < 0 || line >= lakeLines) continue;
    for (let x = 0; x < width; x += 1) {
      const down = row - (tops[x >> 3] ?? 0);
      if (down < 0) continue;
      const at = line * width + x;
      const kind = down < 2 ? 2 : down < 4 ? 1 : 0;
      if (line < mixed) {
        if ((pixels[at] ?? 0) < 8) pixels[at] = 12 + kind;
      } else if ((only[(line - mixed) * width + x] ?? 0) === 0) pixels[at] = [1, 1 + 8, 1 + 12][kind] ?? 0;
    }
  }

  const upper = [...colours, lit[0] ?? 0, ...lit, ...edgeColours, 0];
  const lower = lit.flatMap((colour) => [colour, colour, colour, colour]);
  const waves = firstWave()[phaseOf(picture, waveSpeeds[0])] ?? [];
  return {
    pixels,
    colours: upTo(lakeLines, (line) => {
      const murk = line >= (full < firstOwn ? 0 : full) ? murkAt(picture, full < firstOwn ? Math.max(line, firstOwn) : line) : undefined;
      if (line < mixed) return murk === undefined ? upper : [...upTo(8, () => murk), ...upper.slice(8)];
      if (murk !== undefined) return [murk, murk, murk, murk, ...lower];
      const four = line < horizon ? between : waterColours()[(waves[line - horizon]?.step ?? 0) + steps];
      return [...(four ?? [0, 0, 0, 0]), ...lower];
    }),
  };
};

/* What the ST gets. */

/** Columns of 16 pixels one after the other, and of each its planes, from the lowest one on. */
export const inColumns = ({ width: across, height, pixels }: Ink, planes: number, from = 0, to: number = height): Buffer => {
  const words = Buffer.alloc((across / 16) * planes * (to - from) * 2);
  upTo(across / 16, (column) => upTo(planes, (plane) => upTo(to - from, (line) => {
    const row = pixels.subarray((from + line) * across + column * 16, (from + line) * across + column * 16 + 16);
    words.writeUInt16BE(row.reduce((bits, ink) => (bits << 1) | ((ink >> plane) & 1), 0), ((column * planes + plane) * (to - from) + line) * 2);
  })));
  return words;
};

const words = (values: readonly number[]): Buffer => {
  const all = Buffer.alloc(values.length * 2);
  values.forEach((value, index) => all.writeUInt16BE(word(value), index * 2));
  return all;
};
const bytes = (values: readonly number[]): Buffer => Buffer.from(values.map(byte));

/** The pictures: the sky, the hand, and the arms by size, kind and picture. */
export const lakeArt = (): readonly Buffer[] => {
  const { sky, grip, arms: all } = readEnding();
  return [inColumns(sky, 3, 0, mixed), inColumns(sky, 2, mixed), inColumns(grip, 2), ...all.flat(2).map((arm) => inColumns(arm, 2))];
};

/** The tables, with the names of where they begin. */
export const lakeTables = (): Readonly<Record<string, Buffer>> => ({
  LAKE_WATER: words(waterTable().flatMap(({ from, high, phase, high2, phase2, bright, brightWave }) =>
    [from, high, phase * 8, high2, phase2 * 8, bright, brightWave])),
  LAKE_COLOURS: words(waterColours().flat()),
  LAKE_LIGHTS: words(lightTable().flatMap(({ sky, between, steps, arms: lit }) => [...sky, ...between, steps * 8, ...lit])),
  LAKE_SURFACE: words(surfaceTable()),
  LAKE_ARMS: words(arms().flatMap(({ column, line, size, kind, rises, turns: turning, pose, sway }) =>
    [column * 4, line - mixed, size, kind, rises, turning, pose, sway])),
  LAKE_RISE: words(riseTable()),
  LAKE_BELOW: bytes(stepsBelow().map((step) => step * 8)),
  LAKE_SWAY: bytes(swayTable()),
  LAKE_WAVE: bytes(surfaceWave()),
  LAKE_PULSE: bytes([...pulseTable(), 0]),
});

/** Where the tables begin, and how long the pictures are, as names for the sources. */
export const lakeNumbers = (): Readonly<Record<string, number>> => {
  const tables = Object.entries(lakeTables());
  const starts = tables.reduce<readonly number[]>((sums, [, { length }]) => [...sums, (sums.at(-1) ?? 0) + length], [0]);
  return {
    ...Object.fromEntries(tables.map(([name], index) => [name, starts[index] ?? 0])),
    LAKE_ART_BYTES: lakeArt().reduce((sum, { length }) => sum + length, 0),
  };
};
