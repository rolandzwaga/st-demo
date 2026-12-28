/** Captured frames as pixels: comparing them and showing where they differ. Pure. */

export type Frame = {
  readonly width: number;
  readonly height: number;
  /** Three bytes per pixel, line by line. */
  readonly rgb: Buffer;
};

export type Region = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

export type Comparison =
  | { readonly kind: 'same' }
  | { readonly kind: 'size' }
  | {
      readonly kind: 'different';
      readonly pixels: number;
      /** The smallest rectangle that contains every difference. */
      readonly bounds: Region;
    };

const channels = 3;

const pixelIndexes = (frame: Frame): readonly number[] =>
  Array.from({ length: frame.width * frame.height }, (_, index) => index);

const samePixel = (a: Frame, b: Frame, index: number): boolean => {
  const at = index * channels;
  return a.rgb.compare(b.rgb, at, at + channels, at, at + channels) === 0;
};

const sameSize = (a: Frame, b: Frame): boolean => a.width === b.width && a.height === b.height;

export const crop = (frame: Frame, { x, y, width, height }: Region): Frame => {
  if (x < 0 || y < 0 || width < 1 || height < 1) throw new Error('not a region');
  if (x + width > frame.width || y + height > frame.height) {
    throw new Error(`the region goes beyond the ${frame.width} x ${frame.height} frame`);
  }
  return {
    width,
    height,
    rgb: Buffer.concat(
      Array.from({ length: height }, (_, line) => {
        const start = ((y + line) * frame.width + x) * channels;
        return frame.rgb.subarray(start, start + width * channels);
      }),
    ),
  };
};

export const compareFrames = (expected: Frame, actual: Frame): Comparison => {
  if (!sameSize(expected, actual)) return { kind: 'size' };
  if (expected.rgb.equals(actual.rgb)) return { kind: 'same' };
  const different = pixelIndexes(expected).filter((index) => !samePixel(expected, actual, index));
  const range = (values: readonly number[]): readonly [number, number] =>
    values.reduce<readonly [number, number]>(
      ([low, high], value) => [Math.min(low, value), Math.max(high, value)],
      [Infinity, -Infinity],
    );
  const [left, right] = range(different.map((index) => index % expected.width));
  const [top, bottom] = range(different.map((index) => Math.floor(index / expected.width)));
  return {
    kind: 'different',
    pixels: different.length,
    bounds: { x: left, y: top, width: right - left + 1, height: bottom - top + 1 },
  };
};

const dimmed = (rgb: Buffer): readonly number[] => {
  const grey = Math.floor(rgb.reduce((sum, value) => sum + value, 0) / channels / 3);
  return [grey, grey, grey];
};

/** The expected frame in dark grey, with every pixel that differs in bright red. */
export const differenceFrame = (expected: Frame, actual: Frame): Frame => ({
  width: expected.width,
  height: expected.height,
  rgb: Buffer.from(
    pixelIndexes(expected).flatMap((index) =>
      sameSize(expected, actual) && samePixel(expected, actual, index)
        ? dimmed(expected.rgb.subarray(index * channels, (index + 1) * channels))
        : [255, 0, 0],
    ),
  ),
});
