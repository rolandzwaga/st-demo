/**
 * The data of src/effects/tunnel.s: a texture, and for every block of 4 x 4 pixels
 * which place of the texture it shows and how bright. Pure.
 */

import { encodeTable } from './tables.ts';

export const blocks = { width: 80, height: 50, pixels: 4 } as const;

/** Both ways; it repeats. */
export const textureSize = 64;
/** The texture has this many levels, and there are this many shades of each. */
export const levels = 5;
export const shades = 3;

/** The effect has every row of the texture twice, side by side. */
const rowTexels = 2 * textureSize;
const shadeShift = 14;

const wrap = (value: number): number => ((Math.floor(value) % textureSize) + textureSize) % textureSize;

/** What a block shows. Depth 0 is the brightest shade, shades - 1 the darkest. */
export type Texel = { readonly u: number; readonly v: number; readonly depth: number };
export type View = (x: number, y: number) => Texel;

/** One word per block: bits 14-15 the shade, below that the place in the texture. */
export const encodeView = (view: View): Buffer =>
  encodeTable({
    entry: 'word',
    length: blocks.width * blocks.height,
    valueAt: (index) => {
      const [column, row] = [index % blocks.width, Math.floor(index / blocks.width)];
      const { u, v, depth } = view(
        (column + 0.5 - blocks.width / 2) * blocks.pixels,
        (row + 0.5 - blocks.height / 2) * blocks.pixels,
      );
      // Alternating blocks change shade at different depths, which hides the steps.
      const dither = (column + row) % 2 === 0 ? 0.25 : -0.25;
      const shade = Math.min(shades - 1, Math.max(0, Math.round(depth + dither)));
      const word = (shade << shadeShift) | (wrap(v) * rowTexels + wrap(u));
      return word >= 0x8000 ? word - 0x10000 : word;
    },
  });

/** Looking down a round tunnel: around it once is twice the texture. */
export const tunnelView: View = (x, y) => {
  const radius = Math.hypot(x, y);
  return {
    u: (Math.atan2(y, x) / (2 * Math.PI)) * textureSize * 2,
    // Not quite 1 / radius: far away that would skip whole plates.
    v: 2900 / (radius + 24),
    depth: 2.7 - radius / 36,
  };
};

/** The same for a tunnel in the shape of a star with five points, one of them down. */
export const starTunnelView: View = (x, y) => {
  const angle = Math.atan2(y, x);
  // The angle from the nearest point of the star, up to a fifth of a half turn.
  const fifth = (2 * Math.PI) / 5;
  const turned = angle - Math.PI / 2;
  const away = Math.abs(turned - Math.round(turned / fifth) * fifth);
  // How far its edge is in this direction, if its points are 1 from the middle.
  const inner = 0.382;
  const [cos, sin] = [Math.cos(fifth / 2), Math.sin(fifth / 2)];
  const edge = (inner * sin) / (inner * sin * Math.cos(away) + (1 - inner * cos) * Math.sin(away));
  const radius = Math.hypot(x, y) / edge;
  return {
    u: (angle / (2 * Math.PI)) * textureSize * 2,
    v: 4200 / (radius + 36),
    depth: 2.6 - radius / 62,
  };
};

/** Plates of 16 x 16 with a bright and a dark edge, every other one inset. */
const levelAt = (u: number, v: number): number => {
  const [x, y] = [u % 16, v % 16];
  const raised = (Math.floor(u / 16) + Math.floor(v / 16)) % 2 === 0;
  if (x === 15 || y === 15) return 0;
  if (x === 0 || y === 0) return raised ? 4 : 1;
  if (x === 14 || y === 14) return raised ? 1 : 3;
  return raised ? (x + y < 14 ? 3 : 2) : x > 4 && x < 11 && y > 4 && y < 11 ? 4 : 1;
};

/** One byte per texel, the level. */
export const tunnelTexture = (): Buffer =>
  Buffer.from(
    Array.from({ length: textureSize ** 2 }, (_, index) =>
      levelAt(index % textureSize, Math.floor(index / textureSize)),
    ),
  );

/** Palettes from the frame of a beat on; the last one stays. */
export const glowSteps = 8;

type Colour = readonly [number, number, number];
/** The levels at full brightness, components from 0 to 7. */
const ramp: readonly Colour[] = [
  [1, 0, 2],
  [2, 0, 4],
  [4, 0, 5],
  [7, 1, 4],
  [7, 5, 2],
];
const shadeBrightness = [1, 0.6, 0.2];

const colourWord = (colour: Colour): number =>
  colour.reduce((word, part) => (word << 4) | Math.min(7, Math.max(0, Math.round(part))), 0);

/** Colour 0 is black, then the levels of each shade, the brightest shade first. */
export const tunnelPalettes = (): Buffer => {
  const colours = Array.from({ length: glowSteps }, (_, step) => {
    const glow = 1 - step / (glowSteps - 1);
    return [
      0,
      ...shadeBrightness.flatMap((brightness) =>
        ramp.map(([red, green, blue]) =>
          colourWord([
            red * brightness * (1 + 0.5 * glow) + glow,
            green * brightness * (1 + 0.5 * glow) + 1.5 * glow * brightness,
            blue * brightness * (1 + 0.5 * glow) + glow,
          ]),
        ),
      ),
    ];
  }).flat();
  return encodeTable({
    entry: 'word',
    length: colours.length,
    valueAt: (index) => colours[index] ?? 0,
  });
};
