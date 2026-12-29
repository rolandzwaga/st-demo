/** The data of src/effects/stars.s: the ways of the stars, the credits and their font. Pure. */

import { allOpen, lineBytes, normal } from './overscan.ts';
import { encodeTable } from './tables.ts';
import { fontOrder, fontSheet, scarlet, smallFont } from './uncial.ts';

/** Different ways of stars, in one quarter of the screen; the others mirror them. */
export const ways = 64;
/** Frames a star takes from the middle to the edge. */
export const steps = 128;
export const starsOnWay = 8;
/** After as many frames each star is where the one before it on its way was. */
export const pictures = steps / starsOnWay;
/** Pixels and lines from the middle of a screen with open borders to its edge. */
export const quarter = { width: 206, height: 136 } as const;

/** Numbers from 0 to 1 that look random and are always the same. */
const scatter = (index: number): number => {
  const value = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
};

/** For every step of a way, how far right of the middle and how far below it. */
export const starWays = (): Buffer =>
  Buffer.from(
    Array.from({ length: ways * steps }, (_, index) => {
      const [way, step] = [Math.floor(index / steps), index % steps];
      const angle = ((way + scatter(way)) / ways) * (Math.PI / 2);
      const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
      const edge = Math.min((quarter.width - 1) / Math.max(dx, 1e-6), (quarter.height - 1) / Math.max(dy, 1e-6));
      // As seen when it comes nearer at a constant speed.
      const slowness = 0.012 * Math.exp(2.4 * scatter(way + 100));
      const radius = edge / (1 + (steps - 1 - step) * slowness);
      return [Math.round(dx * radius), Math.round(dy * radius)];
    }).flat(),
  );

/** Where src/effects/stars.s has a star `right` of the middle of its picture and `down`, in a capture. */
export const middle = { x: 206, y: 137 } as const;
export const starCount = ways * 4 * starsOnWay;

export type Star = { readonly x: number; readonly y: number; readonly isBright: boolean };

/** All stars in a frame, in the order of the lists; they repeat every 16 frames, but for which is which. */
export const starsAt = (frame: number): readonly Star[] => {
  const table = starWays();
  return Array.from({ length: starCount }, (_, index) => {
    const own = Math.floor(index / starsOnWay);
    const [way, mirror] = [Math.floor(own / 4), own % 4];
    const step = (37 * own + (frame % pictures) + (index % starsOnWay) * pictures) % steps;
    const [right = 0, down = 0] = table.subarray((way * steps + step) * 2);
    return {
      x: mirror === 0 || mirror === 3 ? middle.x + right : middle.x - 1 - right,
      y: mirror < 2 ? middle.y + down : middle.y - 1 - down,
      isBright: step >= steps / 2,
    };
  });
};

export const columns = 20;
const rows = 6;
const firstLine = 30;
const lineStep = 24;

/** Six lines of up to 20 characters each. */
export const credits: readonly (readonly string[])[] = [
  ['* SPIRITS OF DOOM *', 'CODE, MUSIC & PIXELS', 'BY MAN AND MACHINE', '', 'OUR SCROLL TEXT BOWS', 'TO * TANIS * OF TCB'],
  ['HELLISH GREETINGS TO', 'TCB * TEX * ULM', 'DELTA FORCE', 'ST CONNEXION', 'LEVEL 16', 'AND ALL THE UNDEAD'],
  ['2048 STARS', '50 TIMES A SECOND', 'ON 8 MHZ', '', 'NOW HOLD ON', 'TO YOUR SOUL!'],
];

/**
 * For each page an entry per character, two words: its place on a screen with open borders,
 * in the third plane, halved to fit in a word, and that of its picture in the font. A negative word ends the page. Each page
 * takes the same room.
 */
export const charactersPerPage = 80;
export const encodeCredits = (pages: readonly (readonly string[])[]): Buffer => {
  const words = pages.flatMap((lines) => {
    if (lines.length > rows) throw new Error(`a page of ${lines.length} lines`);
    const entries = lines.flatMap((text, row) => {
      if (text.length > columns) throw new Error(`"${text}" is longer than ${columns} characters`);
      const left = Math.floor((columns - text.length) / 2);
      return [...text].flatMap((character, index) => {
        if (character === ' ') return [];
        const at = fontOrder.indexOf(character);
        if (at < 0) throw new Error(`the font has no "${character}"`);
        const line = normal.top + firstLine + row * lineStep;
        // The first line has 160 bytes. The others begin 48 pixels before the ordinary screen.
        const place = 160 + (line - 1) * lineBytes(allOpen) + 24 + (left + index) * 8 + 4;
        return [place / 2, at * 64];
      });
    });
    if (entries.length / 2 >= charactersPerPage) throw new Error(`a page of ${entries.length / 2} characters`);
    return [...entries, ...Array<number>(charactersPerPage * 2 - entries.length).fill(-1)];
  });
  return encodeTable({ entry: 'word', length: words.length, valueAt: (index) => words[index] ?? -1 });
};

/** The small font in three tones, 16 lines of two planes for each character. */
export const creditsFont = (): Buffer => {
  const sheet = fontSheet(smallFont);
  const tone = (colour: number): number =>
    colour === 0 ? 0 : colour === scarlet.at(-1) ? 3 : 1 + Math.floor(scarlet.findIndex((each) => each === colour) / 3);
  return Buffer.from(
    Array.from({ length: fontOrder.length * 16 }, (_, index) => {
      const [character, line] = [Math.floor(index / 16), index % 16];
      const start = line * sheet.width + character * 16;
      const tones = sheet.pixels.slice(start, start + 16).map(tone);
      return [0, 1].flatMap((plane) => {
        const word = tones.reduce((bits, value) => (bits << 1) | ((value >> plane) & 1), 0);
        return [word >> 8, word & 0xff];
      });
    }).flat(),
  );
};

/** Stars in planes 0 and 1, letters in 2 and 3, and those are in front. */
export const starColours: readonly number[] = [
  0x000, 0x325, 0x667, 0x777,
  ...Array<number>(4).fill(0x400),
  ...Array<number>(4).fill(0x610),
  ...Array<number>(4).fill(0x764),
];
