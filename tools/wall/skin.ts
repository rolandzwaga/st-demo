/**
 * The wall that isn't a wall: a skin, stretched over what presses against it from behind, as heights above the wall. Hands
 * first, and then a face that screams. x goes to the right, y up, and a unit is 100 pixels. Pure.
 */

import { lightPlaces, view } from '../face/way.ts';

const { width, height } = view;
const pixels = width * height;
const scale = 100;

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const smooth = (t: number): number => {
  const v = clamp(t, 0, 1);
  return v * v * (3 - 2 * v);
};
const over = (t: number, from: number, to: number): number => smooth((t - from) / (to - from));
/** The higher one, with a soft seam. */
const most = (a: number, b: number, k: number): number => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + (h * h * k) / 4;
};

/** How high something is at a place. */
type Shape = (x: number, y: number) => number;
const nothing = -9;

/** A stick with round ends, from a to b. */
const stick = (
  x: number, y: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb: number,
): number => {
  const [dx, dy] = [bx - ax, by - ay];
  const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
  const r = ra + (rb - ra) * t;
  const far = Math.hypot(x - ax - dx * t, y - ay - dy * t);
  return far >= r ? nothing : az + (bz - az) * t + Math.sqrt(r * r - far * far);
};
const dome = (x: number, y: number, cx: number, cy: number, cz: number, a: number, b: number, c: number): number => {
  const k = ((x - cx) / a) ** 2 + ((y - cy) / b) ** 2;
  return k >= 1 ? nothing : cz + c * Math.sqrt(1 - k);
};
const bump = (x: number, y: number, cx: number, cy: number, a: number, b: number): number =>
  Math.exp(-(((x - cx) / a) ** 2) - ((y - cy) / b) ** 2);

/** A hand with its palm to the wall, the fingers up and spread. The more it is curled, the further its tips are in front. */
const fingers = [[-0.23, 0.2, -0.42, 0.6], [-0.09, 0.28, -0.15, 0.8], [0.07, 0.28, 0.12, 0.82], [0.21, 0.2, 0.36, 0.66]] as const;
const handShape = (curl: number): Shape => (x, y) => {
  const palm = [
    dome(x, y, 0.17, -0.12, -0.04, 0.16, 0.24, 0.19), dome(x, y, -0.17, -0.16, -0.05, 0.15, 0.2, 0.17),
  ].reduce((h, each) => most(h, each, 0.04), dome(x, y, 0, 0, -0.06, 0.33, 0.37, 0.18));
  const knuckle = -0.03 + 0.05 * curl;
  const long = 1 - 0.18 * curl;
  const spread = fingers.reduce((h, [ax, ay, bx, by]) => {
    const [mx, my] = [ax + (bx - ax) * 0.5, ay + (by - ay) * 0.52];
    const [tx, ty] = [ax + (bx - ax) * long, ay + (by - ay) * long];
    return most(most(h, stick(x, y, ax, ay, 0.02, mx, my, knuckle, 0.085, 0.07), 0.03),
      stick(x, y, mx, my, knuckle, tx, ty, 0.1 + 0.13 * curl, 0.07, 0.066), 0.03);
  }, palm);
  const thumb = most(most(spread, stick(x, y, 0.24, -0.1, 0.02, 0.44, 0.13, 0.02, 0.1, 0.08), 0.04),
    stick(x, y, 0.44, 0.13, 0.02, 0.55, 0.33, 0.12 + 0.1 * curl, 0.08, 0.066), 0.03);
  return most(thumb, stick(x, y, 0, -0.3, -0.12, 0.02, -0.95, -0.4, 0.2, 0.19), 0.08);
};

/** A head, about 2 high, and how far its mouth is open, 0 to 1. */
const headShape = (open: number): Shape => (side, y) => {
  const x = Math.abs(side);
  const jaw = open * 0.2;
  const skull = most(dome(x, y, 0, 0.26, -0.3, 0.76, 0.86, 0.8), dome(x, y, 0, -0.4 - jaw * 0.7, -0.24, 0.52, 0.66 + jaw * 0.6, 0.66), 0.22);
  const hollows = 0.3 * bump(x, y, 0.27, 0.1, 0.17, 0.13) + 0.12 * bump(x, y, 0.7, 0.35, 0.16, 0.24) + 0.2 * bump(x, y, 0.44, -0.36, 0.15, 0.24);
  // The brows are low in the middle.
  const brows = 0.13 * Math.exp(-(((y - 0.27 - x * 0.22 + x * x * 0.3) / 0.075) ** 2)) * (1 - smooth((x - 0.35) / 0.25)) * (0.75 + 0.25 * smooth(x / 0.15));
  const cheeks = 0.12 * bump(x, y, 0.47, -0.09, 0.17, 0.09);
  const down = clamp((0.24 - y) / 0.42, 0, 1);
  const nose = (0.05 + 0.27 * down) * Math.exp(-((x / (0.06 + 0.05 * down)) ** 2)) * (1 - smooth((-0.17 - y) / 0.07)) * smooth((0.36 - y) / 0.14)
    + 0.1 * bump(x, y, 0.115, -0.15, 0.05, 0.06);
  const [wide, high, middle] = [0.23 + open * 0.02, 0.025 + open * 0.27, -0.47 - open * 0.17];
  const ring = Math.hypot(x / (wide + 0.05), (y - middle) / (high + 0.05));
  const lips = 0.07 * Math.exp(-(((ring - 1) / 0.2) ** 2));
  const mouth = (0.08 + 0.85 * open) * Math.exp(-(Math.hypot(x / wide, (y - middle) / high) ** 4));
  return skull - hollows + brows + cheeks + nose + lips - mouth + 0.1 * bump(x, y, 0, -0.93 - jaw * 1.3, 0.24, 0.13);
};

