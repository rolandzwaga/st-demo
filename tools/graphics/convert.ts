/**
 * Turns an RGB image into 16 colours the ST can show (docs/graphics.md). Pure, and
 * the same input always gives the same output.
 */

import type { Frame } from '../frames/frame.ts';
import { lowRes } from './planar.ts';
import type { Indexed } from './planar.ts';

export const dithers = ['none', 'ordered', 'floyd-steinberg'] as const;
export type Dither = (typeof dithers)[number];

export type ConvertOptions = {
  readonly dither: Dither;
  /** How many colours to choose, 2 to 16. */
  readonly colours: number;
  /** Colours to use instead of choosing any, as $0RGB. */
  readonly palette?: readonly number[];
};

export type Converted = {
  readonly picture: Indexed;
  /** 16 colours as $0RGB. Chosen ones go from dark to light, so 0, the border, is the darkest. */
  readonly palette: readonly number[];
  /** Root mean square difference with the source per component, on a scale of 0 to 255. */
  readonly error: number;
};

type Rgb = readonly [number, number, number];
type Weighted = { readonly colour: Rgb; readonly weight: number };

const levels = 7;
const axes = [0, 1, 2] as const;

const nearestLevel = (component: number): number =>
  Math.max(0, Math.min(levels, Math.round((component * levels) / 255)));

/** The ST colour nearest to 8-bit components. */
export const toStColour = ([red, green, blue]: Rgb): number =>
  (nearestLevel(red) << 8) | (nearestLevel(green) << 4) | nearestLevel(blue);

export const fromStColour = (colour: number): Rgb => [
  (((colour >> 8) & 7) * 255) / levels,
  (((colour >> 4) & 7) * 255) / levels,
  ((colour & 7) * 255) / levels,
];

