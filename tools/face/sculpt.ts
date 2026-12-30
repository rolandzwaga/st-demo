/**
 * The demon's head, as a distance field: how far a point is from the nearest stone. x goes to the right, y up, and z towards the
 * viewer; the head is about 2 units high. The left half mirrors the right one. Pure.
 */

export type V = readonly [number, number, number];

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
/** Union, intersection of the outside, with a soft seam. */
const add = (a: number, b: number, k: number): number => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};
const cut = (a: number, b: number, k: number): number => -add(-a, b, k);

const ellipsoid = (x: number, y: number, z: number, c: V, r: V): number => {
  const [a, b, d] = [(x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]];
  const k0 = Math.hypot(a, b, d);
  const k1 = Math.hypot(a / r[0], b / r[1], d / r[2]);
  return k1 === 0 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
};
/** A stick that is thicker at one end. */
const stick = (x: number, y: number, z: number, a: V, b: V, ra: number, rb: number): number => {
  const [px, py, pz] = [x - a[0], y - a[1], z - a[2]];
  const [bx, by, bz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t);
};

// Noise.
const hash = (x: number, y: number, z: number): number => {
  let h = (x * 374761393 + y * 668265263 + z * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
const noise = (x: number, y: number, z: number): number => {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const s = (t: number): number => t * t * (3 - 2 * t);
  const [u, v, w] = [s(x - i), s(y - j), s(z - k)];
  const l = (a: number, b: number, t: number): number => a + (b - a) * t;
  return l(
    l(l(hash(i, j, k), hash(i + 1, j, k), u), l(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v),
    l(l(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), l(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w) - 0.5;
};
const rough = (x: number, y: number, z: number): number =>
  noise(x * 5, y * 5, z * 5) * 0.5 + noise(x * 11, y * 11, z * 11) * 0.3 + noise(x * 24, y * 24, z * 24) * 0.2;

// The horns: a curve through points, with rings.
const hornPoints: readonly V[] = [
  [0.36, 0.86, 0.42], [0.62, 1.12, 0.5], [0.98, 1.22, 0.46], [1.34, 1.08, 0.36], [1.56, 0.74, 0.3], [1.58, 0.34, 0.34],
  [1.4, 0.0, 0.46], [1.12, -0.1, 0.62], [0.98, 0.1, 0.78],
];
const spline = (points: readonly V[], t: number): V => {
  const at = clamp(t, 0, 0.99999) * (points.length - 1);
  const i = Math.floor(at);
  const f = at - i;
  const p = (n: number): V => points[clamp(n, 0, points.length - 1)] as V;
  const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
  const axis = (n: 0 | 1 | 2): number =>
    0.5 * (2 * b[n] + (c[n] - a[n]) * f + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * f * f + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * f * f * f);
  return [axis(0), axis(1), axis(2)];
};
const hornSteps = 150;
const horn = Array.from({ length: hornSteps + 1 }, (_, i) => spline(hornPoints, i / hornSteps));
const hornRadius = (t: number): number => 0.25 * (1 - t) ** 0.75 + 0.012;
const hornAt = (x: number, y: number, z: number): number => {
  // Far away it does not matter how far.
  const near = Math.min(Math.hypot(x - 0.95, y - 0.55) - 1.05, 9);
  if (near > 0.3) return near;
  let [best, where] = [1e9, 0];
  for (let i = 0; i < hornSteps; i += 1) {
    const [a, b] = [horn[i] as V, horn[i + 1] as V];
    const [px, py, pz] = [x - a[0], y - a[1], z - a[2]];
    const [bx, by, bz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
    const d = Math.hypot(px - bx * t, py - by * t, pz - bz * t) - hornRadius((i + t) / hornSteps);
    if (d < best) [best, where] = [d, (i + t) / hornSteps];
  }
  // Rings that get closer to each other towards the tip.
  const phase = 17 * where ** 1.1;
  const ring = Math.abs(((phase % 1) + 1) % 1 - 0.5) * 2;
  return best + 0.034 * (1 - where) * (0.5 + 0.5 * Math.cos(ring * Math.PI)) ** 1.5 - 0.012;
};

// Teeth, along the opening of the mouth.
const mouth = { y: -0.6, z: 0.5, wide: 0.42, high: 0.23 };
type Tooth = { readonly from: V; readonly to: V; readonly r: number };
const teeth: readonly Tooth[] = [
  // Upper: angle from the middle, length, thickness.
  ...([[0.07, 0.13, 0.05], [0.2, 0.15, 0.05], [0.34, 0.3, 0.062], [0.5, 0.13, 0.045], [0.66, 0.1, 0.04]] as const).map(([a, long, r]): Tooth => {
    const x = Math.sin(a) * 0.62;
    const z = 0.34 + Math.cos(a) * 0.43;
    const y = mouth.y + 0.19 - 0.1 * (a / 0.7) ** 2;
    return { from: [x, y, z], to: [x * 0.96, y - long, z + 0.02], r };
  }),
  ...([[0.06, 0.09, 0.042], [0.17, 0.1, 0.042], [0.29, 0.21, 0.052], [0.43, 0.1, 0.04]] as const).map(([a, long, r]): Tooth => {
    const x = Math.sin(a) * 0.56;
    const z = 0.28 + Math.cos(a) * 0.43;
    const y = mouth.y - 0.22 + 0.1 * (a / 0.6) ** 2;
    return { from: [x, y, z], to: [x * 0.98, y + long, z + 0.02], r };
  }),
];

/** The ball of an eye. */
export const eye = { x: 0.35, y: 0.14, z: 0.5, r: 0.135 } as const;

/** Without its rough surface. */
const smooth = (sx: number, y: number, z: number): number => {
  const x = Math.abs(sx);
  // Skull and jaw.
  let d = add(ellipsoid(x, y, z, [0, 0.5, -0.2], [0.78, 0.88, 0.86]), ellipsoid(x, y, z, [0, -0.5, 0.0], [0.5, 0.78, 0.6]), 0.3);
  d = cut(d, ellipsoid(x, y, z, [0.82, 0.52, 0.22], [0.2, 0.26, 0.3]), 0.2);
  d = add(d, stick(x, y, z, [0, 0.62, 0.62], [0, 1.25, 0.2], 0.05, 0.07), 0.14);
  // The corner of the jaw.
  d = add(d, stick(x, y, z, [0.52, -0.42, 0.0], [0.2, -1.08, 0.38], 0.15, 0.13), 0.2);
  // Cheekbones, sharp, and hollow cheeks below them.
  d = add(d, stick(x, y, z, [0.34, -0.1, 0.6], [0.7, 0.14, 0.2], 0.1, 0.1), 0.12);
  d = cut(d, ellipsoid(x, y, z, [0.6, -0.36, 0.5], [0.19, 0.3, 0.3]), 0.14);
  // Brows, low in the middle.
  d = add(d, stick(x, y, z, [0.1, 0.24, 0.77], [0.42, 0.42, 0.68], 0.1, 0.125), 0.1);
  d = add(d, stick(x, y, z, [0.42, 0.42, 0.68], [0.72, 0.46, 0.3], 0.125, 0.07), 0.1);
  // The frown: two folds, and more above them.
  d = cut(d, stick(x, y, z, [0.055, 0.3, 0.86], [0.1, 0.62, 0.74], 0.028, 0.012), 0.05);
  for (let i = 0; i < 3; i += 1) {
    const h = 0.66 + i * 0.12;
    d = cut(d, stick(x, y, z, [0.0, h - 0.05, 0.74 - i * 0.05], [0.42, h + 0.09, 0.53 - i * 0.05], 0.02, 0.008), 0.05);
  }
  // Sockets, and what is in them.
  d = cut(d, ellipsoid(x, y, z, [0.36, 0.13, 0.72], [0.235, 0.12, 0.3]), 0.07);
  const slant = (x - eye.x) * 0.42;
  const ball = Math.hypot(x - eye.x, y - eye.y, z - eye.z) - eye.r;
  d = add(d, ball, 0.03);
  // Closed lids: a line across the eye, and folds.
  const across = y - eye.y - slant + 0.035 + ((x - eye.x) * 2.2) ** 2 * 0.22;
  if (ball < 0.06) d += 0.024 * Math.exp(-((across / 0.013) ** 2)) - 0.012 * Math.exp(-(((across - 0.045) / 0.02) ** 2));
  // Bags below them.
  d = add(d, stick(x, y, z, [0.2, 0.02, 0.68], [0.52, 0.06, 0.52], 0.022, 0.018), 0.05);
  // Nose: a short, broad one, with a ridge.
  d = add(d, stick(x, y, z, [0, 0.3, 0.72], [0, -0.1, 0.96], 0.085, 0.105), 0.09);
  d = add(d, ellipsoid(x, y, z, [0.13, -0.15, 0.82], [0.1, 0.085, 0.15]), 0.05);
  d = add(d, stick(x, y, z, [0, -0.14, 0.84], [0, -0.36, 0.84], 0.085, 0.07), 0.06);
  d = cut(d, ellipsoid(x, y, z, [0.085, -0.225, 0.95], [0.052, 0.045, 0.14]), 0.03);
  // Its sides are pulled up: the wrinkles of a snarl.
  for (let i = 0; i < 4; i += 1) {
    const h = 0.17 - i * 0.075;
    d = cut(d, stick(x, y, z, [0.05, h + 0.05, 0.93 - i * -0.03], [0.2, h - 0.05, 0.74], 0.016, 0.008), 0.035);
  }
  // From the nose around the mouth.
  d = add(d, stick(x, y, z, [0.2, -0.16, 0.76], [0.46, -0.46, 0.55], 0.065, 0.075), 0.08);
  d = add(d, stick(x, y, z, [0.46, -0.46, 0.55], [0.44, -0.78, 0.45], 0.07, 0.05), 0.1);
  d = cut(d, stick(x, y, z, [0.29, -0.16, 0.78], [0.56, -0.48, 0.54], 0.03, 0.02), 0.05);
  // The upper lip, drawn up over the fangs, and the lower one.
  d = add(d, stick(x, y, z, [0, -0.35, 0.86], [0.2, -0.33, 0.83], 0.06, 0.065), 0.06);
  d = add(d, stick(x, y, z, [0.2, -0.33, 0.83], [0.42, -0.5, 0.6], 0.065, 0.05), 0.06);
  d = add(d, stick(x, y, z, [0, -0.86, 0.72], [0.36, -0.74, 0.56], 0.065, 0.05), 0.07);
  // Open.
  d = cut(d, ellipsoid(x, y, z, [0, mouth.y - ((x / 0.4) ** 2) * -0.03, 0.72], [mouth.wide - 0.04, mouth.high, 0.42]), 0.035);
  d = cut(d, ellipsoid(x, y, z, [0, mouth.y, 0.3], [0.27, 0.17, 0.6]), 0.05);
  for (const { from, to, r } of teeth) d = add(d, stick(x, y, z, from, to, r, r * 0.12), 0.012);
  // Chin, and a beard of stone.
  d = add(d, ellipsoid(x, y, z, [0.05, -1.0, 0.6], [0.12, 0.11, 0.14]), 0.12);
  d = add(d, stick(x, y, z, [0.04, -1.02, 0.6], [0.02, -1.6, 0.6], 0.09, 0.03), 0.08);
  d = add(d, stick(x, y, z, [0.22, -0.98, 0.45], [0.15, -1.5, 0.5], 0.09, 0.02), 0.06);
  // Strands.
  if (y < -0.9) d += 0.016 * Math.min(1, (-0.9 - y) * 6) * Math.sin(x * 62 + Math.sin(y * 9) * 1.6);
  // Pointed ears.
  const ear = add(stick(x, y, z, [0.72, 0.16, 0.05], [1.16, 0.42, 0.02], 0.15, 0.02), stick(x, y, z, [0.72, 0.0, 0.05], [1.0, 0.24, 0.05], 0.1, 0.03), 0.1);
  d = add(d, cut(ear, stick(x, y, z, [0.8, 0.13, 0.22], [1.06, 0.33, 0.14], 0.08, 0.02), 0.04), 0.06);
  // Horns grow out of a rim.
  d = add(d, Math.hypot(x - 0.38, y - 0.86, z - 0.4) - 0.27, 0.1);
  d = add(d, hornAt(x, y, z), 0.05);
  return d;
};

/** The head as it is carved. */
export const distance = (x: number, y: number, z: number): number => {
  const far = smooth(x, y, z);
  return far < 0.1 ? far + rough(x, y, z) * 0.02 : far;
};
