/**
 * The logo of Spirits of Doom: uncial letters of twisted scarlet metal before an engraved
 * seal in cold violet, the pentagram with the goat. Drawn for this project in homage to
 * the logos of Tanis of The Carebears, above all the one of the Flashback demo; nothing
 * is taken from them but the manner. Pure.
 */

import { lowRes } from './planar.ts';
import type { Indexed } from './planar.ts';
import { polish } from './ribbon.ts';
import { polishing, red, violet, word } from './uncial.ts';
import type { Word } from './uncial.ts';

const words: readonly Word[] = [
  { text: 'SPIRITS', middle: 160, top: 5, scale: 0.97, gap: 4 },
  { text: 'DOOM', middle: 160, top: 132, scale: 0.97, gap: 8 },
  { text: 'O', middle: 89, top: 82, scale: 0.55, gap: 0 },
  { text: 'F', middle: 231, top: 82, scale: 0.55, gap: 0 },
];

export const centre = { x: 160, y: 100 };
const radius = 97;
const { width, height } = lowRes;

export type Line = { readonly points: readonly (readonly [number, number])[]; readonly weight: number; readonly strength: number };

export const circle = (size: number, weight: number, strength: number): Line => ({
  points: Array.from({ length: 91 }, (_, index) => {
    const angle = (2 * Math.PI * index) / 90;
    return [centre.x + size * Math.cos(angle), centre.y + size * Math.sin(angle)] as const;
  }),
  weight,
  strength,
});

const star = (size: number, weight: number, strength: number): Line => ({
  points: [0, 1, 2, 3, 4, 5].map((index) => {
    const angle = Math.PI / 2 + (4 * Math.PI * index) / 5;
    return [centre.x + size * Math.cos(angle), centre.y + size * Math.sin(angle)] as const;
  }),
  weight,
  strength,
});

/** Signs of a secret alphabet, each in a box from -1 to 1. */
const signs = [
  '-0.8,-0.9 0,0.9 0.8,-0.9/-0.5,0 0.6,0', '-0.7,0.9 -0.7,-0.6 0.1,-0.9 0.7,-0.3 0,0.2 -0.6,0', '0,-1 0,1/-0.7,-0.4 0.7,-0.8/-0.6,0.8 0.7,0.4',
  '-0.8,-0.7 0.7,-0.9 -0.5,0.3 0.8,0.8', '0.7,-0.8 -0.4,-0.9 -0.8,0 -0.3,0.9 0.8,0.7/-0.2,0 0.7,-0.1', '-0.7,-0.9 -0.7,0.9/0.7,-0.9 0.7,0.9/-0.7,0.3 0.7,-0.3',
  '0,0.95 0,-0.2/-0.7,-0.9 0,-0.2 0.7,-0.9/-0.6,0.5 0.6,0.5', '-0.8,0.4 -0.2,-0.9 0.2,0.8 0.8,-0.5',
] as const;
/** One of `count` signs in a ring that is `size` pixels from the centre at its outer edge. */
export const sign = (index: number, count: number, size: number, scale = 1): readonly Line[] => {
  const angle = (2 * Math.PI * (index + 0.5)) / count;
  const [ux, uy] = [Math.cos(angle), Math.sin(angle)];
  return (signs[(index * 5 + (index >> 3)) % signs.length] ?? '').split('/').map((stroke) => ({
    points: stroke.split(' ').map((point) => {
      const [across = 0, down = 0] = point.split(',').map(Number);
      const away = size - (12 + down * 5) * scale;
      return [centre.x + ux * away - uy * across * 5.4 * scale, centre.y + uy * away + ux * across * 5.4 * scale] as const;
    }),
    weight: 0.9 * scale,
    strength: 0.62,
  }));
};

/** The goat, right half; x from its middle. */
const goat: readonly (readonly [weight: number, strength: number, points: string])[] = [
  // Horns: two edges and their rings.
  [1.4, 1, '4,-22 12,-32 24,-42 38,-51 47,-64 47,-80'],
  [1.2, 0.8, '19,-17 31,-24 44,-34 54,-48 55,-64 47,-80'],
  ...['8,-27 21,-18', '12,-32 27,-21', '18,-37 34,-26', '24,-42 40,-31', '31,-46 46,-37', '38,-51 51,-43', '43,-58 55,-52', '46,-65 55,-62', '47,-72 52,-70']
    .map((points): [number, number, string] => [0.9, 0.6, points]),
  // Ears.
  [1.2, 0.9, '20,-12 31,-15 44,-11 55,-3 60,5 46,6 31,3 20,-3'],
  [0.8, 0.6, '24,-7 37,-8 50,0'], [0.7, 0.45, '26,-3 38,-2 47,2'],
  // Brow, cheek, muzzle.
  [1.3, 1, '0,-18 6,-14 19,-15 22,-6 19,7 14,18 12,28 8,34 0,36'],
  [1.6, 1, '3,-1 8,-8 14,-10 20,-9'], [1, 0.8, '5,2 10,4 17,0 20,-5'],
  [1, 0.7, '3,0 5,10 7,20'], [0.9, 0.6, '15,7 11,15 10,22'],
  [1.5, 1, '1,23 5,20 9,22 8,26 4,26'], [1.1, 0.9, '0,26 0,30 4,32 9,30'],
  // Beard.
  [1.2, 0.9, '9,33 11,46 6,58 1,72'], [0.9, 0.7, '5,36 7,50 2,64'], [0.8, 0.6, '0,38 1,56'],
  // Tuft, and the mark on the forehead.
  [1.1, 0.8, '1,-18 5,-26 2,-36'], [0.8, 0.6, '0,-20 0,-31'],
  [0.7, 0.75, '0,-14 3,-6'], [0.7, 0.75, '3,-6 0,-9'],
];
const goatAt = centre.y + 1;
const goatLines: readonly Line[] = goat.flatMap(([weight, strength, points]) =>
  [1, -1].map((side) => ({
    points: points.split(' ').map((point) => {
      const [x = 0, y = 0] = point.split(',').map(Number);
      return [centre.x + side * x, goatAt + y] as const;
    }),
    weight,
    strength,
  })),
);

