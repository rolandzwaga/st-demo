/**
 * The data of src/effects/tunnel.s: a texture, for every block of 4 x 4 pixels which place
 * of the texture it shows and how bright, and the order of the instructions that draw it.
 * Pure.
 */

import type { Frame } from '../frames/frame.ts';
import { weave } from '../weave/weave.ts';
import { allOpen, lineBytes, visible } from './overscan.ts';
import { encodeTable, sineTable } from './tables.ts';

/** The whole monitor, but for its first line and its last. */
export const blocks = { width: 104, height: 68, pixels: 4 } as const;
/** A group is what one word of a plane shows. */
export const groupBlocks = 4;
/** The middle of the monitor, from the first block: 4 pixels are cut off at the left. */
const middle = { x: (4 + visible.width) / 2, y: (visible.height - 2) / 2 - 1 } as const;

/** Both ways; it repeats. */
export const textureSize = 64;
const texels = textureSize ** 2;
/** The texture has this many levels, and there are this many shades of each. */
export const levels = 4;
export const shades = 4;

const modulo = (value: number, size: number): number => ((value % size) + size) % size;

/** What a block shows. `light` goes from 0, the darkest, to `shades` - 1. */
export type Texel = { readonly u: number; readonly v: number; readonly light: number };
export type View = (x: number, y: number) => Texel;

/** How many degrees of light a block can have: the shades and four mixtures between each two. */
export const lights = (shades - 1) * 5 + 1;

/**
 * One word per block: bits 12-15 its light, below that its place in the texture.
 *
 * The texture is one row of texels after the other, and the effect reads it from any place
 * on. So what is right of the last texel of a row is the first one of the next. For that to
 * fit, the texture leans by one row for each time around, and the view leans the other way.
 */
export const encodeView = (view: View): Buffer =>
  encodeTable({
    entry: 'word',
    length: blocks.width * blocks.height,
    valueAt: (index) => {
      const [column, row] = [index % blocks.width, Math.floor(index / blocks.width)];
      const { u, v, light } = view(
        (column + 0.5) * blocks.pixels - middle.x,
        (row + 0.5) * blocks.pixels - middle.y,
      );
      const across = Math.floor(u);
      const place = modulo(Math.floor(v - across / textureSize) * textureSize + across, texels);
      const bright = Math.min(lights - 1, Math.max(0, Math.round((light * (lights - 1)) / (shades - 1))));
      const word = (bright << 12) | place;
      return word >= 0x8000 ? word - 0x10000 : word;
    },
  });

/** So many times the texture fits around a tunnel. */
const around = 3;

/** Looking down a round tunnel. */
export const tunnelView: View = (x, y) => {
  const radius = Math.hypot(x, y);
  return {
    u: (Math.atan2(y, x) / (2 * Math.PI)) * textureSize * around,
    // Not quite 1 / radius: far away that would skip whole plates.
    v: 7000 / (radius + 40),
    light: radius / 60 - 0.35,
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
    u: (angle / (2 * Math.PI)) * textureSize * around,
    v: 9500 / (radius + 60),
    light: radius / 105 - 0.3,
  };
};

/** Plates of 16 x 16 with a bright and a dark edge, every other one inset. */
const levelAt = (u: number, v: number): number => {
  const [x, y] = [u % 16, v % 16];
  const raised = (Math.floor(u / 16) + Math.floor(v / 16)) % 2 === 0;
  if (x === 15 || y === 15) return 0;
  if (x === 0 || y === 0) return raised ? 3 : 1;
  if (x === 14 || y === 14) return raised ? 1 : 2;
  return raised ? 2 : x > 4 && x < 11 && y > 4 && y < 11 ? 3 : 1;
};

/** After so many texels, one row after the other, the texture begins again. The effect has only these. */
export const texturePeriod = texels / 2;

/** One byte per texel, the level. The lean is less than a texel within a row: `encodeView`. */
export const tunnelTexture = (): Buffer =>
  Buffer.from(
    Array.from({ length: texels }, (_, index) =>
      levelAt(index % textureSize, Math.floor(index / textureSize)),
    ),
  );

/** How far the tunnel is turned, in texels, one round of it. */
export const tunnelTurn = (): Buffer => sineTable(256, 40);

