/**
 * The crash that is none: the sprites and tables for src/effects/crash.s, and a model of it with the
 * same whole numbers, for the tests. Bombs become crosses, these become pentagrams, and the pentagrams are the
 * pixels of a cross in space: the nearer one is, the bigger it is drawn. Pure.
 */

import { encodeTable } from './tables.ts';
import { axesAt, solidBegins, solidPicture, times } from './vectors.ts';
import type { SolidPicture } from './vectors.ts';

/** How many there are, and where the bombs are: 20 in a line, as the ROM would put them, the rest below. */
export const bobs = 24;
const placeOf = (bob: number): { readonly x: number; readonly y: number } =>
  ({ x: (bob % 20) * 16, y: 100 + 16 * Math.floor(bob / 20) });

/** Frames from when the picture freezes. */
export const crashTimes = {
  /** The first bombs, and how many. */
  bombs: 20,
  first: 3,
  /** From here on another one every two frames. */
  flood: 100,
  /** The picture gets dark behind them, and the sound dies. */
  dies: 146,
  /** From here on there are only bombs: picture 0 of crashPicture. */
  swap: 168,
} as const;
/**
 * Pictures: the first bomb turns, the first cross turns, the first pentagram leaps and the music is back, and the
 * first one is not there any more. After that there is one less every 2 pictures, until only the big one is left.
 */
export const crashPictures = { turn: 6, star: 70, leap: 128, goes: 128 + 448 } as const;
/** The last picture of the solid cross, which freezes. */
export const frozenPicture = 404;
/**
 * The tune stands still in front of this frame of it, the one after the picture's, until the first pentagram leaps.
 * Then it goes on elsewhere: bars 4 to 10 once more, and then bar 47, which would have come anyway.
 */
export const crashTune = { stops: solidBegins + frozenPicture + 1, again: 342, leaves: 939, returns: 4011 } as const;
/** So much longer than the tune is a round of the demo. */
export const crashFrames =
  crashTimes.swap + crashPictures.leap - 1 + (crashTune.leaves - crashTune.again) - (crashTune.returns - crashTune.stops);

// The sprites.
/** Two pictures of a turn show each width. */
const widths = [16, 12, 6, 2] as const;
const bomb = [
  '..........#..#..', '...........#....', '.........##..#..', '........#..#....',
  '........#.......', '......####......', '......####......', '....########....',
  '...##########...', '..##.#########..', '..#.##########..', '..#.##########..',
  '..############..', '...##########...', '....########....', '......####......',
] as const;
const cross = [
  '......3333......', '......3222......', '......3222......', '......3222......',
  '......3222......', '......3222......', '......3222......', '......3222......',
  '......3222......', '..333332223333..', '..322222222222..', '..322222222222..',
  '......3222......', '......3222......', '......3222......', '......3222......',
] as const;
const colourOf = (sign: string): number => (sign === '#' ? 1 : sign === '.' ? 0 : Number(sign));

/** -1 outside, else the colour. */
type Sprite = { readonly size: number; readonly at: (x: number, y: number) => number };

const drawn = (lines: readonly string[]): Sprite =>
  ({ size: 16, at: (x, y) => colourOf(lines[y]?.[x] ?? '.') });

