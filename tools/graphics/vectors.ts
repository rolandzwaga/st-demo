/**
 * A solid cross, upside down, that turns and sways: the tables for src/effects/vectors.s, and
 * a model of it that works with the same whole numbers, for the tests. And the text below it. Pure.
 */

import { encodeStrip, stripHeight } from './scroller.ts';
import { encodeTable, sineTable } from './tables.ts';
import { logoPalette } from './uncial.ts';

/** Sixteenths of a pixel, as in the source. */
const [half, side, end, over, under, away, nearest, focus] = [17, 58, 92, -21, -55, 384, 256, 326].map((pixels) => pixels * 16) as
  [number, number, number, number, number, number, number, number];
const middle = { x: 160 * 16 + 8, y: 84 * 16 + 8 } as const;
/** The cross stays above this line, and the text is below it. */
export const vectorsLines = 168;
/** Steps per two pictures, of 1024. Tilt and roll swing: also by how many bits their sine is shifted down. */
const turns = { spin: 11, tilt: 9, roll: 6 } as const;
const far = { tilt: 7, roll: 8 } as const;
const light = [-1800, 2300, 2870] as const;
const one = 16384;
const steps = 1024;

const nearnessAt = (index: number): number => Math.round((one * focus) / (nearest + 4 * index + 2));
const shareOf = (lines: number): number => Math.min(32767, Math.round(32768 / Math.max(1, lines)));

export const vectorsSine = (): Buffer => {
  const turn = sineTable(steps, one);
  return Buffer.concat([turn, turn.subarray(0, turn.length / 4)]);
};
export const vectorsNearness = (): Buffer => encodeTable({ entry: 'word', length: 1024, valueAt: nearnessAt });
export const vectorsShares = (): Buffer => encodeTable({ entry: 'word', length: 256, valueAt: shareOf });

const ramp = [
  0x100, 0x200, 0x200, 0x300, 0x300, 0x400, 0x400, 0x500, 0x510, 0x510, 0x610, 0x610, 0x620, 0x720, 0x721, 0x732,
] as const;

type Vector = readonly [number, number, number];
/** 16384 is 1, rounded down, as `muls`, a shift and `swap` do it. */
const times = (a: number, b: number): number => Math.floor((a * b) / one);

const axesAt = (picture: number): readonly [Vector, Vector, Vector] => {
  const sine = (index: number): number => Math.round(one * Math.sin((2 * Math.PI * (index % steps)) / steps));
  const both = (angle: number): readonly [number, number] => [sine(angle + steps), sine(angle + steps + steps / 4)];
  const angleOf = (part: keyof typeof turns): number => Math.floor((picture * turns[part]) / 2);
  const sway = (part: 'tilt' | 'roll'): number => Math.floor(sine(angleOf(part)) / 2 ** far[part]);
  const [[sr, cr], [ss, cs], [st, ct]] = [both(sway('roll')), both(angleOf('spin')), both(sway('tilt'))];
  const [a, b] = [times(st, ss), times(st, cs)];
  return [
    [times(cs, cr) - times(a, sr), times(cs, sr) + times(a, cr), -times(ct, ss)],
    [-times(ct, sr), times(ct, cr), st],
    [times(ss, cr) + times(b, sr), times(ss, sr) - times(b, cr), times(ct, cs)],
  ];
};

type Point = { readonly x: number; readonly y: number };

/** The corner at column 0 to 3, row 0 to 3 from the bottom, back or front. */
const pointsOf = ([right, up, front]: readonly [Vector, Vector, Vector]) =>
  (xi: number, yi: number, zi: number): Point => {
    const place = ([0, 1, 2] as const).map((part) => {
      const [e, u, o, h] = [times(up[part], end), times(up[part], under), times(up[part], over), times(front[part], half)];
      // Two of the ends are the others with the opposite sign.
      const row = [[-(e + h), u - h, o - h, e - h], [-(e - h), u + h, o + h, e + h]][zi]?.[yi] ?? NaN;
      const across = times(right[part], xi === 0 || xi === 3 ? side : half);
      return row + (xi < 2 ? -across : across);
    }) as [number, number, number];
    const nearness = nearnessAt(Math.floor((away - place[2] - nearest) / 4));
    return {
      x: times(place[0], nearness) + middle.x,
      y: Math.floor((middle.y - times(place[1], nearness)) / 16),
    };
  };

