/**
 * The ST's low-resolution screen format, and its colours.
 *
 * A line of 320 pixels is 20 groups of 16. A group is four words, one per
 * plane, plane 0 first; the leftmost pixel is the highest bit of each word.
 * The planes are interleaved word by word: there is no such thing as a
 * contiguous plane. (Research notes, section 4.2.)
 */

export const lowRes = { width: 320, height: 200, planes: 4, colours: 16, bytes: 32_000 } as const;

const groupPixels = 16;

/** One colour index, 0 to 15, per pixel, line by line. */
export type Indexed = {
  readonly width: number;
  readonly height: number;
  readonly pixels: readonly number[];
};

export const drawIndexed = (
  width: number,
  height: number,
  colourAt: (x: number, y: number) => number,
): Indexed => ({
  width,
  height,
  pixels: Array.from({ length: width * height }, (_, index) =>
    colourAt(index % width, Math.floor(index / width)),
  ),
});

const planeWord = (group: readonly number[], plane: number): number =>
  group.reduce((word, colour) => (word << 1) | ((colour >> plane) & 1), 0);

export const toPlanar = ({ width, height, pixels }: Indexed): Buffer => {
  if (width % groupPixels !== 0) throw new Error(`width ${width} is not a multiple of 16`);
  if (pixels.length !== width * height) {
    throw new Error(`${pixels.length} pixels do not make ${width} x ${height}`);
  }
  const wrong = pixels.find((colour) => !Number.isInteger(colour) || colour < 0 || colour > 15);
  if (wrong !== undefined) throw new Error(`${wrong} is not a colour index from 0 to 15`);

  return Buffer.from(
    Array.from({ length: pixels.length / groupPixels }, (_, index) => {
      const group = pixels.slice(index * groupPixels, (index + 1) * groupPixels);
      return Array.from({ length: lowRes.planes }, (_, plane) => planeWord(group, plane)).flatMap(
        (word) => [word >> 8, word & 0xff],
      );
    }).flat(),
  );
};

/** Colours as the palette registers take them: $0RGB, 3 bits per component. */
export const toColourWords = (colours: readonly number[]): Buffer => {
  const wrong = colours.find((colour) => (colour & ~0x777) !== 0);
  if (wrong !== undefined) throw new Error(`$${wrong.toString(16)} is not an ST colour`);
  return Buffer.from(colours.flatMap((colour) => [colour >> 8, colour & 0xff]));
};

/** The same for a whole palette, which has 16 of them. */
export const toPaletteWords = (colours: readonly number[]): Buffer => {
  if (colours.length !== lowRes.colours) throw new Error(`${colours.length} colours, not 16`);
  return toColourWords(colours);
};
