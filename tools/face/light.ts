/**
 * How the face looks in the light of the flame, and what the ST can show of it. Every line sorts its pixels into 14 groups
 * that get bright and dark together, wherever the flame is. The picture is the numbers of the groups, and never changes. Only the
 * 14 colours of a line do. Pure, but takes minutes of computing: tools/face/cli.ts.
 */

import { distance } from './sculpt.ts';
import { flameAt, lightPlaces, middle, scale, view } from './way.ts';

const { width, height } = view;
const places = lightPlaces;
export const groups = 14;
/** The colours of line y are those of row y - 1. The first line has those of the second. */
export const rows = 273;
export const rowOf = (y: number): number => Math.min(rows - 1, Math.max(0, y - 1));
/** At this one the bottom border is opened, and there is no time for the last 8 colours (src/effects/face.s). */
export const busyRow = 228;
const lateGroups = 6;
/** A brightness is 0 to 31. */
export const brightest = 31;

/** Behind the head there is nothing, so far away. */
const behind = -0.25;

/** For the pixels of some lines: how near it is, and the direction it faces. */
export const geometryOf = (from: number, to: number): Float32Array => {
  const out = new Float32Array((to - from) * width * 4);
  for (let line = from; line < to; line += 1) {
    for (let column = 0; column < width; column += 1) {
      const [x, y] = [(column + 0.5 - middle.x) / scale, (middle.y - line - 0.5) / scale];
      let z = 1.6;
      for (let step = 0; step < 160 && z > behind; step += 1) {
        const far = distance(x, y, z);
        if (far < 0.0008) break;
        z -= far * 0.7;
      }
      if (z <= behind) {
        out.set([behind, 0, 0, 0], ((line - from) * width + column) * 4);
        continue;
      }
      const e = 0.003;
      const normal = [
        distance(x + e, y, z) - distance(x - e, y, z), distance(x, y + e, z) - distance(x, y - e, z),
        distance(x, y, z + e) - distance(x, y, z - e),
      ];
      const long = Math.hypot(...normal) || 1;
      out.set([z, ...normal.map((axis) => axis / long)], ((line - from) * width + column) * 4);
    }
  }
  return out;
};

const flames = Array.from({ length: places }, (_, place) => flameAt(place / (places - 1)));

/** For the pixels of some lines: their brightness, 0 to 1, for each place of the flame. */
export const lightOf = (geometry: Float32Array, from: number, to: number): Float32Array => {
  const at = (index: number): number => geometry[index] ?? 0;
  const near = (column: number, line: number): number =>
    at((Math.min(height - 1, Math.max(0, line | 0)) * width + Math.min(width - 1, Math.max(0, column | 0))) * 4);
  // How open each pixel is: corners and the throat stay dark.
  const directions = Array.from({ length: 12 }, (_, turn) => [Math.cos((turn * Math.PI) / 6), Math.sin((turn * Math.PI) / 6)] as const);
  const openness = (column: number, line: number, z: number): number =>
    1 - directions.reduce((sum, [dx, dy]) => sum + Math.min(1, Math.max(0,
      ...[2, 4, 7, 11, 16, 23].map((step) => ((near(column + dx * step, line + dy * step) - z) * scale) / step)) / 2.2), 0) / directions.length;

  const light = new Float32Array((to - from) * width * places);
  for (let line = from; line < to; line += 1) {
    for (let column = 0; column < width; column += 1) {
      const pixel = (line * width + column) * 4;
      const [z, nx, ny, nz] = [at(pixel), at(pixel + 1), at(pixel + 2), at(pixel + 3)];
      if (z <= behind) continue;
      const [x, y] = [(column + 0.5 - middle.x) / scale, (middle.y - line - 0.5) / scale];
      const open = Math.max(0, openness(column, line, z)) ** 1.6;
      flames.forEach(([fx, fy, fz], place) => {
        const [dx, dy, dz] = [fx - x, fy - y, fz - z];
        const far = Math.hypot(dx, dy, dz);
        const facing = (dx * nx + dy * ny + dz * nz) / far;
        let direct = 0;
        if (facing > 0) {
          // Towards the flame, over the land that the picture is: a soft shadow if something comes near.
          const steps = Math.min(90, Math.ceil((Math.hypot(dx, dy) * scale) / 1.6));
          let seen = 1;
          for (let step = 2; step < steps && seen > 0; step += 1) {
            const part = step / steps;
            const above = z + dz * part - near(column + dx * part * scale, line - dy * part * scale);
            seen = Math.min(seen, 0.5 + (above * 7) / (far * part + 0.12));
          }
          direct = (Math.max(0, seen) * (0.75 * facing + 0.25 * facing ** 10) * 1.5) / (0.32 + (far / 0.98) ** 3);
        }
        light[((line - from) * width + column) * places + place] = Math.min(1, direct * open) ** 0.62;
      });
    }
  }
  return light;
};

export type Grouped = {
  /** For each pixel 0, which is black, or 1 more than its group. */
  readonly picture: Uint8Array;
  /** For each place, row and group the brightness. */
  readonly levels: Uint8Array;
};

/** Pixels that no light reaches. */
const darkest = 0.045;
/** What a group has in common with the same one in the line above counts as much as so many pixels. */
const tradition = 5;
/** How much of what is wrong with a pixel its neighbours make good. */
const [kept, mostWrong] = [0.8, 0.12] as const;

