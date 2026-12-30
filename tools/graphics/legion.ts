/**
 * The endless pentagram, and the 666 crosses it turns into: the tables for src/effects/legion.s, and a
 * model of it with the same whole numbers, for the tests. Every pentagram has a smaller one inside, which points the
 * other way. So the picture is the same again as soon as each has grown to the size of the next one, but for the
 * colours of the two kinds, which have changed places. Pure.
 */

import { faded, fullLevel } from './fade.ts';
import { lowRes } from './planar.ts';
import { encodeTable } from './tables.ts';
import { letter } from './uncial.ts';
import { polish } from './ribbon.ts';
import { vectorsSine } from './vectors.ts';

const { width, height } = lowRes;
const [centreX, centreY] = [160, 100] as const;

/** The bar of the tune in which this part begins, behind the second drop. */
export const legionBar = 60;
export const legionBars = 18;

/** Frames of the tune from there on. The bars are 85 1/3 frames long. */
export const legionTimes = {
  /** One pentagram stands on its point. The others go out. */
  rests: 512,
  /** From here on 8 screens are shown in turn. */
  turns: 572,
  /** A cross runs along the lines of the pentagram and leaves others behind. */
  chain: 595,
  /** The pentagram behind them goes out. */
  dims: 606,
  /** It is gone, and is taken out of the 8 screens. */
  dark: 674,
  /** Curves of crosses, and the counter. */
  curves: [683, 778, 939, 1024, 1109],
  counts: 683,
  /** 666 are there. From the second one on the counter does not count crosses any more. */
  reached: 854,
  races: 939,
  ends: 1110,
  /**
   * Flames go along each curve, in the way in which its crosses have come, and burn them. In frames that are as many after
   * those of `curves` as leave them on the same screens. The counter counts back.
   */
  burns: [1187, 1234, 1283, 1328, 1373],
  /** It has come back to 666. */
  returns: 1231,
  /** The last flame runs along the pentagram, and then it is alone. */
  runs: 1458,
  alone: 1506,
} as const;

// The zoom.
/** Pictures until everything is as big as the next one was. */
export const zoomPictures = 24;
const golden = (1 + Math.sqrt(5)) / 2;
/** The size of the pentagram that comes to rest. */
const restRadius = 94;
/** Those drawn: from one of which only the corners of the screen are seen, down to a few pixels. */
const outermost = 1;
const levels = 6;
/** Places are in eighths of a pixel, slopes in 65536ths. */
const fine = 8;
const steepest = 4000;

type Point = { readonly x: number; readonly y: number };

const turnOf = (degrees: number): number => (degrees * Math.PI) / 180;
const [tips, fifth, tenth] = [5, 72, 36] as const;
const downwards = 90;

/** In step 0 one stands on its point. In each step all of them turn a little, a tenth of a turn until the next size. */
const angleOf = (step: number, tip: number): number => turnOf(downwards + fifth * tip + (tenth * step) / zoomPictures);
const radiusOf = (step: number): number => restRadius * golden ** ((2 * step) / zoomPictures);

const tipOf = (step: number, tip: number): Point => ({
  x: Math.round(fine * (centreX + radiusOf(step) * Math.cos(angleOf(step, tip)))),
  y: Math.round(fine * (centreY + radiusOf(step) * Math.sin(angleOf(step, tip)))),
});

const slopeOf = (angle: number): number => {
  const slope = Math.tan(angle);
  return Math.round(65536 * Math.min(steepest, Math.max(-steepest, slope)));
};

type Zoom = {
  /** Of the line from each tip to the next but one, and of that to the middle. */
  readonly chords: readonly number[];
  readonly axes: readonly number[];
  readonly stars: readonly (readonly Point[])[];
};

const allTips = [0, 1, 2, 3, 4] as const;
const zoomAt = (picture: number): Zoom => ({
  // From the tip at an angle to that 144 degrees further on: the line is at right angles to the direction between.
  chords: allTips.map((tip) => slopeOf(angleOf(picture, tip) + turnOf(fifth + 90))),
  axes: allTips.map((tip) => slopeOf(angleOf(picture, tip))),
  // And one more, whose tips are the corners of the last one.
  stars: Array.from({ length: levels + 1 }, (_, level) =>
    allTips.map((tip) => tipOf(picture + (outermost - level) * zoomPictures, tip))),
});

