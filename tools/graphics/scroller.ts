/** The data of src/effects/title.s: its text as a picture, and its wave. Pure. */

import { allOpen, lineBytes } from './overscan.ts';
import { polish } from './ribbon.ts';
import { encodeTable } from './tables.ts';
import { scarlet, letter, uncials } from './uncial.ts';

/** A strip of text is this high. It is stored in columns of 8 pixels. */
export const stripHeight = 32;
const columnPixels = 8;
/** Of the 52 on the screen, as many are empty before the text begins: it is there when the title is. */
const emptyColumns = 41;
/** And behind it as many as the title's time needs: the text's last words are there when it ends. */
const endColumns = 76;
const scale = 0.4;
const margin = 6;

export const scrollText =
  'BACK FROM THE GRAVE AFTER ALMOST FORTY YEARS... THE SPIRITS OF DOOM HAUNT YOUR ATARI ST ONCE MORE! ' +
  ' * *   TURN THE VOLUME UP: ENJOY THE LOVELY NOISES.   ABANDON ALL HOPE...';

type Glyph = { readonly width: number; readonly pixels: Int8Array | undefined };

const glyph = (character: string): Glyph => {
  const uncial = uncials[character];
  if (uncial === undefined) return { width: 14, pixels: undefined };
  const width = Math.ceil(uncial.width * scale) + 2 * margin;
  return {
    width,
    pixels: polish(letter(character, { left: margin, top: 3, scaleX: scale, scaleY: scale }), {
      width, height: stripHeight, ramp: scarlet, outline: 0, edge: 1.35, bands: 47 * scale,
    }),
  };
};

/** Pixels from one letter to the next, beyond its own width. */
const gap = 3;

/**
 * Most of an empty screen, the text and a part of an empty screen. Column by column, each line of a
 * column four bytes, one per plane.
 */
export const encodeStrip = (text: string): Buffer => {
  const glyphs = [...text].map(glyph);
  const pitch = ({ width, pixels }: Glyph): number =>
    pixels === undefined ? width : width - 2 * margin + gap;
  const before = columnPixels * emptyColumns;
  const { placed, end } = glyphs.reduce<{ placed: readonly (Glyph & { left: number })[]; end: number }>(
    (line, each) => ({
      placed: [...line.placed, { ...each, left: line.end - margin }],
      end: line.end + pitch(each),
    }),
    { placed: [], end: before },
  );
  const columns = Math.ceil(end / columnPixels) + endColumns;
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

/**
 * For the text 4 pixels further to the left each column is made from two that are beside each other. For
 * every place in the strip the number of its pair. They are numbered as they come. The last one is
 * beside an empty column.
 */
export const stripPairs = (order: Buffer): { readonly different: number; readonly order: Buffer } => {
  const numbers = Array.from({ length: order.length / 2 }, (_, index) => order.readUInt16BE(2 * index));
  const beside = numbers.map((left, index) => (left << 16) | (numbers[index + 1] ?? 0));
  const different = [...new Set(beside)];
  const places = new Map(different.map((pair, index) => [pair, index] as const));
  return {
    different: different.length,
    order: encodeTable({ entry: 'word', length: beside.length, valueAt: (index) => places.get(beside[index] ?? 0) ?? 0 }),
  };
};

/** The columns of a strip, each once, and for every place in the strip the number of its column. */
export const stripColumns = (strip: Buffer): { readonly columns: Buffer; readonly order: Buffer } => {
  const size = stripHeight * 4;
  const all = Array.from({ length: strip.length / size }, (_, index) => strip.subarray(index * size, (index + 1) * size));
  const numbers = new Map([...new Set(all.map((column) => column.toString('latin1')))].map((key, index) => [key, index] as const));
  return {
    columns: Buffer.concat([...numbers.keys()].map((key) => Buffer.from(key, 'latin1'))),
    order: encodeTable({ entry: 'word', length: all.length, valueAt: (index) => numbers.get(all[index]?.toString('latin1') ?? '') ?? 0 }),
  };
};

/** How far down the text is, in lines of a screen with open borders. */
export const scrollWave = (): Buffer =>
  encodeTable({
    entry: 'word',
    length: 256,
    valueAt: (index) => lineBytes(allOpen) * Math.round(6 + 6 * Math.sin((2 * Math.PI * index) / 256)),
  });
