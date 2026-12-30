/**
 * The landscape of src/experiments/land_test.s: its map, its tables, and a model of the program with the same whole
 * numbers. For each column of the picture the program walks away from the eye over a map of heights, and draws what
 * is higher than all that was there before. Pure.
 */

import { encodeTable } from './tables.ts';

/** The map: a word for each place, the height and what is there. It repeats itself in both directions. */
export const land = { width: 256, length: 256, beyond: 128 } as const;
/** The picture: blocks of 4 pixels by 2 lines. The horizon is in row `horizon`. A height of `units` is as much as a step ahead. */
export const view = { columns: 80, rows: 60, horizon: 22, top: 40, wide: 220, high: 50, eye: 58, units: 3 } as const;
/** How far away the program looks. The further, the longer its steps. */
export const distances: readonly number[] = [
  ...Array.from({ length: 6 }, (_, step) => 21 + 2 * step),
  ...Array.from({ length: 10 }, (_, step) => 33 + 2 * step),
  ...Array.from({ length: 9 }, (_, step) => 54 + 6 * step),
];
/** For so many steps two columns look the same way: there a place in the map is wider than a column. */
export const shared = 6;
/** The steps from which it looks darker. */
export const bands = [0, 8, 16] as const;
const bandAt = (step: number): number => bands.filter((first) => first <= step).length - 1;

/** Rays that the eye can look along, one for each pixel, so that it can turn smoothly. */
export const rays = 320 + 160;

const mix = (from: number, to: number, part: number): number => from + (to - from) * part;
const smooth = (part: number): number => { const p = Math.min(1, Math.max(0, part)); return p * p * (3 - 2 * p); };
const hash = (x: number, y: number, seed: number): number => {
  const a = Math.imul(x * 374761393 + y * 668265263 + seed * 1442695041, 1274126177);
  return (((a ^ (a >>> 13)) >>> 0) % 4096) / 4096;
};
/** Noise with hills that wide, which repeats as the map does. */
const noise = (x: number, y: number, wide: number, long: number, seed: number): number => {
  const [cx, cy] = [Math.floor(x / wide), Math.floor(y / long)];
  const [px, py] = [smooth(x / wide - cx), smooth(y / long - cy)];
  const at = (ix: number, iy: number): number => hash(ix % (land.width / wide), iy % (land.length / long), seed);
  return mix(mix(at(cx, cy), at(cx + 1, cy), px), mix(at(cx, cy + 1), at(cx + 1, cy + 1), px), py);
};

/** The middle of the river. */
export const riverAt = (row: number): number => {
  const turn = (2 * Math.PI * row) / land.length;
  return 128 + 34 * Math.sin(turn) + 14 * Math.sin(3 * turn + 1);
};
const wrap = (value: number, size: number): number => ((value % size) + size) % size;

/**
 * What a place is made of. 0 is the sky, which is not in the map; then 5 of lava, its crust, and 14 kinds of rock:
 * 7 by their light, and 7 that the lava shines on. With three distances that is 63 looks. There must not be more than
 * 64: then the place of two of them in landPatterns fits in 16 bits with a sign.
 */
export const kinds = 21;
const [lava, crusted, rock, lit] = [1, 6, 7, 14] as const;
type Place = { readonly height: number; readonly kind: number };