/**
 * For each picture 5 slopes of the lines and 5 of the axes, longs, and the tips of 7 pentagrams, the biggest first.
 * Picture 0 comes last: legion.s needs it once more.
 */
export const legionZoom = (): Buffer =>
  Buffer.concat(Array.from({ length: zoomPictures }, (_, index) => {
    const picture = (index + 1) % zoomPictures;
    const { chords, axes, stars } = zoomAt(picture);
    const record = Buffer.alloc(180);
    [...chords, ...axes].forEach((slope, index) => record.writeInt32BE(slope, index * 4));
    stars.flat().forEach(({ x, y }, index) => {
      record.writeInt16BE(x, 40 + index * 4);
      record.writeInt16BE(y, 42 + index * 4);
    });
    return record;
  }));

/** Planes 0 and 1 of 16 pixels in a long: 320 x 200 of them, column by column. */
type Planes = Uint8Array;

/** A line changes the colour of everything below it: in each column one pixel, from which on the planes are turned over. */
const toggle = (planes: Planes, from: Point, slope: number, [left, right]: readonly [number, number], colour: number): void => {
  const columns = [left, right].map((x) => Math.min(width, Math.max(0, (x + fine - 1) >> 3)));
  const [first = 0, last = 0] = columns.toSorted((one, other) => one - other);
  for (let x = first; x < last; x += 1) {
    // As on the ST, 32 bits.
    const y = (from.y * 8192 + (Math.imul(slope, x * fine - from.x) >> 3) + 65535) >> 16;
    const at = Math.max(0, y) * width + x;
    if (y < height) planes[at] = (planes[at] ?? 0) ^ colour;
  }
};

const drawStar = (planes: Planes, { chords, axes, stars }: Zoom, level: number): void => {
  const [star = [], inner = []] = [stars[level], stars[level + 1]];
  const isEven = (level - outermost) % 2 === 0;
  // Colour 1 or 3 for the light half of each tip, 2 for the dark one.
  const [light, dark, axis] = isEven ? [1, 2, 3] : [3, 2, 1];
  // From one to the next all directions are 36 degrees further on. That is the same line as 3 tips further on.
  const directions = (3 * (outermost - level) + 5 * levels) % tips;
  star.forEach((from, tip) => {
    const [next, to] = [star[(tip + 1) % tips] ?? from, star[(tip + 2) % tips] ?? from];
    // The line leaves the tip it began in, and comes to the next one, where the pentagram inside has its own tips.
    const [first = from, second = to] = [inner[(tip + 1) % tips], inner[(tip + 2) % tips]];
    const middle = (from.x + to.x) >> 1;
    const slope = chords[(tip + directions) % tips] ?? 0;
    toggle(planes, from, slope, [from.x, first.x], light);
    toggle(planes, from, slope, [first.x, middle], dark);
    toggle(planes, from, slope, [middle, second.x], light);
    toggle(planes, from, slope, [second.x, to.x], dark);
    toggle(planes, next, axes[(tip + 1 + directions) % tips] ?? 0, [next.x, middle], axis);
  });
};

const filled = (planes: Planes): Planes => {
  for (let at = width; at < planes.length; at += 1) planes[at] = (planes[at] ?? 0) ^ (planes[at - width] ?? 0);
  return planes;
};

/** One picture of the zoom: colour 0 to 3 for each pixel. */
export const zoomPicture = (picture: number): Planes => {
  const planes = new Uint8Array(width * height);
  const zoom = zoomAt(picture);
  // Those that point down in picture 0 are level 1, 3 and 5.
  Array.from({ length: levels }, (_, level) => level).forEach((level) => drawStar(planes, zoom, level));
  return filled(planes);
};

/** The one that is left. */
export const restPicture = (): Planes => {
  const planes = new Uint8Array(width * height);
  drawStar(planes, zoomAt(0), outermost);
  return filled(planes);
};