/** A pentagram that stands on its point, in a ring. The far ones, which are small, are darker. */
const pentagram = (size: number): Sprite => {
  const radius = size / 2;
  const fine = 8;
  const corners = Array.from({ length: 5 }, (_, corner) => {
    const angle = (2 * Math.PI * corner * 2) / 5;
    return { x: Math.sin(angle) * radius * 0.86, y: Math.cos(angle) * radius * 0.86 };
  });
  const isInk = (x: number, y: number): boolean =>
    Math.hypot(x, y) > radius - 1.6 * Math.max(0.6, radius * 0.09) ||
    corners.some((from, corner) => {
      const to = corners[(corner + 1) % 5] ?? from;
      const [dx, dy] = [to.x - from.x, to.y - from.y];
      const along = Math.min(1, Math.max(0, ((x - from.x) * dx + (y - from.y) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(x - from.x - along * dx, y - from.y - along * dy) < Math.max(0.55, radius * 0.075);
    });
  const colours = Array.from({ length: size * size }, (_, index) => {
    const points = Array.from({ length: fine * fine }, (_unused, point) => ({
      x: (index % size) + ((point % fine) + 0.5) / fine - radius,
      y: Math.floor(index / size) + (Math.floor(point / fine) + 0.5) / fine - radius,
    })).filter(({ x, y }) => Math.hypot(x, y) <= radius);
    if (points.length < (fine * fine) / 2) return -1;
    const ink = points.filter(({ x, y }) => isInk(x, y)).length / (fine * fine);
    const [full, half, trace] = size < 20 ? [2, 1, 1] : size < 26 ? [3, 1, 1] : [3, 2, 1];
    return ink > 0.55 ? full : ink > 0.28 ? half : ink > 0.1 ? trace : 0;
  });
  return { size, at: (x, y) => colours[y * size + x] ?? -1 };
};

/** The same, turned about its vertical axis until it is only so wide. All of the 16 x 16 pixels are covered. */
const turned = ({ size, at }: Sprite, width: number): Sprite => ({
  size,
  at: (x, y) => {
    const left = (size - width) / 2;
    if (x < left || x >= left + width) return 0;
    return Math.max(0, at(Math.floor(((x - left + 0.5) * size) / width), y));
  },
});

const [smallest, sizes] = [16, 10] as const;
const pentagrams = Array.from({ length: sizes }, (_, index) => pentagram(smallest + 2 * index));
const sixteen = pentagrams[0] ?? pentagram(smallest);
/** The bomb, the cross and the pentagram, each in 4 widths. */
const turns = [drawn(bomb), drawn(cross), sixteen].flatMap((shape) => widths.map((width) => turned(shape, width)));

const wordOf = ({ size, at }: Sprite, line: number, group: number, isSet: (colour: number) => boolean): number =>
  Array.from({ length: 16 }, (_, bit) => group * 16 + bit)
    .reduce((word, x) => (word << 1) | (x < size && isSet(at(x, line)) ? 1 : 0), 0);

/** The turning ones: for each line planes 0 and 1. The pentagrams: for each line and 16 pixels where it is, and the planes. */
export const crashSprites = (): Buffer => {
  const words = [
    ...turns.flatMap((sprite) => Array.from({ length: 16 }, (_, line) => line)
      .flatMap((line) => [1, 2].map((plane) => wordOf(sprite, line, 0, (colour) => colour > 0 && (colour & plane) !== 0)))),
    ...pentagrams.flatMap((sprite) => Array.from({ length: sprite.size }, (_, line) => line)
      .flatMap((line) => Array.from({ length: Math.ceil(sprite.size / 16) }, (_, group) => group)
        .flatMap((group) => [
          wordOf(sprite, line, group, (colour) => colour >= 0),
          ...[1, 2].map((plane) => wordOf(sprite, line, group, (colour) => colour > 0 && (colour & plane) !== 0)),
        ]))),
  ];
  return encodeTable({ entry: 'word', length: words.length, valueAt: (index) => ((words[index] ?? 0) << 16) >> 16 });
};
// The cross. Its pixels: the long beam from the bottom up, then the arms, first the back and then the front.
const spacing = 20;
const rows = 8;
const armRow = 2;
const arms = [-2, -1, 1, 2] as const;
type Cell = { readonly x: number; readonly row: number; readonly z: 0 | 1 };
const cells: readonly Cell[] = ([0, 1] as const).flatMap((z) => [
  ...Array.from({ length: rows }, (_, row): Cell => ({ x: 0, row, z })),
  ...arms.map((x): Cell => ({ x, row: armRow, z })),
]);

/** Which to draw first, for each of the 8 ways in which its axes can point to us or away: bit 2 right, 1 up, 0 front. */
const orderFor = (towards: number): readonly number[] => {
  const sign = (bit: number): number => ((towards >> bit) & 1 ? 1 : -1);
  const depth = ({ x, row, z }: Cell): number => x * sign(2) + 0.3 * row * sign(1) + z * sign(0);
  return cells.map((_, index) => index)
    .toSorted((one, other) => depth(cells[one] ?? { x: 0, row: 0, z: 0 }) - depth(cells[other] ?? { x: 0, row: 0, z: 0 }) || one - other);
};
const orders = Array.from({ length: 8 }, (_, towards) => orderFor(towards));
export const crashOrders = (): Buffer => Buffer.from(orders.flat());

/** From the row to the cross in 32 pictures: 0 to 256. */
const flight = 32;
const easeAt = (step: number): number => {
  const part = step / flight;
  return Math.round(256 * part * part * (3 - 2 * part));
};
export const crashEase = (): Buffer => encodeTable({ entry: 'word', length: flight + 1, valueAt: easeAt });

const [away, thick] = [170 * 16, 184] as const;
type Spot = { readonly x: number; readonly y: number; readonly half: number };

const spotsAt = (turn: number): { readonly spots: readonly Spot[]; readonly order: readonly number[] } => {
  const [right, up, front] = axesAt(turn);
  const spots = cells.map(({ x, row, z }) => {
    const [across, high, near] = ([0, 1, 2] as const).map((part) =>
      x * times(right[part], spacing * 16) + (2 * row - rows + 1) * times(up[part], spacing * 8) +
      (2 * z - 1) * times(front[part], spacing * 8)) as [number, number, number];
    const scale = Math.floor((away * 8192) / (away - near));
    return {
      x: 160 + Math.floor(Math.floor((across * scale) / 8192) / 16),
      y: 100 - Math.floor(Math.floor((high * scale) / 8192) / 16),
      half: Math.floor((scale * thick) / 131072),
    };
  });
  const towards = [right, up, front].reduce((bits, axis) => bits * 2 + (axis[2] >= 0 ? 1 : 0), 0);
  return { spots, order: orders[towards] ?? [] };
};

// Behind the cross is a big pentagram, very dark, that comes and goes. It is in planes 2 and 3, which the small ones do
// not touch, so it stands still for nothing. Three of its five lines are a leaning A. The second time these glow
// red, with a ring of their own, and it is the sign of anarchy.
const loom = { left: 48, groups: 14, lines: 200, radius: 95, half: 2.5 } as const;
const loomWidth = loom.groups * 16;
/** What a pixel of it is part of. */
const parts = { nothing: 0, star: 1, letter: 2, ring: 3 } as const;
const loomParts: readonly number[] = (() => {
  const { radius, half } = loom;
  // The first one is at the bottom, and then every second one: the order in which one draws it.
  const corners = Array.from({ length: 5 }, (_, corner) => {
    const angle = (2 * Math.PI * corner * 2) / 5;
    return { x: Math.sin(angle) * (radius - 3), y: Math.cos(angle) * (radius - 3) };
  });
  const apex = corners[1] ?? { x: 0, y: 0 };
  const [middle, reach] = [{ x: apex.x * 0.31, y: apex.y * 0.31 }, radius * 0.53];
  // Two lines meet in the apex, and the bar is the one that crosses both.
  const isOfLetter = (line: number): boolean => line === 0 || line === 1 || line === 3;
  return Array.from({ length: loomWidth * loom.lines }, (_, index) => {
    const [x, y] = [(index % loomWidth) + 0.5 - loomWidth / 2, Math.floor(index / loomWidth) + 0.5 - loom.lines / 2];
    const lines = corners.flatMap((from, line) => {
      const to = corners[(line + 1) % 5] ?? from;
      const [dx, dy] = [to.x - from.x, to.y - from.y];
      const along = Math.min(1, Math.max(0, ((x - from.x) * dx + (y - from.y) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(x - from.x - along * dx, y - from.y - along * dy) < half ? [line] : [];
    });
    const fromMiddle = Math.hypot(x - middle.x, y - middle.y);
    if (lines.some(isOfLetter) && fromMiddle < reach * 1.14) return parts.letter;
    if (lines.length > 0 || Math.abs(Math.hypot(x, y) - radius) < half) return parts.star;
    return Math.abs(fromMiddle - reach) < half ? parts.ring : parts.nothing;
  });
})();
/** Planes 2 and 3 of 16 pixels, column by column, which packs better than line by line. */
export const crashLoom = (): Buffer => {
  const words = Array.from({ length: loom.groups }, (_, group) => group).flatMap((group) =>
    [1, 2].flatMap((plane) => Array.from({ length: loom.lines }, (_, line) =>
      Array.from({ length: 16 }, (_unused, bit) => ((loomParts[line * loomWidth + group * 16 + bit] ?? 0) & plane) === 0 ? 0 : 1)
        .reduce((word: number, bit) => (word << 1) | bit, 0))));
  return encodeTable({ entry: 'word', length: words.length, valueAt: (index) => ((words[index] ?? 0) << 16) >> 16 });
};
/** From nothing to a dark grey, and to a dark red. The ST has only 8 steps for each of the three components. */
const greys = [0x000, 0x100, 0x111, 0x211] as const;
const embers = [0x100, 0x200, 0x300, 0x400] as const;
/** Steps of 8 pictures, up to the drop: more than there are. */
const loomSteps = 80;
/** How far something is that begins in one step and is there in another. */
const partOf = (step: number, from: number, to: number): number => {
  const part = Math.min(1, Math.max(0, (step - from) / (to - from)));
  return (1 - Math.cos(Math.PI * part)) / 2;
};
const pick = (colours: readonly number[], part: number): number => colours[Math.round(part * (colours.length - 1))] ?? 0;
const loomColours = Array.from({ length: loomSteps }, (_, step): readonly [number, number, number] => {
  // It comes, goes until it can hardly be seen, and is there again when nothing is in front of it any more.
  const star = pick(greys, partOf(step, 3, 13) - 0.67 * partOf(step, 17, 27) + 0.67 * partOf(step, 50, 62));
  const red = partOf(step, 30, 46);
  return [star, step < 30 ? star : pick(embers, red), pick([0x000, ...embers], red)];
});
export const crashGreys = (): Buffer =>
  encodeTable({ entry: 'word', length: 3 * loomSteps, valueAt: (index) => loomColours[Math.floor(index / 3)]?.[index % 3] ?? 0 });

/** What is where in a picture, in the order in which it is drawn. */
export type Drawn = { readonly sprite: Sprite; readonly x: number; readonly y: number };
export const drawnIn = (picture: number): readonly Drawn[] => {
  if (picture < crashPictures.leap) {
    return Array.from({ length: bobs }, (_, bob) => {
      const { x, y } = placeOf(bob);
      const [turn, star] = [picture - crashPictures.turn - 2 * bob, picture - crashPictures.star - 2 * bob];
      const [shape, step] = star >= 0 ? [1, star] : [0, Math.max(0, turn)];
      // Narrower in 4 pictures, and wider again as the next one.
      const at = step < 4 ? shape * 4 + step : (shape + 1) * 4 + Math.max(0, 7 - step);
      return { sprite: turns[at] ?? sixteen, x, y };
    });
  }
  const { spots, order } = spotsAt(picture - crashPictures.leap);
  const gone = picture < crashPictures.goes ? 0 : Math.floor((picture - crashPictures.goes) / 2) + 1;
  return order.filter((bob) => bob >= gone).map((bob) => {
    const step = easeAt(Math.min(flight, Math.max(0, picture - crashPictures.leap - bob)));
    const from = placeOf(bob);
    const to = spots[bob] ?? { x: 0, y: 0, half: 8 };
    const between = (one: number, other: number): number => one + Math.floor(((other - one) * step) / 256);
    const half = between(8, to.half);
    return {
      sprite: pentagrams[half - smallest / 2] ?? sixteen,
      x: between(from.x + 8, to.x) - half,
      y: between(from.y + 8, to.y) - half,
    };
  });
};

const [white, darkest] = [0x777, 0x300] as const;
const reds = [0x620, 0x732] as const;

/** What src/effects/crash.s shows once there are only bombs left. */
export const crashPicture = (picture: number): SolidPicture => {
  const pixels = new Uint8Array(320 * 200);
  drawnIn(picture).forEach(({ sprite, x, y }) => {
    for (let index = 0; index < sprite.size * sprite.size; index += 1) {
      const [column, line] = [index % sprite.size, Math.floor(index / sprite.size)];
      const colour = sprite.at(column, line);
      if (colour >= 0) pixels[(y + line) * 320 + x + column] = colour;
    }
  });
  loomParts.forEach((part, index) => {
    const at = Math.floor(index / loomWidth) * 320 + loom.left + (index % loomWidth);
    pixels[at] = (pixels[at] ?? 0) | (part << 2);
  });
  // No bomb is left when the first cross turns.
  const first = picture < crashPictures.star ? white : darkest;
  const since = picture - crashPictures.leap;
  const behind = since < 0 ? [0, 0, 0] : (loomColours[since >> 3] ?? [0, 0, 0]);
  return { pixels, palette: [0, ...behind].flatMap((dark) => [dark, first, ...reds]) };
};

/** And before that, until the picture behind them gets dark: the frozen one and the bombs, in colour 15. */
export const frozenAt = (time: number, struck: number): SolidPicture => {
  const { pixels, palette } = solidPicture(frozenPicture, struck);
  const { bombs, first, flood } = crashTimes;
  const count = time < bombs ? 0 : Math.min(bobs, first + Math.max(0, Math.floor((time - flood) / 2) + 1));
  const all = Uint8Array.from(pixels);
  Array.from({ length: count }, (_, bob) => placeOf(bob)).forEach(({ x, y }) => {
    for (let index = 0; index < 256; index += 1) {
      all[(y + Math.floor(index / 16)) * 320 + x + (index % 16)] = colourOf(bomb[Math.floor(index / 16)]?.[index % 16] ?? '.') * 15;
    }
  });
  return { pixels: all, palette: [...palette.slice(0, 15), white] };
};

/** Tones for the turning: down for the crosses, and up again for the pentagrams. Periods of the sound chip. */
export const crashTones = (): Buffer => {
  const scale = [0, 1, 3, 5, 6, 8, 10] as const;
  return encodeTable({
    entry: 'word',
    length: bobs,
    valueAt: (bob) => {
      const note = bobs - 1 - bob;
      const semitones = 12 * Math.floor(note / scale.length) + (scale[note % scale.length] ?? 0);
      return Math.round(125_000 / (87.31 * 2 ** (semitones / 12)));
    },
  });
};
