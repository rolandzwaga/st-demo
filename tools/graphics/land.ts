/**
 * The landscape of src/effects/land.s: a model of the program with the same whole numbers, and the little that the
 * program does not work out by itself. For each column of the picture the program walks away from the eye over a map of
 * heights, and draws what is higher than all that was there before. The map it makes first. Pure.
 */

import { frameOfBar } from '../sound/dubstep.ts';
import { encodeTable } from './tables.ts';

/** The map: a word for each place, the height and what is there. It repeats itself in both directions. */
export const land = { width: 256, length: 256, beyond: 128 } as const;
/** The picture: blocks of 4 pixels by 2 lines. The horizon is in row `horizon`. A height of `units` is as much as a step ahead. */
export const view = { columns: 80, rows: 60, horizon: 22, top: 40, high: 50, eye: 58, units: 3 } as const;
/** How far away the program looks. The further, the longer its steps. */
export const distances: readonly number[] = [
  ...Array.from({ length: 16 }, (_, step) => 21 + 2 * step),
  ...Array.from({ length: 9 }, (_, step) => 54 + 6 * step),
];
/** For so many steps two columns look the same way: there a place in the map is wider than a column. */
export const shared = 6;
/** The steps from which it looks darker. */
export const bands = [0, 8, 16] as const;
const bandAt = (step: number): number => bands.filter((first) => first <= step).length - 1;
/** Rays that the eye can look along, one for each pixel, so that it can turn smoothly. */
export const rays = 320 + 160;

const word = (value: number): number => (value << 16) >> 16;
const limited = (value: number, least: number, most: number): number => Math.min(most, Math.max(least, value));
/** The sine of vectors.s: 1,024 to a turn, 16,384 is 1. */
const sineAt = (index: number): number => Math.round(16384 * Math.sin((2 * Math.PI * (index & 1023)) / 1024));

// When the flight is.

/** Its share of the sequence, with the change to it. As much is added to the tune. */
export const landFrames = 683;
/**
 * Where the drop would come, the tune goes on with the bars with drums before the second drop, and then with those that
 * lead to the first one again.
 */
export const landTune = { leaves: frameOfBar(12), to: frameOfBar(42), returns: frameOfBar(46), again: frameOfBar(8) } as const;

// The mountains: one patch of 128 x 128 places, which is laid along both banks of the river.

const patch = 128;
/** The random numbers of the program. */
const randomWords = () => {
  let [one, other] = [0x5afec0de, 0x13579bdf];
  return (): number => {
    one = (((one << 5) | (one >>> 27)) + other) | 0;
    other ^= one;
    return word(one);
  };
};
/**
 * Halfway between two heights is their average and something by chance, less and less the nearer they are to each
 * other. The patch continues on its other side.
 */
export const fractal = (): Int16Array => {
  const next = randomWords();
  const heights = new Int16Array(patch * patch);
  const at = (x: number, y: number): number => (y % patch) * patch + (x % patch);
  const between = (one: number, other: number, less: number | undefined): number =>
    ((heights[one] ?? 0) >> 1) + ((heights[other] ?? 0) >> 1) + (less === undefined ? 0 : next() >> less);
  const across = (wide: number, long: number, less?: number): void => {
    for (let y = 0; y < patch; y += long) {
      for (let x = 0; x < patch; x += wide) heights[at(x + wide / 2, y)] = between(at(x, y), at(x + wide, y), less);
    }
  };
  const along = (wide: number, long: number, less?: number): void => {
    for (let y = 0; y < patch; y += long) {
      for (let x = 0; x < patch; x += wide) heights[at(x, y + long / 2)] = between(at(x, y), at(x, y + long), less);
    }
  };
  for (let y = 0; y < patch; y += 32) for (let x = 0; x < patch; x += 64) heights[at(x, y)] = next();
  across(64, 32, 1);
  [32, 16, 8, 4, 2].forEach((size, index) => {
    const less = size === 2 ? undefined : index + 2;
    across(size, size, less);
    along(size / 2, size, less);
  });
  return heights;
};
/** 0 to 63, with a sharp ridge where the fractal goes through 0. */
export const ridgeOf = (value: number): number => {
  const byte = value >> 8;
  const down = 127 - (byte < 0 ? ~byte : byte);
  return (down * down) >> 8;
};
/** The light on a place, 0 to 7: more if it rises away from the eye, or to the left. */
export const lightOf = (difference: number): number => limited(3 + ((difference + 4) >> 3), 0, 7);
/** For each place 64 times: its light times 64, and its height. */
export const mountains = (): Int16Array => {
  const heights = Array.from(fractal(), ridgeOf);
  const size = patch * patch;
  return Int16Array.from(heights, (height, index) => {
    const [behind, before] = [heights[(index + patch - 2) % size] ?? 0, heights[(index - patch + 2 + size) % size] ?? 0];
    return (lightOf(behind - before) * 64 + height) * 64;
  });
};