/**
 * Pictures per frame: as fast as they are drawn at first, then faster and faster, backwards for a bar, and to a stop. How
 * long it gathers speed is such that picture 1, the first one drawn, comes when legion.s is ready.
 */
const [drawing, begins, gathers, ahead] = [1 / 4, 16, 147, 2] as const;
const allDrawn = begins + zoomPictures / drawing;
const speedAt = (frame: number): number => {
  const bar = frame / (256 / 3);
  if (frame < begins) return 0;
  if (frame < allDrawn) return drawing;
  if (frame < allDrawn + gathers) return drawing + ((1 - drawing) * (frame - allDrawn)) / gathers;
  if (bar >= 4 && bar < 5) return -1;
  return bar < 5.75 ? 1 : 1 - 0.75 * ((bar - 5.75) / 0.25);
};

/** For each frame the picture, and 24 more if the colours have changed places. It ends with 0. */
export const zoomWay = (): readonly number[] => {
  const places = Array.from({ length: legionTimes.rests }, (_, frame) => speedAt(legionTimes.rests - 1 - frame))
    .reduce<number[]>((all, speed) => [...all, (all.at(-1) ?? 0) - speed], [0]);
  return places.toReversed().slice(0, legionTimes.rests)
    .map((place) => ((Math.round(place) % (2 * zoomPictures)) + 2 * zoomPictures) % (2 * zoomPictures));
};
export const legionWay = (): Buffer => Buffer.from(zoomWay());

// The crosses.
export const screens = 8;
/** 8 pixels wide and 12 high. 1 is the outline, 2 and 3 are what the two kinds have the other way round. */
const cross = [
  '..1111..', '..1321..', '..1321..', '..1321..', '..1321..', '11132111',
  '13333331', '12222221', '11132111', '..1321..', '..1221..', '..1111..',
] as const;
const [crossWidth, crossHeight] = [8, 12] as const;
const colourIn = (kind: number, x: number, y: number): number => {
  const colour = Number((cross[y]?.[x] ?? '.').replace('.', '0'));
  return colour < 2 || kind === 0 ? colour : 5 - colour;
};

/** What burns them: the same size, in two of the colours of the digits. The two take turns. */
const embers = [
  ['...1....', '...11...', '..111...', '..1311..', '.11331..', '.113331.', '.133331.', '11333311', '11333311', '.133331.', '..1331..', '...11...'],
  ['....1...', '...11...', '...111..', '..1131..', '..13311.', '.133311.', '.133331.', '11333311', '11333311', '.133331.', '..1331..', '...11...'],
] as const;
/** For both and each line planes 2 and 3, a byte each. */
export const legionEmbers = (): Buffer =>
  Buffer.from(embers.flatMap((ember) => ember.flatMap((line) => [1, 2].map((plane) =>
    [...line].reduce((byte, colour) => (byte << 1) | (colour !== '.' && (Number(colour) & plane) !== 0 ? 1 : 0), 0)))));

/** For both kinds and each line: what is left of the picture, plane 0 and plane 1, a byte each, and one more. */
export const legionCross = (): Buffer =>
  Buffer.from([0, 1].flatMap((kind) => cross.flatMap((_, y) => {
    const bits = (isSet: (colour: number) => boolean): number =>
      Array.from({ length: crossWidth }, (_unused, x) => x).reduce((byte, x) => (byte << 1) | (isSet(colourIn(kind, x, y)) ? 1 : 0), 0);
    return [bits((colour) => colour === 0), bits((colour) => (colour & 1) !== 0), bits((colour) => (colour & 2) !== 0), 0];
  })));

/** The crosses on the lines of the pentagram, and how many places each goes through until it is where the next one was. */
export const chained = 96;
const [chainPlaces, chainFrames] = [chained * screens, 80] as const;

const chainPlace = (place: number): Point => {
  const along = (place / chainPlaces) * tips;
  const line = Math.floor(along);
  const [from, to] = [tipOf(0, (line * 2) % tips), tipOf(0, (line * 2 + 2) % tips)];
  const part = along - line;
  return {
    x: Math.round((from.x + (to.x - from.x) * part) / fine) - crossWidth / 2,
    y: Math.round((from.y + (to.y - from.y) * part) / fine) - crossHeight / 2,
  };
};
/** The upper left corner of a cross in each place: x and y, bytes. */
export const legionChain = (): Buffer =>
  Buffer.from(Array.from({ length: chainPlaces }, (_, place) => chainPlace(place)).flatMap(({ x, y }) => [x, y]));