const groundAt = (x: number, y: number): { readonly height: number; readonly shore: number } => {
  const away = Math.abs(wrap(x - riverAt(y) + 128, 256) - 128);
  const shore = away - 11 - 7 * noise(x, y, 16, 16, 1);
  const ridge = 1 - Math.abs(2 * noise(x, y, 64, 32, 2) - 1);
  const small = 1 - Math.abs(2 * noise(x, y, 16, 8, 3) - 1);
  const tiny = noise(x, y, 8, 4, 4);
  const mountain = 14 + 74 * ridge * ridge + 30 * small * ridge + 8 * tiny;
  return { height: shore <= 0 ? 0 : 2 + smooth(shore / 52) * mountain + 4 * tiny * smooth(shore / 8), shore };
};
export const landMap = (): readonly Place[] => {
  const grounds = Array.from({ length: land.width * land.length }, (_, at) => groundAt(at % land.width, Math.floor(at / land.width)));
  const heightAt = (x: number, y: number): number => grounds[wrap(y, land.length) * land.width + wrap(x, land.width)]?.height ?? 0;
  return grounds.map(({ height, shore }, at) => {
    const [x, y] = [at % land.width, Math.floor(at / land.width)];
    if (shore <= 0) {
      const crust = noise(x, y, 8, 8, 5) + 0.5 * noise(x, y, 4, 4, 6);
      const phase = Math.floor(5 * (y / 8 + noise(x, y, 16, 16, 7) * 2)) % 5;
      return { height: 0, kind: crust > 1.02 ? crusted : lava + phase };
    }
    const slope = heightAt(x - 2, y) - heightAt(x + 2, y) + 0.6 * (heightAt(x, y + 2) - heightAt(x, y - 1));
    const light = 2.2 + slope * 0.16 + height * 0.025;
    const glow = 5.6 * Math.exp(-shore / 11) + 1.2 * noise(x, y, 8, 8, 9) - 0.6;
    const level = (value: number, most: number): number => Math.min(most, Math.max(0, Math.round(value)));
    const kind = glow < 0.75 ? rock + level(light, 6) : glow > 4 ? lit + 6 : lit + 2 * level(glow - 1.25, 2) + (light > 2.6 ? 1 : 0);
    return { height: Math.min(127, Math.round(height)), kind };
  });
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
  const row = wrap(picture, land.length);
  const [here, there] = [riverAt(row), riverAt(row + 34)];
  const x = Math.round(mix(here, there, 0.3));
  // Half a unit across for each unit ahead.
  const angle = Math.atan2((there - here) * 0.5, 34);
  return { row, x: wrap(x, land.width), ray: Math.round(Math.min(80, Math.max(-80, angle * view.wide * 0.8))) };
};

/** Words in the map from the eye to where a ray is after a step. */
export const reachAt = (ray: number, step: number): number => {
  const angle = (ray - rays / 2) / view.wide;
  const away = distances[step] ?? 0;
  return Math.round(away * Math.cos(angle)) * land.width + Math.round(2 * away * Math.sin(angle));
};
/** The row in which something that high is seen from so far. */
export const rowAt = (height: number, step: number): number =>
  Math.min(view.rows, Math.max(0, view.horizon - Math.floor(((height - view.eye) * view.high) / (view.units * (distances[step] ?? 1)))));

/** Spans of a column from the bottom up: the row in which each begins, and its two colours. */
type Span = { readonly row: number; readonly pair: readonly [number, number] };
export const columnAt = (map: readonly Place[], eye: Eye, column: number): readonly Span[] => {
  const base = eye.row * land.width + eye.x;
  const rayOf = (which: number): number => rays / 2 + eye.ray + which * 4 - 158;
  let row: number = view.rows;
  return distances.flatMap((_, step): readonly Span[] => {
    const ray = step < shared ? rayOf(column & ~1) + 2 : rayOf(column);
    const place = map[wrap(base + reachAt(ray, step), land.width * land.length)] ?? { height: 0, kind: 0 };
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
/** Where src/experiments/land_test.s notes what changes in which row. A word is enough for an address up to $7FFF. */
export const landChanges = 0x3000;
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
/** For each picture 8 bytes: a long with the eye's place in the map, a word with the ray at the left edge, and nothing. */
export const landEyes = (): Buffer => {
  const eyes = Array.from({ length: land.length }, (_, picture) => eyeAt(picture));
  const words = eyes.flatMap(({ row, x, ray }) => {
    const place = 2 * (row * land.width + x);
    return [place >> 16, ((place & 0xffff) << 16) >> 16, (rays / 2 + ray - 158) * 2 * distances.length, 0];
  });
  return encodeTable({ entry: 'word', length: words.length, valueAt: (index) => words[index] ?? 0 });
};
/** The sky's colours, black for what is below, and the end. */
export const landSky = (): Buffer =>
  encodeTable({ entry: 'word', length: skyBands + 2, valueAt: (index) => (index < skyBands ? skyAt(4 * index) : index === skyBands ? 0 : -1) });
/** The palette, and the lava's colours twice, so that five of them can be taken from each. */
export const landColours = (): Buffer => encodeTable({ entry: 'word', length: 26, valueAt: (index) => landPalette[index < 16 ? index : 10 + ((index - 16) % 5)] ?? 0 });
