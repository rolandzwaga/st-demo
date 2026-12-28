/**
 * The letters of Spirits of Doom: uncials of twisted gold ribbon (ribbon.ts), for the logo
 * and for the fonts, and the colours of both. Pure.
 */

import { lowRes } from './planar.ts';
import type { Indexed } from './planar.ts';
import { gild, knots, ribbon } from './ribbon.ts';
import type { Ribbon } from './ribbon.ts';

export const goldPalette: readonly number[] = [
  0x000, 0x002, 0x113, 0x224, 0x335, 0x446, 0x557, 0x777,
  0x310, 0x420, 0x531, 0x641, 0x752, 0x763, 0x772, 0x700,
];
export const violet = [0, 1, 2, 3, 4, 5, 6] as const;
export const gold = [8, 9, 10, 11, 12, 13, 14, 7] as const;
export const red = 15;

export type Uncial = { readonly width: number; readonly curves: string };

const stem = '3,0,12 6,14,7 9,32,1 9,46,-3 8,56,-9 9,66,-12';
const arch = '6,16,10 14,5,5 25,1,0 36,8,-7 40,22,-12';
const round = '24,1,0 9,9,8 2,24,12 2,42,12 9,57,7 24,65,0 39,57,-7 46,42,-12 46,24,-12 39,9,-8 24,1,0';