/** On a curve this many begin at once, equally far apart. Each goes on for so many frames, and leaves one in each. */
export const [heads, curveFrames] = [30, 76] as const;
const crossesPerCurve = (heads * curveFrames) / screens;

/** A small circle that goes round on a big one: how often they turn, how much of the size is the first one's, and the size. */
type Curve = { readonly turns: readonly [number, number]; readonly share: number; readonly size: readonly [number, number]; readonly kind: 0 | 1 };
const curves: readonly Curve[] = [
  { turns: [2, -13], share: 0.72, size: [150, 92], kind: 0 },
  { turns: [9, -1], share: 0.45, size: [150, 92], kind: 1 },
  { turns: [3, -17], share: 0.78, size: [150, 92], kind: 1 },
  { turns: [7, -8], share: 0.55, size: [150, 92], kind: 0 },
  { turns: [1, -14], share: 0.86, size: [150, 92], kind: 1 },
];

type CurveNumbers = {
  readonly begins: number;
  readonly burns: number;
  readonly kind: 0 | 1;
  /** Turns per frame, of which there are 2^32 in a whole one. */
  readonly speeds: readonly [number, number];
  /** The widths and heights of both circles, times 4. */
  readonly sizes: readonly [number, number, number, number];
};
const numbersOf = ({ turns, share, size: [across, down], kind }: Curve, index: number): CurveNumbers => {
  const speed = (each: number): number => Math.round((each * 2 ** 32) / (heads * curveFrames)) | 0;
  const four = (size: number): number => Math.round(4 * size);
  return {
    begins: legionTimes.curves[index] ?? NaN,
    burns: legionTimes.burns[index] ?? NaN,
    kind,
    speeds: [speed(turns[0]), speed(turns[1])],
    sizes: [four(across * share), four(across * (1 - share)), four(down * share), four(down * (1 - share))],
  };
};
const curveNumbers = curves.map(numbersOf);

/** For each: when it begins, a word; which kind, a word; both speeds, longs; the four sizes, words; when it burns, a word. Then the end. */
export const legionCurves = (): Buffer =>
  Buffer.concat([
    ...curveNumbers.map(({ begins, kind, speeds, sizes, burns }) => {
      const record = Buffer.alloc(22);
      record.writeInt16BE(begins, 0);
      record.writeInt16BE(kind, 2);
      speeds.forEach((speed, index) => record.writeInt32BE(speed, 4 + 4 * index));
      sizes.forEach((size, index) => record.writeInt16BE(size, 12 + 2 * index));
      record.writeInt16BE(burns, 20);
      return record;
    }),
    Buffer.from([0x7f, 0xff]),
  ]);

const sines = vectorsSine();
const sine = (angle: number, quarter: 0 | 1): number => sines.readInt16BE(2 * ((angle >>> 22) + 256 * quarter));

type Stamp = Point & { readonly kind: 0 | 1 };
const curveStamps = ({ begins, kind, speeds, sizes }: CurveNumbers, clock: number): readonly Stamp[] =>
  Array.from({ length: heads }, (_, head) => {
    const angles = speeds.map((speed) => Math.imul(speed, clock - begins + head * curveFrames));
    const [one = 0, other = 0] = angles;
    const [wide, wider, high, higher] = sizes;
    return {
      kind,
      x: centreX - crossWidth / 2 - ((sine(one, 0) * wide + sine(other, 0) * wider + 32768) >> 16),
      y: centreY - crossHeight / 2 + ((sine(one, 1) * high + sine(other, 1) * higher + 32768) >> 16),
    };
  });

// The counter.
const [digitWidth, digitHeight] = [16, 24] as const;
const commaWidth = 8;