// The river, and how the mountains rise from it.

/**
 * What a place is made of. 0 is the sky, which is not in the map; then 5 of lava, its crust, and 14 kinds of rock:
 * 7 by their light, and 7 that the lava shines on. With three distances that is 63 looks. There must not be more than
 * 64: then the place of two of them in landPatterns fits in 16 bits with a sign.
 */
export const kinds = 21;
const [lava, crusted, rock, lit] = [1, 6, 7, 14] as const;
type Place = { readonly height: number; readonly kind: number };

/** The middle of the river. */
export const riverAt = (row: number): number => {
  const turn = 4 * (row % land.length);
  return 128 + ((34 * sineAt(turn) + 14 * sineAt(3 * turn + 163) + 8192) >> 14);
};
/** So many places of the river are lava in every row. */
export const riverWidth = 22;
/** Steps of two places away from there: the first three are the bank, then it takes 26 until the mountains have their full height. */
export const banks = { steps: 32, edge: 3, rising: 26, inShade: 24 } as const;
/** How much of its height a mountain has after so many steps, 256 is all of it: slowly, then fast, then slowly. */
export const risen: readonly number[] = Array.from({ length: banks.rising }, (_, index) =>
  Math.floor((64 * (index + 1) ** 2 * (39 - index - 1)) / 2197));
/** How much the lava shines on a step, 0 to 6; 7 is crust, and 8 is lava. */
export const glows: readonly number[] = [8, 8, 7, 6, 5, 5, 4, 4, 3, 3, 2, 2, 2, 1, 1, 1, ...Array.from({ length: 16 }, () => 0)];
/** The kind of a place by that and its light. */
export const kindOf = (glow: number, light: number): number => {
  if (glow === 8) return lava;
  if (glow === 7) return crusted;
  const warm = glow + ((light - 3) >> 1);
  if (warm <= 0) return rock + Math.min(6, light);
  if (warm >= 6) return lit + 6;
  return lit + 2 * Math.min(2, (warm - 1) >> 1) + (light > 3 ? 1 : 0);
};
/** A place of a mountain, so many steps from the river. The left bank has more light than the right one. */
export const wallAt = (isLeft: boolean, mountain: number, step: number): Place => {
  const [light, height] = [mountain >> 12, (mountain >> 6) & 63];
  const away = step - banks.edge;
  const side = away >= 0 && away < banks.inShade ? (isLeft ? 1 : -1) : 0;
  const kind = kindOf(glows[step] ?? 0, limited(light + (height >> 4) - 1 + side, 0, 7));
  if (away < 0) return { height: 0, kind };
  const part = risen[Math.min(banks.rising - 1, away)] ?? 0;
  return { height: (512 + 14 * part + height * ((455 * part) >> 8)) >> 8, kind };
};
/** Where the waves of the lava are in a column of the river, and in a row. */
export const waves = {
  column: (column: number): number =>
    Math.abs(column - riverWidth / 2) + (column >> 1) + 5 + Math.round(5 * Math.sin((2 * Math.PI * column) / 16)),
  row: (row: number): number => (4 * row + 5 + Math.round(5 * Math.sin((2 * Math.PI * row) / 32))) & 31,
};
/** The lava: 5 colours, one after the other, bent by the heights of the mountains, which are not there. */
export const lavaAt = (mountain: number, column: number, row: number): Place => {
  const at = ((mountain >> 6) & 63) * 32 + waves.column(column) + waves.row(row);
  const [height, wave] = [at >> 5, at & 31];
  return { height: 0, kind: height <= 2 ? crusted : lava + Math.floor((((wave + (height >> 1)) & 31) * 5) / 32) };
};