/** Where in the texture this picture begins; `push` is what the wobble adds to its way, 0 to 7. */
export const placeOf = (picture: number, push: number): number =>
  modulo((2 * picture + push) * textureSize + tunnelTurn().readInt16BE((picture % 256) * 2), texels);

/** The order in which more and more pixels of a block of 4 x 4 are lit. */
const ditherOrder = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const;

/** The shade of a pixel in a block with this light. */
export const shadeAt = (light: number, x: number, y: number): number =>
  Math.floor(light / 5) + ((ditherOrder[y * blocks.pixels + x] ?? 0) < (light % 5) * 3.2 ? 1 : 0);

/**
 * For each light the four lines of a block, a long each: a word per plane, for planes 2 and
 * 3, with the four pixels in its lowest bits.
 */
export const tunnelLights = (): Buffer =>
  encodeTable({
    entry: 'long',
    length: lights * blocks.pixels,
    valueAt: (index) => {
      const [light, y] = [Math.floor(index / blocks.pixels), index % blocks.pixels];
      const plane = (bit: number): number =>
        [0, 1, 2, 3].reduce((bits, x) => (bits << 1) | ((shadeAt(light, x, y) >> bit) & 1), 0);
      return plane(0) * 0x10000 + plane(1);
    },
  });

/** The instructions that draw a group: `move.l` and three `or.l` that fetch a block each, four that store. */
const [move, or] = [{ cycles: 16, last: true }, { cycles: 20, last: false }];
const drawing = [move, or, or, or, move, move, move, move];
export const fetches = groupBlocks;
/** One of the eight data registers is for the samples. */
const registers = 7;

/** Tokens: the step and the register for a step of the drawing, these for everything else. */
const kinds = { store: fetches, other: fetches + 1 } as const;
const others = { nop: 0, resolution: 1, right: 2, sixty: 3, fifty: 4, end: 5, sample: 6, part: 7 } as const;
type Other = keyof typeof others;

type Rhythm = readonly (Other | number)[];

/**
 * The switches of a line of 512 cycles, the sample that is played in it, and the gaps between
 * them. src/engine/borders.s and samples.s explain it.
 */
const openLine: Rhythm = ['resolution', 48, 'sample', 280, 'right', 52, 'resolution', 48];
const times = <T>(count: number, list: readonly T[]): readonly T[] =>
  Array.from({ length: count }, () => list).flat();

/** Lines 4 to 33, before the first displayed one: only the samples, one every 512 cycles. */
const beforeScreen: Rhythm = [...times<Other | number>(29, ['sample', 484]), 'sample', 200];

/** From the first displayed line, in which the handler synchronises, to the last visible one. */
const openScreen: Rhythm = [
  ...(['sample', 232] as const),
  ...times(227, openLine),
  // Line 262, at whose end the lower border opens, and 263.
  ...(['resolution', 48, 'sample', 280, 'right', 52, 'resolution', 16, 'sixty', 24] as const),
  ...(['resolution', 'fifty', 40, 'sample', 280, 'right', 52, 'resolution', 48] as const),
  ...times(44, openLine),
];

/** Half a picture is drawn in one frame. */
export const groupsPerHalf = (blocks.width * blocks.height) / groupBlocks / 2;

/** So many of its groups are drawn before the first line. The others fill the lines to the last cycle. */
const groupsBefore = 64;

const other = (name: Other): number => (kinds.other << 3) | others[name];

/** The instructions that draw so many groups in the gaps of a rhythm. */
const program = (rhythm: Rhythm, jobs: number): readonly number[] => {
  const gaps = rhythm.filter((each) => typeof each === 'number');
  const woven = weave(gaps, { steps: drawing, jobs, registers });
  let gap = 0;
  return rhythm.flatMap((each) => {
    if (typeof each !== 'number') return [other(each)];
    const { steps, idle } = woven[gap++] ?? { steps: [], idle: 0 };
    return [
      ...steps.map(({ step, register }) => (Math.min(step, kinds.store) << 3) | register),
      ...times(idle / 4, [other('nop')]),
    ];
  });
};

const programBefore = (): readonly number[] => [...program(beforeScreen, groupsBefore), other('part')];

/**
 * The instructions of one frame, a byte each: bits 0-2 the register, bits 3-5 the kind. Two
 * routines, for before the first line and from there on. Both halves of a picture have the same.
 */
export const tunnelProgram = (): Buffer =>
  Buffer.from([
    ...programBefore(),
    ...program(openScreen, groupsPerHalf - groupsBefore),
    other('end'),
  ]);