/** What it says in each frame from its beginning on, until it is gone. */
export const countAt = (clock: number): number => {
  if (clock < legionTimes.races) {
    return legionTimes.curves.slice(0, 2).reduce(
      (count, begins) => count + Math.floor((heads * Math.min(curveFrames, Math.max(0, clock - begins + 1))) / screens),
      chained,
    );
  }
  // Ten times as many in every half bar, with a rest on each number of sixes.
  const { burns: [falls], returns, alone } = legionTimes;
  if (clock >= returns) return Math.max(1, Math.round((666 * (alone - 1 - clock)) / (alone - 1 - returns)));
  if (clock >= falls) return Math.floor((2000 / 3) * 10 ** (4 * (1 - (clock - falls) / (returns - falls))) + 1e-6);
  const half = (legionTimes.ends - legionTimes.races) / 4;
  const done = Math.min(4, (clock - legionTimes.races) / half);
  const part = Math.min(1, Math.max(0, ((done % 1) - 0.25) / 0.75));
  return Math.floor((2000 / 3) * 10 ** (Math.floor(done) + part) + 1e-6);
};
/** Longs, a digit in 4 bits. */
export const legionCounts = (): Buffer =>
  encodeTable({
    entry: 'long',
    length: legionTimes.alone - legionTimes.counts,
    valueAt: (index) => Number.parseInt(String(countAt(legionTimes.counts + index)), 16),
  });

/** The digits, of twisted metal in two colours with an outline: 1 the darker, 2 the outline, 3 the brighter. */
const glyph = (character: string, across: number): readonly number[] => {
  const scale = 0.33;
  const wide = character === ',' ? 14 : 44;
  const left = (across - wide * Math.min(scale, (across - 2) / wide)) / 2;
  const top = character === ',' ? -4 : 1;
  const pixels = polish(letter(character, { left, top, scaleX: Math.min(scale, (across - 2) / wide), scaleY: scale }), {
    width: across, height: digitHeight, ramp: [2, 1, 1, 1, 3, 3, 3, 3], outline: 2, edge: 1.5, bands: 47 * scale,
  });
  return Array.from(pixels, (colour) => Math.max(0, colour));
};
const glyphs = [...'0123456789'].map((character) => glyph(character, digitWidth));
const comma = glyph(',', commaWidth);

/** Column after column of 8 pixels: for each line planes 2 and 3. The digits have two each. The comma comes last. */
export const legionDigits = (): Buffer =>
  Buffer.from([...glyphs.map((pixels) => ({ pixels, across: digitWidth })), { pixels: comma, across: commaWidth }]
    .flatMap(({ pixels, across }) => Array.from({ length: across / 8 }, (_, column) => column)
      .flatMap((column) => Array.from({ length: digitHeight }, (_, y) => [1, 2].map((plane) =>
        Array.from({ length: 8 }, (_unused, x) => pixels[y * across + column * 8 + x] ?? 0)
          .reduce((byte, colour) => (byte << 1) | ((colour & plane) === 0 ? 0 : 1), 0))).flat())));

const counterTop = centreY - digitHeight / 2;

/** The counter over a screen: colour 0 to 3 where it is, and elsewhere what is there. */
const counted = (count: number, under: Uint8Array): Uint8Array => {
  const text = String(count).split('').toReversed()
    .flatMap((digit, index) => (index > 0 && index % 3 === 0 ? [',', digit] : [digit])).toReversed();
  const across = text.reduce((sum, character) => sum + (character === ',' ? commaWidth : digitWidth), 0);
  const result = Uint8Array.from(under);
  text.reduce((left, character) => {
    const [pixels, wide] = character === ',' ? [comma, commaWidth] : [glyphs[Number(character)] ?? [], digitWidth];
    pixels.forEach((colour, index) => {
      result[(counterTop + Math.floor(index / wide)) * width + left + (index % wide)] = colour;
    });
    return left + wide;
  }, 8 * (width / 16 - (Math.floor(across / 8) >> 1)));
  return result;
};

// The colours.
const [scarlet, steel, dark] = [0x600, 0x435, 0x201] as const;
/** On each beat both light up: the frames since it. */
const glows: readonly (readonly [number, number])[] = [
  [0x743, 0x657], [0x732, 0x656], [0x721, 0x546], [0x710, 0x546], [0x700, 0x435], [0x700, 0x435], [0x600, 0x435], [scarlet, steel],
];
const crossColours = [0x000, 0x100, 0x700, 0x546] as const;
/** The digits: the darker, the outline, the brighter. */
const digitColours = [0x000, 0x721, 0x000, 0x776] as const;
const digitGlow = [0x000, 0x776, 0x000, 0x777] as const;