/** So many places on each side are beyond the last step of the bank. A few too many, as the river winds. */
const beyond = 64;
/**
 * The map, row by row from the left bank to the right one. A row that goes beyond the map's edge goes on in the next
 * row, for the program as well as here. The mountains on the right are those from the other half of the patch.
 */
export const landMap = (): readonly Place[] => {
  const patchAt = mountains();
  const map = Array.from({ length: land.width * land.length }, (): Place => ({ height: 0, kind: crusted }));
  const last = banks.steps - 4;
  Array.from({ length: land.length }, (_, row) => row).forEach((row) => {
    const middle = beyond + 2 * last;
    const start = row * land.width + riverAt(row) - riverWidth / 2 - middle;
    const left = row * patch + (row < patch ? 0 : patch / 2);
    const right = left + middle + riverWidth + 63 * patch;
    const mountain = (index: number): number => patchAt[index % (patch * patch)] ?? 0;
    const [leftEdge, rightEdge] = [left, right].map((index) => (mountain(index) >> 10) & 3);
    const put = (index: number, place: Place): void => {
      map[(start + index + map.length) % map.length] = place;
    };
    Array.from({ length: middle }, (_, index) => index).forEach((index) => {
      const step = Math.min(last, Math.ceil((middle - index) / 2));
      put(index, wallAt(true, mountain(left + index), step + (leftEdge ?? 0)));
    });
    Array.from({ length: riverWidth }, (_, index) => index).forEach((index) => {
      put(middle + index, lavaAt(mountain(left + middle + index), index, row));
    });
    Array.from({ length: middle }, (_, index) => index).forEach((index) => {
      const step = Math.min(last, 1 + (index >> 1));
      put(middle + riverWidth + index, wallAt(false, mountain(right + index), step + (rightEdge ?? 0)));
    });
  });
  return map;
};

/** Colour 0 is black, and the border. 1 is the sky, another one every 4 lines. 10 to 14 are the lava, which flows as they move on. */
export const landPalette: readonly number[] = [
  0x000, 0x000, 0x101, 0x112, 0x213, 0x324, 0x100, 0x200, 0x310, 0x420, 0x500, 0x620, 0x740, 0x762, 0x730, 0x543,
];
export const skyColour = 1;
/** So many frames until the lava's colours move on. */
export const lavaFrames = 6;
/** The palette when they have moved so often. */
export const flowed = (moves: number): readonly number[] =>
  landPalette.map((colour, index) => (index >= 10 && index < 15 ? landPalette[10 + ((index - 10 + moves) % 5)] ?? 0 : colour));
const rgb = (colour: number): readonly number[] => [colour >> 8, (colour >> 4) & 7, colour & 7];

/** Two colours, for every other pixel, that look like this together. */
const pairFor = (wanted: readonly number[]): readonly [number, number] => {
  const usable = [0, 2, 3, 4, 5, 6, 7, 8, 9, 15];
  const all = usable.flatMap((one) => usable.filter((other) => other >= one).map((other) => {
    const [a, b] = [rgb(landPalette[one] ?? 0), rgb(landPalette[other] ?? 0)];
    const error = wanted.reduce((sum, value, part) => sum + (((a[part] ?? 0) + (b[part] ?? 0)) / 2 - value) ** 2, 0);
    const contrast = a.reduce((sum, value, part) => sum + (value - (b[part] ?? 0)) ** 2, 0);
    return { pair: [one, other] as const, error: error + contrast * 0.06 };
  }));
  return all.reduce((best, next) => (next.error < best.error ? next : best)).pair;
};
/** What a kind of place looks like from so far away: into the dark, and the lava only glows. */
export const looks: readonly (readonly (readonly [number, number])[])[] = bands.map((_, band) => {
  const near = [1, 0.7, 0.35][band] ?? 0;
  return Array.from({ length: kinds }, (_unused, kind): readonly [number, number] => {
    if (kind === 0) return [skyColour, skyColour];
    if (kind < crusted) return [9 + kind, 9 + kind];
    if (kind === crusted) return pairFor([1.4 * near + 0.6, 0.2 * near, 0]);
    const [light, glow] = kind < lit ? [(kind - rock) / 6, 0] : kind === lit + 6 ? [0.5, 1] : [(kind - lit) % 2 === 0 ? 0.25 : 0.65, 0.3 + 0.22 * Math.floor((kind - lit) / 2)];
    const cool = light * near;
    const warm = glow * (0.35 + 0.65 * near);
    return pairFor([3.1 * cool + 4.2 * warm * (0.45 + 0.55 * light), 2.0 * cool + 1.5 * warm * warm, 3.9 * cool * (1 - 0.5 * warm)]);
  });
});