/** Of the first routine alone. */
export const tunnelProgramBefore = (): Buffer => Buffer.from(programBefore());

/**
 * For each byte of a program where the routine is that writes the instruction, a word, counted from tunnel_steps in
 * src/effects/tunnel.s. That has a routine for each kind and register: 64 bytes for those that begin a group, 32 for all others.
 */
export const programPlaces = (program: Buffer): Buffer =>
  encodeTable({
    entry: 'word',
    length: program.length,
    valueAt: (index) => {
      const token = program[index] ?? 0;
      return token < 8 ? token * 64 : 8 * 64 + (token - 8) * 32;
    },
  });

/** Bytes of 68000 code for each of the other kinds. */
const otherBytes: Readonly<Record<Other, number>> = {
  nop: 2,
  resolution: 6,
  right: 4,
  sixty: 2,
  fifty: 2,
  end: 2,
  sample: 6,
  part: 2,
};

/** Bytes of 68000 code that such a program becomes. */
export const programBytes = (program: Buffer): number =>
  program.reduce(
    (sum, token) => sum + (token >> 3 < kinds.other ? 4 : (Object.values(otherBytes)[token & 7] ?? 0)),
    0,
  );

/** From one line of the screen to the next. */
export const screenLine = lineBytes(allOpen);

/** Palettes from the frame of a beat on; the last one stays. */
export const glowSteps = 8;

type Colour = readonly [number, number, number];
/** The levels at full brightness, components from 0 to 7. */
const ramp: readonly Colour[] = [
  [1, 0, 2],
  [2, 0, 4],
  [6, 0, 5],
  [7, 5, 2],
];
/** The darkest shade first. */
const shadeBrightness = [0.15, 0.4, 0.7, 1];

const colourWord = (colour: Colour): number =>
  colour.reduce((word, part) => (word << 4) | Math.min(7, Math.max(0, Math.round(part))), 0);

/**
 * The levels of each shade, the darkest shade first. Colour 0 is always black: it is also
 * the border and the lines without blocks.
 */
export const tunnelPalettes = (): Buffer => {
  const colours = Array.from({ length: glowSteps }, (_, step) => {
    const glow = 1 - step / (glowSteps - 1);
    return shadeBrightness.flatMap((brightness, shade) =>
      ramp.map(([red, green, blue], level) =>
        shade === 0 && level === 0
          ? 0
          : colourWord([
              red * brightness * (1 + 0.5 * glow) + glow * brightness,
              // Down, not to the nearest: gold in the dark must not turn green.
              Math.floor(green * brightness * (1 + 0.5 * glow) + 1.5 * glow * brightness),
              blue * brightness * (1 + 0.5 * glow) + glow * brightness,
            ]),
      ),
    );
  }).flat();
  return encodeTable({
    entry: 'word',
    length: colours.length,
    valueAt: (index) => colours[index] ?? 0,
  });
};

/** The whole monitor as the effect shows it, from this place in the texture and with this palette. */
export const tunnelFrame = (view: View, place: number, glowStep: number): Frame => {
  const [seen, texture, palettes] = [encodeView(view), tunnelTexture(), tunnelPalettes()];
  // The first displayed line has no blocks, and 4 pixels are cut off at the left.
  const [top, cut] = [1, 4];
  const colourAt = (x: number, y: number): number => {
    const [column, row] = [Math.floor((x + cut) / blocks.pixels), Math.floor((y - top) / blocks.pixels)];
    if (y < top || row >= blocks.height || column >= blocks.width) return 0;
    const word = seen.readUInt16BE((row * blocks.width + column) * 2);
    const level = texture[modulo((word & (texels - 1)) + place, texels)] ?? 0;
    const shade = shadeAt(word >> 12, (x + cut) % blocks.pixels, (y - top) % blocks.pixels);
    return palettes.readUInt16BE((glowStep * shades * levels + shade * levels + level) * 2);
  };
  return {
    ...visible,
    rgb: Buffer.from(
      Array.from({ length: visible.width * visible.height }, (_, index) => {
        const colour = colourAt(index % visible.width, Math.floor(index / visible.width));
        return [colour >> 8, (colour >> 4) & 7, colour & 7].map((part) => part * 0x22);
      }).flat(),
    ),
  };
};
