/**
 * The text that falls on the plasma as a shadow, and how its lines bend: the data of
 * src/effects/plasma.s. A shadow has one plane, so a pixel of it is a bit. Pure.
 */

import { polish } from './ribbon.ts';
import { encodeTable } from './tables.ts';
import { letter, scarlet, uncials } from './uncial.ts';

export const shadowText = 'THE DEAD CAST LONG SHADOWS...  LOOK BEHIND YOU...  *';

/** Lines of the text, and the line of the monitor its first one is on. */
export const shadowRows = 68;
export const shadowTop = 103;
/** The words of a line that are drawn. The first 4 pixels cannot be seen. */
export const shadowWords = 26;
/** Pixels per frame. */
export const shadowSpeed = 3;

const scale = 0.94;
/** Room for the letters to sweep beyond their own width. */
const margin = 14;
const gap = 8;
const spaceWidth = 24;

/** A shadow is a little thicker than what casts it. */
const around = [-2, -1, 0, 1, 2].flatMap((x) =>
  [-1, 0, 1].filter((y) => Math.abs(x) + Math.abs(y) < 3).map((y) => [x, y] as const),
);

type Glyph = { readonly width: number; readonly covers: (x: number, y: number) => boolean };

const glyph = (character: string): Glyph => {
  const uncial = uncials[character];
  if (uncial === undefined) return { width: spaceWidth, covers: () => false };
  const width = Math.ceil(uncial.width * scale) + 2 * margin;
  const pixels = polish(letter(character, { left: margin, top: 4, scaleX: scale, scaleY: scale }), {
    width, height: shadowRows, ramp: scarlet, outline: 0, edge: 1.75, bands: 47 * scale,
  });
  const isThere = (x: number, y: number): boolean =>
    x >= 0 && x < width && y >= 0 && y < shadowRows && (pixels[y * width + x] ?? 0) > 0;
  return {
    width: width - 2 * margin + gap,
    covers: (x, y) => around.some(([dx, dy]) => isThere(x + margin + dx, y + dy)),
  };
};

/** How far the bends move a line, to either side of the middle, and how many are in 256 lines. */
const bend = { swing: 8, turns: 2 } as const;

/** How much further a line is, in pixels. It begins where the first wave of the plasma does. */
export const shadowBend = (): Buffer =>
  encodeTable({
    entry: 'word',
    length: 256 + shadowRows,
    valueAt: (index) => bend.swing * (1 + Math.sin((2 * Math.PI * bend.turns * index) / 256)),
  });

/** Bytes that are empty in front of the text: more than can be seen of a line, wherever it begins. */
const before = 56;

/** Everything about the text that does not change, worked out once. */
const drawn = (() => {
  const glyphs = [...shadowText].map(glyph);
  const lefts = glyphs.map((_, index) => glyphs.slice(0, index).reduce((sum, { width }) => sum + width, 0));
  const width = glyphs.reduce((sum, each) => sum + each.width, 0);
  const stride = before + 2 * Math.ceil((width + margin) / 16);
  // Whole blocks of 32 bytes, as plasma_init shifts it in those.
  const strip = Buffer.alloc(32 * Math.ceil((shadowRows * stride + before) / 32));
  glyphs.forEach(({ width: own, covers }, index) =>
    Array.from({ length: shadowRows * (own + 2 * margin) }, (_, at) => ({
      x: (at % (own + 2 * margin)) - margin,
      y: Math.floor(at / (own + 2 * margin)),
    }))
      .filter(({ x, y }) => covers(x, y))
      .forEach(({ x, y }) => {
        const place = before * 8 + (lefts[index] ?? 0) + x;
        const byte = y * stride + (place >> 3);
        strip[byte] = (strip[byte] ?? 0) | (0x80 >> (place & 7));
      }),
  );
  return { stride, strip };
})();

/** From one line of the text to the next. What is empty in front of one is also behind the one before. */
export const shadowStride = drawn.stride;
/** The first pixel of a line that is shown, at most: all of the text has gone by then. */
export const shadowLast = drawn.stride * 8;

/** The text, line by line. */
export const shadowStrip = (): Buffer => drawn.strip;

/** Whether a pixel of the monitor is in the shadow, for a text that has moved so far. */
export const isInShadow = (x: number, y: number, moved: number, wave: number): boolean => {
  const row = y - shadowTop;
  if (row < 0 || row >= shadowRows) return false;
  const place = x + 4 + moved + shadowBend().readInt16BE(2 * (wave + row));
  return (((drawn.strip[row * drawn.stride + (place >> 3)] ?? 0) >> (7 - (place & 7))) & 1) === 1;
};