/** 66 high. */
export const uncials: Readonly<Record<string, Uncial>> = {
  A: { width: 46, curves: '14,0,0 24,6,6 34,30,9 42,54,8 50,66,0/30,20,-3 20,42,-5 8,64,0 1,56,8/14,43,0 24,41,0 36,43,0' },
  B: { width: 44, curves: `${stem}/4,14,10 13,4,4 23,1,0 34,7,-7 37,17,-10 30,27,-4 18,31,0 32,35,-5 41,48,-12 36,60,-6 22,65,0 9,63,0` },
  C: { width: 44, curves: '42,16,-12 36,6,-6 24,1,0 9,9,8 2,24,12 2,42,12 9,57,7 24,65,0 37,59,-6 43,48,-11' },
  D: { width: 50, curves: '2,1,0 18,1,0 36,8,-7 46,23,-12 46,42,-12 37,57,-7 20,65,0 8,61,5 3,52,11/10,2,12 12,18,8 14,34,2 13,48,-2 8,61,-3' },
  E: { width: 44, curves: '42,16,-12 36,6,-6 24,1,0 9,9,8 2,24,12 2,42,12 9,57,7 24,65,0 37,59,-6 43,48,-11/6,33,0 20,31,0 37,33,0' },
  F: { width: 42, curves: '7,2,11 10,14,7 12,32,1 12,46,-2 10,56,-9 11,68,-13/0,14,8 5,5,3 16,3,0 29,6,0 38,4,-5 43,-2,-9/12,33,0 21,30,0 30,33,0 37,28,-7' },
  G: { width: 46, curves: '42,16,-12 36,6,-6 24,1,0 9,9,8 2,24,12 2,42,12 9,57,7 24,65,0 37,57,-6 42,42,-11 41,36,-9/26,36,0 34,34,0 45,36,0' },
  H: { width: 48, curves: `${stem}/8,38,8 15,28,4 26,24,0 38,30,-7 42,42,-10 41,54,-6 48,65,0` },
  I: { width: 17, curves: '3,0,12 6,14,7 11,32,1 12,46,-4 11,56,-10 13,66,-13' },
  J: { width: 34, curves: '30,0,-12 28,14,-7 26,32,-1 27,46,-7 23,60,-5 12,65,0 1,58,9' },
  K: { width: 48, curves: `${stem}/44,2,-11 40,14,-9 26,28,-2 12,35,0/14,34,0 27,38,3 35,50,9 40,60,6 50,66,0` },
  L: { width: 40, curves: '3,0,12 6,14,7 9,32,3 8,48,7 14,60,4 24,65,0 35,60,-6 40,50,-10' },
  M: { width: 80, curves: `${stem}/${arch} 39,37,-6 38,48,-3 37,57,-9 38,66,-13/40,16,8 47,5,4 58,1,0 69,8,-7 73,22,-12 72,38,-8 71,52,-4 74,61,-1 82,65,0` },
  N: { width: 48, curves: `${stem}/${arch} 39,38,-8 38,52,-4 41,61,-1 49,65,0` },
  O: { width: 48, curves: round },
  P: { width: 47, curves: '4,0,12 7,12,8 11,28,1 11,44,-2 9,55,-9 10,66,-13/4,14,10 13,4,4 26,1,0 39,8,-7 44,20,-12 38,32,-6 25,37,0 11,34,0' },
  Q: { width: 50, curves: `${round}/22,44,3 32,52,8 40,62,5 52,70,0` },
  R: { width: 50, curves: '4,0,12 7,12,8 11,28,1 11,44,-2 9,55,-9 10,66,-13/4,14,10 13,4,4 25,1,0 37,7,-6 41,17,-11 35,28,-5 22,33,0 18,35,0 27,37,2 33,46,8 37,58,9 48,65,0' },
  S: { width: 46, curves: '43,18,-13 38,8,-8 23,1,0 8,7,8 3,18,12 11,28,5 25,33,0 39,40,-6 44,51,-12 37,61,-6 22,65,0 8,60,5 2,49,12' },
  T: { width: 42, curves: '19,4,12 17,18,9 18,34,3 18,48,6 24,60,4 32,63,0 40,55,-9/0,15,9 4,6,3 14,3,0 27,6,0 38,3,0 42,-3,-6' },
  U: { width: 50, curves: '3,0,12 5,14,9 3,32,9 5,50,8 14,62,4 24,65,0 35,58,-5 41,44,-8/42,0,-12 40,14,-8 41,32,-6 41,48,-8 44,59,-3 52,65,0' },
  V: { width: 46, curves: '3,0,12 7,16,10 14,38,7 22,65,0 31,42,-6 39,22,-10 42,0,-12' },
  W: { width: 72, curves: '3,0,12 6,18,10 12,42,7 19,65,0 28,44,-5 34,24,-6 36,8,-3 40,26,7 46,46,6 53,65,0 61,42,-6 67,20,-10 69,0,-12' },
  X: { width: 46, curves: '1,3,0 9,3,4 18,18,9 28,44,9 37,62,5 47,64,0/43,2,-9 36,14,-6 23,33,0 10,52,5 4,65,10' },
  Y: { width: 46, curves: '3,0,12 5,14,10 13,28,5 24,33,0 36,26,-5 41,14,-9 43,0,-12/24,33,-2 24,46,-5 23,56,-9 24,67,-13' },
  Z: { width: 42, curves: '3,16,10 6,6,4 16,3,0 28,5,0 40,2,0 30,20,-5 16,42,-5 3,62,0 16,60,0 28,64,0 37,60,-5 42,49,-9' },
  '0': { width: 44, curves: '22,1,0 8,10,8 2,24,11 2,42,11 8,56,7 22,65,0 36,56,-7 42,42,-11 42,24,-11 36,10,-8 22,1,0/14,48,0 30,18,0' },
  '1': { width: 24, curves: '2,17,0 10,10,0 17,0,-9 16,16,-6 16,34,-2 15,50,-7 16,66,-12' },
  '2': { width: 42, curves: '2,17,11 8,6,6 21,1,0 34,8,-7 38,20,-11 30,36,-5 14,52,0 2,64,0 16,61,0 28,65,0 38,59,-6 42,48,-10' },
  '3': { width: 40, curves: '2,13,10 8,4,5 19,1,0 31,7,-7 34,17,-10 27,27,-4 15,31,0 30,35,-5 38,48,-12 33,60,-6 19,65,0 6,60,5 1,50,10' },
  '4': { width: 46, curves: '30,0,0 18,20,4 4,42,0 20,44,0 45,42,0/34,14,-9 33,34,-4 33,50,-7 34,66,-12' },
  '5': { width: 42, curves: '39,1,0 24,3,0 9,1,0 7,14,7 5,28,4 20,25,0 34,32,-6 40,46,-12 34,59,-6 19,65,0 6,60,5 1,50,10' },
  '6': { width: 44, curves: '38,3,0 22,6,2 9,18,8 2,34,11 3,50,10 12,62,4 23,65,0 36,58,-6 41,46,-10 35,33,-5 22,28,0 8,36,3' },
  '7': { width: 40, curves: '1,14,9 5,4,4 16,3,0 28,5,0 40,1,0 32,18,-7 22,40,-8 17,54,-8 16,67,-11' },
  '8': { width: 42, curves: '21,1,0 9,6,6 5,16,10 12,26,4 28,35,-4 38,48,-11 33,60,-6 20,65,0 7,60,6 2,48,11 12,35,4 28,27,-4 35,16,-9 31,6,-5 21,1,0' },
  '9': { width: 44, curves: '4,64,0 20,60,-2 34,48,-8 41,32,-12 40,16,-10 31,4,-4 20,1,0 7,8,6 2,20,10 8,33,5 21,38,0 36,30,-3' },
  '.': { width: 14, curves: '2,55,10 3,60,10 2,66,10' },
  ',': { width: 14, curves: '2,54,10 5,60,9 6,66,4 1,76,0' },
  ':': { width: 14, curves: '2,22,10 3,27,10 2,33,10/2,55,10 3,60,10 2,66,10' },
  '!': { width: 16, curves: '2,0,12 4,14,9 6,30,5 7,46,0/2,56,10 3,61,10 2,66,10' },
  '?': { width: 40, curves: '2,17,11 8,6,6 20,1,0 33,8,-7 37,20,-11 29,32,-5 20,38,0 18,48,0/14,57,10 15,61,10 14,66,10' },
  "'": { width: 14, curves: '3,0,10 6,10,7 7,20,0' },
  '-': { width: 30, curves: '1,37,0 10,33,0 20,36,0 29,32,0' },
  '(': { width: 24, curves: '22,-2,0 9,10,7 3,26,11 3,42,11 9,58,7 22,68,0' },
  ')': { width: 24, curves: '2,-2,0 15,10,-7 21,26,-11 21,42,-11 15,58,-7 2,68,0' },
  '/': { width: 40, curves: '38,0,-10 26,24,-6 14,46,-6 4,66,-9' },
  '&': { width: 52, curves: '42,20,-8 34,6,-4 22,1,0 10,8,6 9,18,8 20,32,6 34,50,6 52,66,0/18,30,0 5,40,6 3,52,9 10,62,4 21,65,0 36,56,-4 44,38,-7' },
  /** The emblem. */
  '*': { width: 66, curves: '33,67,0 33,67,0 53,5,0 53,5,0/53,5,0 53,5,0 0,43,0 0,43,0/0,43,0 0,43,0 66,43,0 66,43,0/66,43,0 66,43,0 13,5,0 13,5,0/13,5,0 13,5,0 33,67,0 33,67,0' },
};