type Place = { readonly x: number; readonly y: number; readonly turn: number; readonly size: number; readonly isLeft?: boolean };
const heightsOf = (shape: Shape, { x, y, turn, size, isLeft }: Place): Float32Array => {
  const [s, c] = [Math.sin(turn), Math.cos(turn)];
  return Float32Array.from({ length: pixels }, (_, index) => {
    const [px, py] = [((index % width) + 0.5 - width / 2) / scale - x, (height / 2 - Math.floor(index / width) - 0.5) / scale - y];
    const [qx, qy] = [(px * c + py * s) / size, (py * c - px * s) / size];
    return shape(isLeft === true ? -qx : qx, qy) * size;
  });
};

const blurred = (from: Float32Array, wide: number): Float32Array => {
  const reach = Math.ceil(wide * 2.5);
  const weights = Array.from({ length: 2 * reach + 1 }, (_, index) => Math.exp(-(((index - reach) / wide) ** 2) / 2));
  const sum = weights.reduce((all, each) => all + each, 0);
  const pass = (h: Float32Array, dx: number, dy: number): Float32Array => Float32Array.from(h, (_, index) => {
    const [x, y] = [index % width, Math.floor(index / width)];
    return weights.reduce((all, weight, at) =>
      all + weight * (h[clamp(y + (at - reach) * dy, 0, height - 1) * width + clamp(x + (at - reach) * dx, 0, width - 1)] ?? 0), 0) / sum;
  });
  return pass(pass(from, 1, 0), 0, 1);
};

/**
 * The skin. It is sucked onto what is behind it: it bends the same everywhere, by `pull`, unless something holds it up. Found by
 * over-relaxation, which is a step towards the mean of the neighbours, and a bit further, over and over.
 */
const stretched = (behind: Float32Array, pull: number): Float32Array => {
  const h = Float32Array.from(behind);
  const bend = pull / (scale * scale);
  const at = (index: number): number => h[index] ?? 0;
  for (let turn = 0; turn < 170; turn += 1) for (const odd of [0, 1]) for (let y = 0; y < height; y += 1) {
    const [up, down] = [y === 0 ? 0 : -width, y === height - 1 ? 0 : width];
    for (let x = (y + odd) % 2; x < width; x += 2) {
      const index = y * width + x;
      const mean = (at(index + up) + at(index + down) + at(x === 0 ? index : index - 1) + at(x === width - 1 ? index : index + 1) - bend) / 4;
      h[index] = Math.max(behind[index] ?? 0, at(index) + 1.86 * (mean - at(index)));
    }
  }
  return h;
};

/** What presses against the wall, and how far it is behind it at a time from 0 to 1. */
type Presser = { readonly heights: (t: number) => Float32Array; readonly behind: (t: number) => number };
/** From when to when it comes how much closer. */
type Push = readonly [from: number, to: number, much: number];
const hand = (place: Place, curl: number, ...pushes: readonly Push[]): Presser => {
  const heights = blurred(heightsOf(handShape(curl), place).map((h) => Math.max(h, -1.2)), 1.2);
  return { heights: () => heights, behind: (t) => 0.36 - pushes.reduce((sum, [from, to, much]) => sum + over(t, from, to) * much, 0) };
};