/** Where the eye is in a picture: its place in the map, and the ray in the middle of the picture. */
export type Eye = { readonly row: number; readonly x: number; readonly ray: number };
export const eyeAt = (picture: number): Eye => {
  const row = picture % land.length;
  const here = riverAt(row);
  const ahead = riverAt(row + 34) - here;
  return { row, x: here + ((ahead * 5) >> 4), ray: limited((ahead * 5) >> 1, -rays / 6, rays / 6) };
};

/** Words in the map from the eye to where a ray is after a step. */
export const reachAt = (ray: number, step: number): number => {
  // 190/256 of an index of the sine for each ray.
  const angle = (ray - rays / 2) * 190;
  const fine = (index: number): number => sineAt(index) + (((sineAt(index + 1) - sineAt(index)) * (angle & 255)) >> 8);
  const [across, along] = [fine(angle >> 8), fine((angle >> 8) + 256)];
  const away = distances[step] ?? 0;
  // Half a unit across for each unit ahead. Rounded to the nearest place.
  return ((along * 1024 * away + 2 ** 23) >> 24) * land.width + ((across * 8 * away + 2 ** 15) >> 16);
};
/** The row in which something that high is seen from so far. */
export const rowAt = (height: number, step: number): number => {
  const steep = Math.floor((view.high * 65536) / view.units / (distances[step] ?? 1));
  return limited(view.horizon - (((height - view.eye) * steep) >> 16), 0, view.rows);
};

/** Spans of a column from the bottom up: the row in which each begins, and its two colours. */
type Span = { readonly row: number; readonly pair: readonly [number, number] };
export const columnAt = (map: readonly Place[], eye: Eye, column: number): readonly Span[] => {
  const base = eye.row * land.width + eye.x;
  const rayOf = (which: number): number => rays / 2 + eye.ray + which * 4 - 158;
  let row: number = view.rows;
  return distances.flatMap((_, step): readonly Span[] => {
    const ray = step < shared ? rayOf(column & ~1) + 2 : rayOf(column);
    const place = map[(base + reachAt(ray, step)) % (land.width * land.length)] ?? { height: 0, kind: 0 };
    const next = rowAt(place.height, step);
    if (next >= row) return [];
    row = next;
    return [{ row, pair: looks[bandAt(step)]?.[place.kind] ?? [0, 0] }];
  });
};

/** The sky has another colour every 4 lines. The land begins above the end of the last one everywhere. */
export const skyBands = 16;
export const skyAt = (line: number): number =>
  [0x000, 0x000, 0x100, 0x100, 0x200, 0x200, 0x300, 0x300, 0x400, 0x410, 0x510, 0x520, 0x620, 0x630, 0x740, 0x740][Math.floor(line / 4)] ?? 0;

/** The picture, as colours of 320 x 200 pixels. */
export const landPicture = (map: readonly Place[], picture: number): Uint8Array => {
  const pixels = new Uint8Array(320 * 200).fill(skyColour, 320 * view.top, 320 * (view.top + 2 * view.rows));
  const eye = eyeAt(picture);
  const all = Array.from({ length: view.columns }, (_, column) => columnAt(map, eye, column));
  all.forEach((spans, column) => {
    let row: number = view.rows;
    spans.forEach((span) => {
      for (let y = 2 * span.row; y < 2 * row; y += 1) {
        for (let x = 0; x < 4; x += 1) pixels[(view.top + y) * 320 + column * 4 + x] = span.pair[x % 2] ?? 0;
      }
      row = span.row;
    });
  });
  return pixels;
};