export type Placing = {
  readonly left: number;
  readonly top: number;
  readonly scaleX: number;
  readonly scaleY: number;
};

export const letter = (character: string, { left, top, scaleX, scaleY }: Placing): readonly Ribbon[] => {
  const uncial = uncials[character];
  return uncial === undefined
    ? []
    : knots(uncial.curves).map((curve) =>
        ribbon(curve.map(({ x, y, reach }) => ({
          x: left + x * scaleX,
          y: top + y * scaleY,
          reach: reach * scaleX,
        }))),
      );
};

export type Word = {
  readonly text: string;
  readonly middle: number;
  readonly top: number;
  readonly scale: number;
  /** Between the letters, before scaling. */
  readonly gap: number;
};

export const word = ({ text, middle, top, scale, gap }: Word): readonly Ribbon[] => {
  const widths = [...text].map((character) => (uncials[character]?.width ?? 20) + gap);
  const width = widths.reduce((sum, each) => sum + each, -gap);
  return [...text].flatMap((character, index) => {
    const before = widths.slice(0, index).reduce((sum, each) => sum + each, 0);
    const left = middle + (before - width / 2) * scale;
    return letter(character, { left, top, scaleX: scale, scaleY: scale });
  });
};

/** How a word of this scale is gilded on a screen. */
export const gilding = (scale: number) => ({
  ...lowRes,
  ramp: gold,
  outline: 0,
  edge: scale > 0.6 ? 1.75 : 1.3,
  bands: 47 * scale ** 0.95,
});

/** The characters of the fonts, in the order of the sheet. */
export const fontOrder = ` ${Object.keys(uncials).join('')}`;

export type FontSize = {
  readonly cell: 16 | 32;
  readonly scale: number;
  /** Half the thickness of the front edge. */
  readonly edge: number;
};
export const largeFont: FontSize = { cell: 32, scale: 0.42, edge: 1.35 };
export const smallFont: FontSize = { cell: 16, scale: 0.19, edge: 0.95 };

/** All characters of a size in a row, each in the middle of its cell. */
export const fontSheet = ({ cell, scale, edge }: FontSize): Indexed => {
  const cells = [...fontOrder].map((character) => {
    // Wide letters are made narrower, so that every one fits.
    const across = Math.min(scale, (cell - 3) / (uncials[character]?.width ?? 1));
    const left = (cell - (uncials[character]?.width ?? 0) * across) / 2;
    return gild(letter(character, { left, top: (cell - 66 * scale) / 2, scaleX: across, scaleY: scale }), {
      width: cell, height: cell, ramp: gold, outline: 0, edge, bands: 47 * scale,
    });
  });
  const width = cell * cells.length;
  return {
    width,
    height: cell,
    pixels: Array.from({ length: width * cell }, (_, index) => {
      const x = index % width;
      return Math.max(0, cells[Math.floor(x / cell)]?.[Math.floor(index / width) * cell + (x % cell)] ?? 0);
    }),
  };
};