export type Act = 'hands' | 'scream';
/** All hands go back at the end. */
const away: Push = [0.88, 1, -0.7];
/** When each hand begins to press, in the order in which they come. */
export const handTimes = [0.02, 0.2, 0.38, 0.44, 0.52, 0.56, 0.6] as const;
const [first, second, third, fourth, fifth, sixth, seventh] = handTimes;
const acts: Readonly<Record<Act, () => { readonly pull: number; readonly pressers: readonly Presser[] }>> = {
  hands: () => ({ pull: 3.4, pressers: [
    hand({ x: -0.72, y: -0.42, turn: 0.18, size: 1.05 }, 0.6, [first, 0.2, 0.3], [0.22, 0.3, -0.08], [0.32, 0.42, 0.1], [0.6, 0.75, 0.08], away),
    hand({ x: 0.74, y: 0.1, turn: -0.22, size: 1.1, isLeft: true }, 0.8, [second, 0.36, 0.34], [0.6, 0.75, 0.08], away),
    hand({ x: -1.6, y: 0.35, turn: 0.45, size: 0.86 }, 0.4, [third, 0.52, 0.32], [0.62, 0.76, 0.06], away),
    hand({ x: 1.66, y: -0.6, turn: -0.35, size: 0.9, isLeft: true }, 0.9, [fourth, 0.58, 0.34], [0.62, 0.76, 0.06], away),
    hand({ x: -0.3, y: 0.72, turn: 2.9, size: 0.8 }, 0.7, [fifth, 0.64, 0.33], [0.64, 0.78, 0.05], away),
    hand({ x: 0.12, y: -0.98, turn: -0.06, size: 0.82, isLeft: true }, 0.5, [sixth, 0.7, 0.33], [0.7, 0.8, 0.04], away),
    hand({ x: 1.72, y: 0.72, turn: -0.75, size: 0.72, isLeft: true }, 0.6, [seventh, 0.72, 0.32], away),
  ] }),
  scream: () => ({ pull: 9, pressers: [
    {
      heights: (t) => {
        const open = 0.08 + 0.92 * over(t, 0.5, 0.66) - 0.35 * over(t, 0.72, 0.78) + 0.35 * over(t, 0.8, 0.88);
        const place = { x: 0.05 * Math.sin(t * 9), y: 0.1, turn: 0.1 - 0.16 * over(t, 0.3, 0.5), size: 1.12 + 0.1 * over(t, 0.76, 1) };
        return blurred(heightsOf(headShape(open), place).map((h) => Math.max(h, -1.2)), 1.2);
      },
      behind: (t) => 0.95 - 0.62 * over(t, 0, 0.36) - 0.2 * over(t, 0.48, 0.64) + 0.06 * over(t, 0.7, 0.76) - 0.32 * over(t, 0.78, 1),
    },
    hand({ x: -1.45, y: -0.3, turn: 0.3, size: 1.1 }, 0.8, [0.36, 0.5, 0.34], [0.78, 1, 0.1]),
    hand({ x: 1.46, y: -0.2, turn: -0.32, size: 1.1, isLeft: true }, 0.8, [0.42, 0.56, 0.34], [0.78, 1, 0.1]),
  ] }),
};

/** So far away that a bare line of the wall has one brightness: all groups of its pixels are for what presses. */
const lamp = [-4.6, 4, 4.3] as const;
const lampFar = Math.hypot(...lamp);
const across = Math.hypot(lamp[0], lamp[1]);

const lightOf = (h: Float32Array): Float32Array => {
  const at = (x: number, y: number): number => h[clamp(y | 0, 0, height - 1) * width + clamp(x | 0, 0, width - 1)] ?? 0;
  const [lx, ly, lz] = lamp;
  // Halfway between the lamp and the viewer: where wet skin shines.
  const shiny = [lx / lampFar, ly / lampFar, lz / lampFar + 1] as const;
  const shinyFar = Math.hypot(...shiny);
  return Float32Array.from({ length: pixels }, (_, index) => {
    const [x, y, z] = [index % width, Math.floor(index / width), h[index] ?? 0];
    const [gx, gy] = [((at(x + 1, y) - at(x - 1, y)) * scale) / 2, ((at(x, y - 1) - at(x, y + 1)) * scale) / 2];
    const long = Math.hypot(gx, gy, 1);
    const [nx, ny, nz] = [-gx / long, -gy / long, 1 / long];
    // Towards the lamp, over the skin: a soft shadow if something comes near.
    let seen = 1;
    for (let step = 2; step < 120 && seen > 0; step += 2) {
      const part = step / scale / across;
      seen = Math.min(seen, 1 + ((z + lz * part - at(x + lx * part * scale, y - ly * part * scale)) * 9) / (0.1 + part * lampFar));
    }
    const shown = clamp(seen, 0, 1);
    const facing = Math.max(0, (nx * lx + ny * ly + nz * lz) / lampFar);
    const reflex = Math.max(0, (nx * shiny[0] + ny * shiny[1] + nz * shiny[2]) / shinyFar) ** 34;
    // A bare wall is dark, and what turns to the lamp gets bright quickly. A little light comes from the other side.
    const other = Math.max(0, nx * 0.8 - ny * 0.45 - 0.1) * 0.2;
    return clamp((facing ** 2.1 * (0.12 + 0.88 * shown) * 0.72 + reflex * 0.38 * shown) * 0.8 + other, 0, 1) ** 0.85;
  });
};

/** How bright each pixel is, 0 to 1, for each of `lightPlaces` times. */
export const lightOfAct = (act: Act): Float32Array => {
  const { pull, pressers } = acts[act]();
  const light = new Float32Array(pixels * lightPlaces);
  for (let time = 0; time < lightPlaces; time += 1) {
    const t = time / (lightPlaces - 1);
    const now = pressers.map(({ heights, behind }) => [heights(t), behind(t)] as const);
    const behind = Float32Array.from({ length: pixels }, (_, index) => now.reduce((h, [heights, far]) => Math.max(h, (heights[index] ?? 0) - far), 0));
    lightOf(blurred(stretched(behind, pull), 1.1)).forEach((value, index) => {
      light[index * lightPlaces + time] = value;
    });
  }
  return light;
};
