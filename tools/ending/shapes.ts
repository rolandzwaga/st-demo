/** Distance fields, and what else the pictures of the last part are drawn with. Pure. */

export type Point = readonly [x: number, y: number, z: number];
/** How far a point is from something; less than 0 inside of it. */
export type Field = (x: number, y: number, z: number) => number;
/** A stick from one point to the other, with a radius at each end. */
export type Stick = readonly [from: Point, to: Point, before: number, after: number];

export const clamp = (value: number, low: number, high: number): number => (value < low ? low : value > high ? high : value);
export const smooth = (part: number): number => {
  const v = clamp(part, 0, 1);
  return v * v * (3 - 2 * v);
};
export const chance = (n: number): number => {
  const s = Math.sin(n * 127.1 + 3.7) * 43758.5453;
  return s - Math.floor(s);
};
export const noise = (x: number, y: number): number => {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [smooth(x - i), smooth(y - j)];
  const at = (a: number, b: number): number => chance(a * 57.3 + b * 131.7);
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
};

/** Union, and what is left when something is cut out, with a soft seam. */
export const add = (a: number, b: number, seam: number): number => {
  const h = Math.max(seam - Math.abs(a - b), 0) / seam;
  return Math.min(a, b) - (h * h * seam) / 4;
};
export const cut = (a: number, b: number, seam: number): number => -add(-a, b, seam);
export const ellipsoid = (x: number, y: number, z: number, a: number, b: number, c: number): number => {
  const [k0, k1] = [Math.hypot(x / a, y / b, z / c), Math.hypot(x / (a * a), y / (b * b), z / (c * c))];
  return k1 === 0 ? -Math.min(a, b, c) : (k0 * (k0 - 1)) / k1;
};
export const stick = (x: number, y: number, z: number, [from, to, before, after]: Stick): number => {
  const [px, py, pz] = [x - from[0], y - from[1], z - from[2]];
  const [bx, by, bz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (before + (after - before) * t);
};
export const sticksOf = (all: readonly Stick[], seam: number): Field => (x, y, z) =>
  all.reduce((nearest, each) => add(nearest, stick(x, y, z, each), seam), 1e3);

/** Where the surface looks to. */
export const normal = (field: Field, x: number, y: number, z: number): Point => {
  const e = 0.012;
  const [nx, ny, nz] = [
    field(x + e, y, z) - field(x - e, y, z), field(x, y + e, z) - field(x, y - e, z), field(x, y, z + e) - field(x, y, z - e),
  ];
  const length = Math.hypot(nx, ny, nz) || 1;
  return [nx / length, ny / length, nz / length];
};

const pattern = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((rank) => (rank + 0.5) / 16);
/** A shade between whole numbers as a pattern of both. */
export const dithered = (value: number, x: number, y: number): number =>
  Math.floor(value) + (value - Math.floor(value) > (pattern[(y & 3) * 4 + (x & 3)] ?? 0) ? 1 : 0);

/** A picture: 0 is transparent, or black in the sky; the rest are its inks. */
export type Ink = { readonly width: number; readonly height: number; readonly pixels: Uint8Array };

export const mirrored = ({ width, height, pixels }: Ink): Ink =>
  ({ width, height, pixels: pixels.map((_, at) => pixels[at - 2 * (at % width) + width - 1] ?? 0) });