/** For each of 8 frames since a beat the 4 colours of the zoom, and then the same with both kinds in each other's place. */
const zoomColours = (glow: number, isSwapped: boolean): readonly number[] => {
  const [one, other] = glows[glow] ?? [scarlet, steel];
  return isSwapped ? [0, other, dark, one] : [0, one, dark, other];
};
const dimmed = (colours: readonly number[], level: number): readonly number[] =>
  colours.map((colour) => (level === 0 ? 0 : faded(colour, level)));

/** The frames for one step of the two that go out. */
export const dimFrames = { others: 7, last: 9 } as const;

const eight = [0, 1, 2, 3, 4, 5, 6, 7] as const;
/** All as words: 8 x 4 of the zoom, 8 x 4 swapped, 8 x 4 going out from black up to full, and the crosses and digits. */
export const legionColours = (): Buffer => {
  const words = [
    ...[false, true].flatMap((isSwapped) => eight.flatMap((glow) => zoomColours(glow, isSwapped))),
    ...eight.flatMap((level) => dimmed(zoomColours(7, false), level)),
    ...crossColours, ...digitColours, ...digitGlow,
  ];
  return encodeTable({ entry: 'word', length: words.length, valueAt: (index) => words[index] ?? 0 });
};

/** For legion.s. */
export const legionSizes: Readonly<Record<string, number>> = {
  LEGION_BEGINS: legionBar * (256 / 3),
  LEGION_FRAMES: legionBars * (256 / 3),
  LEGION_RESTS: legionTimes.rests,
  LEGION_TURNS: legionTimes.turns,
  LEGION_LAYS: legionTimes.chain,
  LEGION_LAID: legionTimes.chain + chainFrames,
  LEGION_DIMS: legionTimes.dims,
  LEGION_DARK: legionTimes.dark + 1,
  LEGION_SAYS: legionTimes.counts,
  LEGION_REACHED: legionTimes.reached,
  LEGION_BURNS: legionTimes.burns[0],
  LEGION_RUNS: legionTimes.runs,
  LEGION_ALONE: legionTimes.alone,
  LEGION_CHAINED: chained,
  LEGION_CURVES: curves.length,
  LEGION_OTHERS: dimFrames.others,
  LEGION_LAST: dimFrames.last,
  LEGION_HEADS: heads,
  LEGION_CURVE: curveFrames,
  LEGION_PICTURES: zoomPictures,
  LEGION_LEVELS: levels,
  LEGION_AHEAD: ahead,
  LEGION_HIGH: digitHeight,
};

export type LegionPicture = {
  /** 0 to 15 for each pixel. */
  readonly pixels: Uint8Array;
  readonly palette: readonly number[];
};

const levelAfter = (frames: number, each: number): number => Math.max(0, fullLevel - Math.floor(Math.max(0, frames) / each));
/** Colours 1 to 3 where planes 0 and 1 have something, and elsewhere those of planes 2 and 3. Or the other way round. */
const twoLayers = (low: readonly number[], high: readonly number[], isHighAbove = false): readonly number[] =>
  Array.from({ length: 16 }, (_, index) => {
    const [one, other] = [index % 4, index >> 2];
    return (isHighAbove ? (other === 0 ? low[one] : high[other]) : one === 0 ? high[other] : low[one]) ?? 0;
  });
const layered = (low: Uint8Array, high: Uint8Array): Uint8Array => low.map((colour, at) => colour | ((high[at] ?? 0) << 2));

const stampOn = (screen: Uint8Array, { x, y, kind }: Stamp): void => {
  cross.forEach((_, line) => Array.from({ length: crossWidth }, (_unused, column) => column).forEach((column) => {
    const colour = colourIn(kind, column, line);
    if (colour !== 0) screen[(y + line) * width + x + column] = colour;
  }));
};