export const groupsOf = (light: Float32Array): Grouped => {
  const at = (index: number): number => light[index] ?? 0;
  const isBlack = Uint8Array.from({ length: width * height }, (_, pixel) => {
    for (let place = 0; place < places; place += 1) if (at(pixel * places + place) >= darkest) return 0;
    return 1;
  });
  const colours = new Float32Array(rows * groups * places);
  const colour = (index: number): number => colours[index] ?? 0;
  /** How far a brightness is from that of a group, for all places together, or `least` if it is further. */
  const apart = (pixel: Float32Array, from: number, group: number, least: number): number => {
    let sum = 0;
    for (let place = 0; place < places && sum < least; place += 1) sum += ((pixel[from + place] ?? 0) - colour(group + place)) ** 2;
    return sum;
  };

  for (let row = 0; row < rows; row += 1) {
    const line = (row + 1) * width;
    const own = row * groups * places;
    const inked = Array.from({ length: width }, (_, column) => line + column).filter((pixel) => isBlack[pixel] === 0);
    const isFixed = (group: number): boolean => row === busyRow && group >= lateGroups;
    // They begin with those of the line above, so that neighbours look alike.
    if (row > 0) colours.copyWithin(own, own - groups * places, own);
    else {
      const sum = (pixel: number): number => light.subarray(pixel * places, (pixel + 1) * places).reduce((all, each) => all + each, 0);
      const sorted = inked.toSorted((one, other) => sum(one) - sum(other));
      for (let group = 0; group < groups; group += 1) {
        const pixel = sorted[Math.floor(((group + 0.5) / groups) * sorted.length)] ?? 0;
        colours.set(light.subarray(pixel * places, (pixel + 1) * places), own + group * places);
      }
    }
    if (inked.length === 0) continue;
    const above = colours.slice(own, own + groups * places);
    for (let turn = 0; turn < 14; turn += 1) {
      const count = new Float64Array(groups);
      const total = new Float64Array(groups * places);
      let [worst, worstPixel] = [-1, 0];
      for (const pixel of inked) {
        let [least, best] = [Infinity, 0];
        for (let group = 0; group < groups; group += 1) {
          const wrong = apart(light, pixel * places, own + group * places, least);
          if (wrong < least) [least, best] = [wrong, group];
        }
        if (least > worst) [worst, worstPixel] = [least, pixel];
        count[best] = (count[best] ?? 0) + 1;
        for (let place = 0; place < places; place += 1) total[best * places + place] = (total[best * places + place] ?? 0) + at(pixel * places + place);
      }
      const old = row > 0 ? tradition : 0;
      for (let group = 0; group < groups; group += 1) {
        const many = count[group] ?? 0;
        if (isFixed(group)) continue;
        // One that nobody wants takes the pixel that fits worst.
        if (many === 0) colours.set(light.subarray(worstPixel * places, (worstPixel + 1) * places), own + group * places);
        else for (let place = 0; place < places; place += 1) {
          const index = group * places + place;
          colours[own + index] = ((total[index] ?? 0) + old * (above[index] ?? 0)) / (many + old);
        }
      }
    }
  }

  // Which group each pixel gets: what is wrong with one its neighbours make good, for all places of the flame together.
  const picture = new Uint8Array(width * height);
  const errors = [0, 1].map(() => new Float32Array((width + 2) * places)) as [Float32Array, Float32Array];
  const wanted = new Float32Array(places);
  const pass = (line: Float32Array, column: number, place: number, part: number): void => {
    const index = (column + 1) * places + place;
    line[index] = (line[index] ?? 0) + part;
  };
  for (let y = 0; y < height; y += 1) {
    const [now, next] = y % 2 === 0 ? errors : [errors[1], errors[0]];
    next.fill(0);
    const own = rowOf(y) * groups * places;
    const way = y % 2 === 0 ? 1 : -1;
    for (let step = 0; step < width; step += 1) {
      const column = way === 1 ? step : width - 1 - step;
      const pixel = y * width + column;
      if (isBlack[pixel] === 1) continue;
      for (let place = 0; place < places; place += 1) wanted[place] = at(pixel * places + place) + (now[(column + 1) * places + place] ?? 0) * kept;
      let [least, best] = [Infinity, 0];
      for (let group = 0; group < groups; group += 1) {
        const wrong = apart(wanted, 0, own + group * places, least);
        if (wrong < least) [least, best] = [wrong, group];
      }
      picture[pixel] = 1 + best;
      for (let place = 0; place < places; place += 1) {
        const wrong = Math.min(mostWrong, Math.max(-mostWrong, (wanted[place] ?? 0) - colour(own + best * places + place)));
        pass(now, column + way, place, (wrong * 7) / 16);
        pass(next, column - way, place, (wrong * 3) / 16);
        pass(next, column, place, (wrong * 5) / 16);
        pass(next, column + way, place, wrong / 16);
      }
    }
  }
  const levels = Uint8Array.from({ length: places * rows * groups }, (_, index) => {
    const place = Math.floor(index / (rows * groups));
    return Math.round(brightest * Math.min(1, colour((index % (rows * groups)) * places + place)));
  });
  return { picture, levels };
};