const distance = (a: Rgb, b: Rgb): number =>
  (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

const nearestIndex = (colour: Rgb, palette: readonly Rgb[]): number =>
  palette.reduce(
    (best, candidate, index) =>
      distance(colour, candidate) < distance(colour, palette[best] ?? candidate) ? index : best,
    0,
  );

const pixelsOf = ({ rgb }: Frame): readonly Rgb[] =>
  Array.from({ length: rgb.length / 3 }, (_, index): Rgb => [
    rgb[index * 3] ?? 0,
    rgb[index * 3 + 1] ?? 0,
    rgb[index * 3 + 2] ?? 0,
  ]);

const histogram = (pixels: readonly Rgb[]): readonly Weighted[] => {
  const counts = new Map<number, number>();
  pixels.forEach(([red, green, blue]) => {
    const key = (red << 16) | (green << 8) | blue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  return [...counts]
    .toSorted(([a], [b]) => a - b)
    .map(([key, weight]) => ({ colour: [key >> 16, (key >> 8) & 0xff, key & 0xff], weight }));
};

const totalWeight = (box: readonly Weighted[]): number =>
  box.reduce((total, { weight }) => total + weight, 0);

const meanOf = (box: readonly Weighted[]): Rgb => {
  const total = totalWeight(box);
  const along = (axis: 0 | 1 | 2): number =>
    box.reduce((sum, { colour, weight }) => sum + colour[axis] * weight, 0) / total;
  return [along(0), along(1), along(2)];
};

type Spread = { readonly axis: 0 | 1 | 2; readonly middle: number; readonly amount: number };

/** The component a box differs in most, and by how much. */
const spreadOf = (box: readonly Weighted[]): Spread => {
  const mean = meanOf(box);
  const spreads = axes.map((axis): Spread => ({
    axis,
    middle: mean[axis],
    amount: box.reduce(
      (sum, { colour, weight }) => sum + (colour[axis] - mean[axis]) ** 2 * weight,
      0,
    ),
  }));
  return spreads.reduce((most, spread) => (spread.amount > most.amount ? spread : most));
};

/** Splits the box with the greatest spread, until there are enough or nothing differs. */
const split = (
  boxes: readonly (readonly Weighted[])[],
  wanted: number,
): readonly (readonly Weighted[])[] => {
  if (boxes.length >= wanted) return boxes;
  const spreads = boxes.map(spreadOf);
  const widest = spreads.reduce(
    (best, { amount }, index) => (amount > (spreads[best]?.amount ?? 0) ? index : best),
    0,
  );
  const box = boxes[widest] ?? [];
  const { axis, middle } = spreadOf(box);
  const low = box.filter(({ colour }) => colour[axis] <= middle);
  const high = box.filter(({ colour }) => colour[axis] > middle);
  if (low.length === 0 || high.length === 0) return boxes;
  return split([...boxes.filter((_, index) => index !== widest), low, high], wanted);
};

const brightness = (colour: number): number => {
  const [red, green, blue] = fromStColour(colour);
  return red * 0.299 + green * 0.587 + blue * 0.114;
};

/**
 * The colours that suit an image. The components are rounded to the ST's eight
 * levels first, so an image drawn in at most that many ST colours keeps them all.
 */
export const choosePalette = (image: Frame, colours: number): readonly number[] => {
  const rounded = histogram(pixelsOf(image).map((pixel) => fromStColour(toStColour(pixel))));
  const distinct = new Set(rounded.map(({ colour }) => toStColour(colour)));
  const chosen =
    distinct.size <= colours
      ? distinct
      : new Set(split([histogram(pixelsOf(image))], colours).map((box) => toStColour(meanOf(box))));
  return [...chosen].toSorted((a, b) => brightness(a) - brightness(b) || a - b);
};

/** The usual 4 x 4 pattern of thresholds, 0 to 15. */
const thresholds = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const;

const shifted = ([red, green, blue]: Rgb, by: Rgb): Rgb => [
  red + by[0],
  green + by[1],
  blue + by[2],
];

const orderedShift = (index: number, width: number): Rgb => {
  const [x, y] = [index % width, Math.floor(index / width)];
  const threshold = thresholds[(y % 4) * 4 + (x % 4)] ?? 0;
  const amount = ((threshold + 0.5) / 16 - 0.5) * (255 / levels);
  return [amount, amount, amount];
};

/** Hands the error of each pixel on to its neighbours to the right and below. */
const diffuse = (
  pixels: readonly Rgb[],
  width: number,
  palette: readonly Rgb[],
): readonly number[] => {
  const errors = new Float64Array(pixels.length * 3);
  return pixels.map((pixel, index) => {
    const wanted = shifted(pixel, [
      errors[index * 3] ?? 0,
      errors[index * 3 + 1] ?? 0,
      errors[index * 3 + 2] ?? 0,
    ]);
    const chosen = nearestIndex(wanted, palette);
    const shown = palette[chosen] ?? wanted;
    const x = index % width;
    const pass = (to: number, share: number): void =>
      axes.forEach((axis) => {
        const at = to * 3 + axis;
        if (at < errors.length) {
          errors[at] = (errors[at] ?? 0) + ((wanted[axis] - shown[axis]) * share) / 16;
        }
      });
    if (x + 1 < width) pass(index + 1, 7);
    if (x > 0) pass(index + width - 1, 3);
    pass(index + width, 5);
    if (x + 1 < width) pass(index + width + 1, 1);
    return chosen;
  });
};

export const convert = (image: Frame, options: ConvertOptions): Converted => {
  const { colours, dither } = options;
  if (!Number.isInteger(colours) || colours < 2 || colours > lowRes.colours) {
    throw new Error(`${colours} colours: it has to be 2 to ${lowRes.colours}`);
  }
  if (image.width % 16 !== 0) throw new Error(`width ${image.width} is not a multiple of 16`);
  const chosen = options.palette ?? choosePalette(image, colours);
  if (chosen.length === 0 || chosen.length > lowRes.colours) {
    throw new Error(`${chosen.length} colours in the palette, not 1 to ${lowRes.colours}`);
  }

  const palette = chosen.map(fromStColour);
  const pixels = pixelsOf(image);
  const indexes =
    dither === 'floyd-steinberg'
      ? diffuse(pixels, image.width, palette)
      : pixels.map((pixel, index) =>
          nearestIndex(
            dither === 'ordered' ? shifted(pixel, orderedShift(index, image.width)) : pixel,
            palette,
          ),
        );
  const squares = pixels.reduce(
    (total, pixel, index) => total + distance(pixel, palette[indexes[index] ?? 0] ?? pixel),
    0,
  );
  return {
    picture: { width: image.width, height: image.height, pixels: indexes },
    palette: Array.from({ length: lowRes.colours }, (_, index) => chosen[index] ?? 0),
    error: Math.sqrt(squares / (pixels.length * 3)),
  };
};