/** Places on the lines of the pentagram that the last flame goes past in a frame. */
const runs = chainPlaces / (legionTimes.alone - legionTimes.runs);
const runAt = (clock: number): Point => chainPlace(Math.min(chainPlaces - 1, runs * (clock - legionTimes.runs)));

/** The flames that are drawn in a frame. */
const embersIn = (clock: number): readonly Point[] => [
  ...curveNumbers.filter(({ burns }) => clock >= burns && clock < burns + curveFrames)
    .flatMap((curve) => curveStamps(curve, clock - curve.burns + curve.begins)),
  ...(clock >= legionTimes.runs ? [runAt(clock)] : []),
];

/** Of a screen the last flames go in a frame, with everything around them. The last one takes all it has gone past. */
const washedIn = (clock: number): readonly Point[] => {
  const done = 2 * (clock - legionTimes.runs);
  return [
    ...embersIn(clock - screens),
    ...Array.from({ length: 2 * screens }, (_, index) => done - 2 * screens + index)
      .filter((index) => index >= 0 && index < chained).map((index) => chainPlace(index * screens + (clock % screens))),
  ];
};

const withEmbers = (clock: number): Uint8Array => {
  const screen = new Uint8Array(width * height);
  const ember = embers[(clock >> 2) & 1] ?? embers[0];
  embersIn(clock).forEach(({ x, y }) => ember.forEach((line, down) => [...line].forEach((colour, across) => {
    const at = (y + down) * width + x + across;
    if (colour !== '.') screen[at] = (screen[at] ?? 0) | Number(colour);
  })));
  return screen;
};

/** All crosses there are in the frame after this one. The 8 screens differ, so only those on this one are looked for. */
const crossesAt = (clock: number): Uint8Array => {
  const screen = new Uint8Array(width * height);
  const own = clock % screens;
  // Those of the next frame are on this screen before it is displayed.
  const laid = clock < legionTimes.chain - 1
    ? 0
    : Math.min(chained, Math.floor(((clock - legionTimes.chain + 2) * chained) / chainFrames));
  Array.from({ length: Math.max(0, laid) }, (_, index) => index)
    .forEach((index) => stampOn(screen, { ...chainPlace(index * screens + own), kind: 0 }));
  curveNumbers.forEach((curve) => Array.from({ length: curveFrames }, (_, frame) => curve.begins + frame)
    .filter((frame) => frame <= clock && frame % screens === own)
    .forEach((frame) => curveStamps(curve, frame).forEach((stamp) => stampOn(screen, stamp))));
  Array.from({ length: Math.max(0, clock - legionTimes.burns[0] + 1) }, (_, index) => legionTimes.burns[0] + index)
    .filter((frame) => frame % screens === own)
    .forEach((frame) => washedIn(frame).forEach(({ x, y }) => {
      for (let line = y; line < y + crossHeight; line += 1) screen.fill(0, line * width + x, line * width + x + crossWidth);
    }));
  return screen;
};

/** What this part shows in the frame after `clock`, when the latest beat was `glow` frames ago, 7 at most. */
export const legionPicture = (clock: number, glow: number): LegionPicture => {
  if (clock < legionTimes.rests) {
    const place = zoomWay()[clock] ?? 0;
    const colours = zoomColours(glow, place >= zoomPictures);
    return { pixels: zoomPicture(place % zoomPictures), palette: colours };
  }
  const full = zoomColours(7, false);
  if (clock < legionTimes.turns) {
    const level = levelAfter(clock - legionTimes.rests, dimFrames.others);
    return { pixels: layered(restPicture(), zoomPicture(0)), palette: twoLayers(full, dimmed(full, level)) };
  }
  if (clock < legionTimes.counts) {
    const level = levelAfter(clock - legionTimes.dims, dimFrames.last);
    return { pixels: layered(crossesAt(clock), restPicture()), palette: twoLayers(crossColours, dimmed(full, level)) };
  }
  return {
    pixels: layered(crossesAt(clock), clock >= legionTimes.alone ? withEmbers(clock) : counted(countAt(clock), withEmbers(clock))),
    palette: twoLayers(crossColours, glow < 4 && clock >= legionTimes.reached ? digitGlow : digitColours, true),
  };
};
