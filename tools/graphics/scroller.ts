/** The data of src/effects/title.s: its text as a picture, and its wave. Pure. */

import { gild } from './ribbon.ts';
import { encodeTable } from './tables.ts';
import { gold, letter, uncials } from './uncial.ts';

/** A strip of text is this high. It is stored in columns of 8 pixels. */
export const stripHeight = 32;
const columnPixels = 8;
const screenColumns = 40;
const scale = 0.4;
const margin = 6;

export const scrollText =
  'BACK FROM THE GRAVE AFTER ALMOST FORTY YEARS... THE SPIRITS OF DOOM HAUNT YOUR ATARI ST ONCE MORE! ' +
  ' * *   TURN THE VOLUME UP: THIS IS DUBSTEP, PLAYED BY THREE SQUARE WAVES.   ABANDON ALL HOPE...';

type Glyph = { readonly width: number; readonly pixels: Int8Array | undefined };

const glyph = (character: string): Glyph => {
  const uncial = uncials[character];
  if (uncial === undefined) return { width: 14, pixels: undefined };
  const width = Math.ceil(uncial.width * scale) + 2 * margin;
  return {
    width,
    pixels: gild(letter(character, { left: margin, top: 3, scaleX: scale, scaleY: scale }), {
      width, height: stripHeight, ramp: gold, outline: 0, edge: 1.35, bands: 47 * scale,
    }),
  };
};

/** Pixels from one letter to the next, beyond its own width. */
const gap = 3;

/**
 * An empty screen, the text and another empty screen. Column by column, each line of a
 * column four bytes, one per plane.
 */
export const encodeStrip = (text: string): Buffer => {
  const glyphs = [...text].map(glyph);
  const pitch = ({ width, pixels }: Glyph): number =>
    pixels === undefined ? width : width - 2 * margin + gap;
  const before = columnPixels * (screenColumns + 1);
  const { placed, end } = glyphs.reduce<{ placed: readonly (Glyph & { left: number })[]; end: number }>(
    (line, each) => ({
      placed: [...line.placed, { ...each, left: line.end - margin }],
      end: line.end + pitch(each),
    }),
    { placed: [], end: before },
  );
  const columns = Math.ceil(end / columnPixels) + screenColumns + 2;
  const strip = Buffer.alloc(columns * stripHeight * 4);
  placed.forEach(({ left, width, pixels }) =>
    pixels?.forEach((colour, index) => {
      if (colour <= 0) return;
      const [x, y] = [left + (index % width), Math.floor(index / width)];
      const at = (Math.floor(x / columnPixels) * stripHeight + y) * 4;
      [0, 1, 2, 3].forEach((plane) => {
        strip[at + plane] = (strip[at + plane] ?? 0) | (((colour >> plane) & 1) << (7 - (x % columnPixels)));
      });
    }),
  );
  return strip;
};

/** How far down the text is, in lines of 160 bytes. */
export const scrollWave = (): Buffer =>
  encodeTable({
    entry: 'word',
    length: 256,
    valueAt: (index) => 160 * Math.round(6 + 6 * Math.sin((2 * Math.PI * index) / 256)),
  });