type Edge = { readonly from: Point; readonly to: Point };

/** The lines of one side of a face, from its highest corner down: where the edge is in each. */
const sideOf = (corners: readonly Point[], lines: number): readonly number[] =>
  corners.slice(1)
    .map((to, index): Edge => ({ from: corners[index] ?? to, to }))
    .filter(({ from, to }) => to.y > from.y)
    .flatMap(({ from, to }) => {
      const step = Math.floor(((to.x - from.x) * shareOf(to.y - from.y)) / 8);
      return Array.from({ length: to.y - from.y }, (_, line) => Math.floor((from.x * 4096 + line * step) / 65536));
    })
    .slice(0, lines);

type Span = { readonly y: number; readonly from: number; readonly to: number };

const spansOf = (ring: readonly Point[]): readonly Span[] => {
  const heights = ring.map(({ y }) => y);
  const [top, bottom] = [Math.min(...heights), Math.max(...heights)];
  // The first of several, but the loop in the source goes backwards, after the first corner.
  const last = heights.lastIndexOf(top);
  const start = heights[0] === top ? 0 : last;
  const from = [...ring.slice(start), ...ring.slice(0, start + 1)];
  const [left, right] = [sideOf(from, bottom - top), sideOf(from.toReversed(), bottom - top)];
  return left.map((x, line) => ({ y: top + line, from: x, to: right[line] ?? x }));
};

type Face = { readonly colour: 1 | 2 | 3; readonly corners: readonly string[] };

const facesFor = ([x, y, z]: Vector): readonly Face[] => {
  const face = (isSeen: boolean, colour: Face['colour'], corners: string): readonly Face[] =>
    isSeen ? [{ colour, corners: corners.split(' ') }] : [];
  // Where a near arm grows out of the beam its upper or lower side hides the wall, to the pixel. If
  // neither can be seen, rounding may leave a gap.
  const isArmOpen = y > over || y < under;
  const rightArm = [
    ...face(y > over, 2, '220 221 321 320'),
    ...face(y < under, 2, '211 210 310 311'),
    ...face(x > side, 1, '321 311 310 320'),
  ];
  const leftArm = [
    ...face(y > over, 2, '020 021 121 120'),
    ...face(y < under, 2, '011 010 110 111'),
    ...face(x < -side, 1, '020 010 011 021'),
  ];
  return [
    ...(x > half ? [] : rightArm),
    ...(x < -half ? [] : leftArm),
    ...face(x > half, 1, '231 221 220 230'),
    ...face(x > half, 1, '211 201 200 210'),
    ...face(x < -half, 1, '130 120 121 131'),
    ...face(x < -half, 1, '110 100 101 111'),
    ...face(x > half && !isArmOpen, 1, '221 211 210 220'),
    ...face(x < -half && !isArmOpen, 1, '120 110 111 121'),
    ...face(y > end, 2, '130 131 231 230'),
    ...face(y < -end, 2, '101 100 200 201'),
    ...(x > half ? rightArm : []),
    ...(x < -half ? leftArm : []),
    ...face(z > half, 3, '131 121 221 231'),
    ...face(z > half, 3, '111 101 201 211'),
    ...face(z > half, 3, '021 011 111 211 311 321 221 121'),
    ...face(z < -half, 3, '230 220 120 130'),
    ...face(z < -half, 3, '210 200 100 110'),
    ...face(z < -half, 3, '320 310 210 110 010 020 120 220'),
  ];
};

export type VectorsPicture = {
  /** 0 to 3 for each pixel of 320 x 200. */
  readonly pixels: Uint8Array;
  readonly colours: Vector;
  /** Lines of all faces together, for estimates. */
  readonly spans: number;
};