const seal: readonly Line[] = [
  circle(radius, 2.1, 1), circle(radius - 4.5, 0.8, 0.5), circle(radius - 20, 1.3, 0.8), circle(radius - 23, 0.7, 0.4),
  ...Array.from({ length: 40 }, (_, index) => sign(index, 40, radius)).flat(),
  star(radius - 21, 1.9, 0.85),
  star(radius - 29, 0.7, 0.4),
];

type Size = { readonly width: number; readonly height: number };

/** Engraved lines: how bright each pixel is, worn unevenly. */
export const engrave = (lines: readonly Line[], { width, height }: Size = lowRes): Float32Array => {
  const light = new Float32Array(width * height);
  lines.forEach(({ points, weight, strength }) =>
    points.slice(1).forEach((to, index) => {
      const from = points[index] ?? to;
      const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
      const length = dx * dx + dy * dy || 1;
      const reach = weight + 1.5;
      const [left, right] = [Math.min(from[0], to[0]) - reach, Math.max(from[0], to[0]) + reach].map(Math.floor);
      const [top, bottom] = [Math.min(from[1], to[1]) - reach, Math.max(from[1], to[1]) + reach].map(Math.floor);
      Array.from({ length: height }, (_, y) => y).slice(Math.max(0, top ?? 0), Math.max(0, (bottom ?? 0) + 1)).forEach((y) =>
        Array.from({ length: width }, (_, x) => x).slice(Math.max(0, left ?? 0), Math.max(0, (right ?? 0) + 1)).forEach((x) => {
          const at = Math.min(1, Math.max(0, ((x + 0.5 - from[0]) * dx + (y + 0.5 - from[1]) * dy) / length));
          const away = Math.hypot(x + 0.5 - from[0] - at * dx, y + 0.5 - from[1] - at * dy);
          const worn = 0.86 + 0.14 * Math.sin(x * 0.31 + y * 0.17) * Math.sin(x * 0.11 - y * 0.23);
          const value = strength * worn * Math.min(1, Math.max(0, (weight + 1.1 - away) / 1.6));
          const place = y * width + x;
          light[place] = Math.max(light[place] ?? 0, value);
        }),
      );
    }),
  );
  return light;
};

/**
 * The logo, before something else in violet: how bright that is at each place, 0 to 1. Or only
 * what is behind its letters.
 */
export const logo = (backdrop: (x: number, y: number) => number, hasLetters = true): Indexed => {
  const letters = (hasLetters ? words : []).map((each) => polish(word(each), polishing(each.scale)));
  const [ground, head] = [engrave(seal), engrave(goatLines)];
  /** The face, with the light from the left: hatched like an etching. Below 0 is outside. */
  const face = (x: number, y: number): number => {
    const [ax, down] = [x + 0.5 - centre.x, y + 0.5 - goatAt];
    const half = down < -14 ? 6 + (down + 18) * 3 : down < -5 ? 21 : Math.max(8, 21 - (down + 5) * 0.38);
    if (down < -18 || down > 35 || Math.abs(ax) > half) return -1;
    const round = ax / half;
    const isLine = (y * 2 + Math.floor(Math.abs(ax) * 0.8)) % 6 < 2;
    return isLine ? 0.16 + 0.42 * Math.abs(round) ** 1.5 * (round < 0 ? 1 : 0.6) : 0.05;
  };
  const eye = (x: number, y: number): boolean => {
    const [ax, down] = [Math.abs(x + 0.5 - centre.x) - 12, y + 0.5 - goatAt + 3.5];
    return Math.hypot(ax / 4.6, (down + ax * 0.3) / 2.6) < 1;
  };
  const pupil = (x: number, y: number): boolean =>
    Math.abs(Math.abs(x + 0.5 - centre.x) - 12) < 2.6 && y === goatAt - 4;
  return {
    width,
    height,
    pixels: Array.from({ length: width * height }, (_, index) => {
      const [x, y] = [index % width, Math.floor(index / width)];
      const letter = letters.map((picture) => picture[index] ?? -1).findLast((colour) => colour >= 0);
      if (letter !== undefined) return letter;
      if (eye(x, y)) return pupil(x, y) ? 0 : red;
      const skin = face(x, y);
      const behind = skin < 0 ? Math.max((ground[index] ?? 0) * 0.85, backdrop(x, y)) : skin;
      return violet[Math.round(Math.max(behind, head[index] ?? 0) * (violet.length - 1))] ?? 0;
    }),
  };
};