const planes = (pair: readonly [number, number], mask: number): number => {
  // Four pixels are a, b, a, b, and the byte has them twice.
  const byteOf = (plane: number): number =>
    ((((pair[0] >> plane) & 1) * 0xaa) | (((pair[1] >> plane) & 1) * 0x55)) & mask;
  return ((byteOf(0) << 24) | (byteOf(1) << 16) | (byteOf(2) << 8) | byteOf(3)) | 0;
};
const allLooks = looks.flat();
/** For each look of the left column 512 bytes, of which the first 256 have 4 for each look of the right one. */
export const landPatterns = (): Buffer =>
  encodeTable({
    entry: 'long',
    length: allLooks.length * 128,
    valueAt: (index) => {
      const [left, right] = [allLooks[Math.floor(index / 128)], allLooks[index % 128]];
      return left === undefined || right === undefined ? 0 : planes(left, 0xf0) | planes(right, 0x0f);
    },
  });
/**
 * For each ray the way from the eye to the first step, and from there from one step to the next. For the first step
 * after those that two columns share it is from the eye again.
 */
export const landRays = (): Buffer =>
  encodeTable({
    entry: 'word',
    length: rays * distances.length,
    valueAt: (index) => {
      const [ray, step] = [Math.floor(index / distances.length), index % distances.length];
      return 2 * (reachAt(ray, step) - (step === 0 || step === shared ? 0 : reachAt(ray, step - 1)));
    },
  });
/** Where src/effects/land.s notes what changes in which row. A word is enough for an address up to $7FFF. */
export const landChanges = 0x1000;
/** For each step and row the height, and what is there, that is just not seen above it. */
export const landLimits = (): Buffer =>
  encodeTable({
    entry: 'word',
    length: distances.length * (view.rows + 1),
    valueAt: (index) => {
      const [step, row] = [Math.floor(index / (view.rows + 1)), index % (view.rows + 1)];
      return Array.from({ length: 128 }, (_, height) => height).filter((height) => rowAt(height, step) >= row).length * 256 - 1;
    },
  });
/** For each height, 256 bytes apart, and step: the row in which that is seen, as its place in the changes. */
export const landRows = (): Buffer =>
  encodeTable({
    entry: 'word',
    length: 128 * 128,
    valueAt: (index) => (index % 128 < distances.length ? landChanges + 2 * rowAt(Math.floor(index / 128), index % 128) : 0),
  });
/** The height in the upper byte, and twice the kind in the lower one. */
export const encodeLand = (): Buffer => {
  const map = landMap();
  return encodeTable({ entry: 'word', length: map.length, valueAt: (index) => (map[index]?.height ?? 0) * 256 + (map[index]?.kind ?? 0) * 2 });
};

// What the program does not work out: src/effects/land.s and land_data.s.

const bytes = (values: readonly number[]): Buffer =>
  encodeTable({ entry: 'byte', length: values.length + (values.length % 2), valueAt: (index) => values[index] ?? 0 });
const words = (values: readonly number[]): Buffer =>
  encodeTable({ entry: 'word', length: values.length, valueAt: (index) => values[index] ?? 0 });

/** The palette; the lava's colours twice, so that five of them can be taken from each; the sky's, black below it, and the end. */
export const landColours = (): Buffer =>
  words([
    ...landPalette,
    ...Array.from({ length: 10 }, (_, index) => landPalette[10 + (index % 5)] ?? 0),
    ...Array.from({ length: skyBands }, (_, band) => skyAt(4 * band)),
    0, 0,
  ]);
/** For each look its two colours. */
export const landLooks = (): Buffer => Buffer.from([...allLooks.map(([one, other]) => one * 16 + other), 0]);
export const landDistances = (): Buffer => bytes(distances);
/** For each step from the river 8 times how much the lava shines there. */
export const landGlows = (): Buffer => bytes(glows.map((glow) => 8 * glow));
/** For each of that, and each light, twice the kind. */
export const landMaterials = (): Buffer =>
  bytes(Array.from({ length: 9 * 8 }, (_, index) => 2 * kindOf(Math.floor(index / 8), index % 8)));
/** Where the waves of the lava are: a word for each column of the river, a byte for each of 32 rows, all times 2. */
export const landWaves = (): Buffer =>
  Buffer.concat([
    words(Array.from({ length: riverWidth }, (_, column) => 2 * waves.column(column))),
    bytes(Array.from({ length: 32 }, (_, row) => 2 * waves.row(row))),
  ]);