export const vectorsPicture = (picture: number): VectorsPicture => {
  const axes = axesAt(picture);
  const eye = axes.map((axis) => times(axis[2], away)) as [number, number, number];
  const point = pointsOf(axes);
  const faces = facesFor(eye).map(({ colour, corners }) => ({
    colour,
    spans: spansOf(corners.map((name) => point(Number(name[0]), Number(name[1]), Number(name[2])))),
  }));
  const pixels = new Uint8Array(320 * 200);
  faces.forEach(({ colour, spans }) =>
    spans.forEach(({ y, from, to }) => {
      if (to > from) pixels.fill(colour, y * 320 + from, y * 320 + to);
    }));
  const shade = (index: number): number => {
    const [x, y, z] = axes[index] ?? [0, 0, 0];
    const straight = Math.floor((x * light[0] + y * light[1] + z * light[2]) / 65536);
    const seen = (eye[index] ?? 0) < 0 ? -straight : straight;
    return ramp[Math.min(15, Math.floor(Math.max(0, seen + 1024) / 128))] ?? 0;
  };
  return { pixels, colours: [shade(0), shade(1), shade(2)], spans: faces.reduce((sum, { spans }) => sum + spans.length, 0) };
};

type Text = { readonly width: number; readonly height: number; readonly pixels: readonly number[] };

/** Below the cross, in the letters and colours of the title. */
const solidText = ((): Text => {
  const strip = encodeStrip('HAIL SATAN');
  const columnBytes = stripHeight * 4;
  const colourAt = (x: number, y: number): number => {
    const at = Math.floor(x / 8) * columnBytes + y * 4;
    return [0, 1, 2, 3].reduce((colour, plane) => colour | ((((strip[at + plane] ?? 0) >> (7 - (x % 8))) & 1) << plane), 0);
  };
  const lines = Array.from({ length: stripHeight }, (_, line) => line);
  const inked = Array.from({ length: (strip.length / columnBytes) * 8 }, (_, x) => x)
    .filter((x) => lines.some((y) => colourAt(x, y) !== 0));
  const [left, width] = [inked[0] ?? 0, (inked.at(-1) ?? 0) - (inked[0] ?? 0) + 1];
  const height = 1 + (lines.findLast((y) => inked.some((x) => colourAt(x, y) !== 0)) ?? 0);
  // Whole groups of 16 pixels, with the text in the middle of them.
  const wide = 32 * Math.ceil(width / 32);
  const margin = Math.floor((wide - width) / 2);
  return {
    width: wide,
    height,
    pixels: Array.from({ length: wide * height }, (_, index) => {
      const x = (index % wide) - margin;
      return x < 0 || x >= width ? 0 : colourAt(left + x, Math.floor(index / wide));
    }),
  };
})();

export const encodeSolidText = (): Buffer => {
  const { width, height, pixels } = solidText;
  return encodeTable({
    entry: 'word',
    length: (width / 16) * 4 * height,
    valueAt: (index) => {
      const [group, plane] = [Math.floor(index / 4), index % 4];
      return pixels.slice(group * 16, group * 16 + 16).reduce((word, colour) => (word << 1) | ((colour >> plane) & 1), 0) << 16 >> 16;
    },
  });
};

export type SolidPicture = { readonly pixels: Uint8Array; readonly palette: readonly number[] };

/** What src/effects/solid.s shows: the cross, and the text. */
export const solidPicture = (picture: number): SolidPicture => {
  const { pixels, colours } = vectorsPicture(picture);
  const { width, height, pixels: text } = solidText;
  const all = Uint8Array.from(pixels);
  text.forEach((colour, index) => {
    if (colour === 0) return;
    all[(vectorsLines + Math.floor(index / width)) * 320 + (320 - width) / 2 + (index % width)] = colour;
  });
  return { pixels: all, palette: logoPalette.map((colour, index) => colours[index - 1] ?? colour) };
};
export const solidTextSize = { width: solidText.width, height: solidText.height } as const;
