/**
 * What the pictures of the last part are drawn from: a moon that is a skull, over a lake of blood; the arms in it, which have
 * noticed you in the end; the hand that takes hold of the picture; and those who went before. Pure, and slow: see cli.ts.
 *
 * All but the sky have three inks: 1 is black, 3 the brightest. 0 is transparent.
 */

import { add, chance, clamp, cut, dithered, ellipsoid, noise, normal, stick, sticksOf } from './shapes.ts';
import type { Field, Ink, Point, Stick } from './shapes.ts';

export const view = { width: 320, horizon: 148 } as const;
/** From this line on there are only two planes for the sky, as the arms have the others: every other shade of the eight. */
export const mixed = 128;
export const moon = { x: 160, y: 84, radius: 74 } as const;

const skull: Field = (side, y, z) => {
  const x = Math.abs(side);
  const bones = [
    [ellipsoid(x - 0.42, y + 0.3, z - 0.45, 0.26, 0.17, 0.22), 0.16],
    [ellipsoid(x, y + 0.52, z - 0.4, 0.42, 0.3, 0.38), 0.18],
    [stick(x, y, z, [[0.12, 0.12, 0.72], [0.56, 0.16, 0.5], 0.1, 0.07]), 0.12],
  ] as const;
  const holes = [
    [ellipsoid(x - 0.32, y + 0.08, z - 0.78, 0.225, 0.2, 0.34), 0.07],
    [ellipsoid(x - 0.055, y + 0.34, z - 0.84, 0.075, 0.14, 0.24), 0.05],
    [ellipsoid(x - 0.62, y + 0.52, z - 0.35, 0.2, 0.24, 0.3), 0.1],
  ] as const;
  const head = bones.reduce((d, [bone, seam]) => add(d, bone, seam), ellipsoid(x, y - 0.14, z + 0.12, 0.8, 0.8, 0.86));
  const hollow = holes.reduce((d, [hole, seam]) => cut(d, hole, seam), head);
  if (z <= 0.3) return hollow;
  const between = Math.abs(((x + 10) % 0.112) - 0.056) > 0.045 ? -0.03 : 0.02;
  const teeth = Math.max(hollow, -Math.max(between, Math.abs(y + 0.62) - 0.16));
  return cut(teeth, Math.max(Math.abs(y + 0.63 + 0.05 * x * x) - 0.012, x - 0.34), 0.02);
};

/** How bright the sky is, 0 to 7. */
const skyLight = (x: number, y: number): number => {
  const [dx, dy] = [(x + 0.5 - moon.x) / moon.radius, -(y + 0.5 - moon.y) / moon.radius];
  const r = Math.hypot(dx, dy);
  if (r >= 1) {
    const glow = Math.max(0, 1 - (r - 1) / 1.5);
    const cloud = noise((x + 48) / 46, y / 9 + 3) * 0.6 + noise((x + 48) / 19, y / 4) * 0.4;
    return clamp(0.5 + 2.9 * glow * glow + (cloud - 0.45) * 2.4 * (0.35 + glow) + 0.4 * (y / view.horizon), 0, 4);
  }
  return moonLight(dx, dy) * (r > 0.86 && noise((x + 48) / 60 + 7, y / 5) > 0.7 ? 0.6 : 1);
};

/** How bright the moon is at a place that is less than 1 from its middle, upwards. */
const moonLight = (dx: number, dy: number): number => {
  const crater = noise(dx * 5 + 20, dy * 5 + 9) * 0.6 + noise(dx * 11, dy * 11 + 30) * 0.4;
  const [px, py] = [dx * 1.02, dy - 0.02];
  for (let [z, step] = [1.6, 0]; step < 60 && z > -1; step += 1) {
    const d = skull(px, py, z);
    if (d < 0.002) {
      const [nx, ny, nz] = normal(skull, px, py, z);
      const lit = clamp(nx * -0.45 + ny * 0.55 + nz * 0.72, 0, 1);
      const hollow = clamp((z - 0.1) / 0.55, 0, 1);
      return clamp(0.6 + 6.3 * lit * (0.25 + 0.75 * hollow) * (0.85 + 0.25 * crater), 0, 7);
    }
    z -= Math.max(0.004, d * 0.7);
  }
  return clamp(1.5 + 2.1 * Math.sqrt(1 - dx * dx - dy * dy) * (0.6 + 0.6 * crater), 0, 7);
};

/** Shades 0 to 7, and from line `mixed` on 0 to 3: each of these stands for two of the others. */
export const drawSky = (): Ink => ({
  width: view.width,
  height: view.horizon,
  pixels: Uint8Array.from({ length: view.width * view.horizon }, (_, at) => {
    const [x, y] = [at % view.width, Math.floor(at / view.width)];
    const light = skyLight(x, y);
    return y < mixed ? clamp(dithered(light, x, y), 0, 7) : clamp(dithered(Math.max(0, (light - 0.5) / 2), x, y), 0, 3);
  }),
});

/** The moon alone, as it is seen from below the surface: shades from 2 on, and around it a glow. 0 is transparent. */
export const sunken = { size: 176, radius: 62, glow: 1.4 } as const;
export const drawMoon = (): Ink => {
  const { size, radius, glow } = sunken;
  return {
    width: size,
    height: size,
    pixels: Uint8Array.from({ length: size * size }, (_, at) => {
      const [x, y] = [at % size, Math.floor(at / size)];
      const [dx, dy] = [(x + 0.5 - size / 2) / radius, -(y + 0.5 - size / 2) / radius];
      const r = Math.hypot(dx, dy);
      // It is seen in all sizes: with a regular pattern there would be another one in some of them.
      const grain = chance(x * 7.31 + y * 191.7);
      return r < 1 ? clamp(Math.floor(moonLight(dx, dy) + 0.25 + 0.5 * grain), 2, 7) : (glow - r) / (glow - 1) > grain ? 2 : 0;
    }),
  };
};

type Light = {
  readonly from: Point;
  readonly gain: number;
  readonly more: number;
  /** How much of it there is at a height. */
  readonly at: (y: number) => number;
};
type Frame = { readonly width: number; readonly height: number; readonly high: number; readonly base: number };

const eye = 2.6;

/** A field as somebody sees it who is in front of it: what comes out of the picture gets larger. */
const drawn = ({ width, height, high, base }: Frame, field: Field, { from, gain, more, at }: Light): Ink => {
  const middle = base + high * 0.6;
  const inkAt = (i: number, j: number): number => {
    const [px, py] = [((i + 0.5) / width - 0.5) * (width / height) * high, (1 - (j + 0.5) / height) * high + base];
    for (let [z, step] = [1.3, 0]; step < 46 && z > -0.7; step += 1) {
      const t = (eye - z) / eye;
      const [x, y] = [px * t, middle + (py - middle) * t];
      const d = field(x, y, z);
      if (d < 0.005) {
        const [nx, ny, nz] = normal(field, x, y, z);
        const lit = clamp(nx * from[0] + ny * from[1] + nz * from[2] + more, 0, 1);
        const wet = (noise(x * 24, y * 7) - 0.5) * 0.35;
        return 1 + clamp(dithered(lit * gain * at(y) + wet, i, j), 0, 2);
      }
      z -= Math.max(d * 0.8, 0.006);
    }
    return 0;
  };
  return { width, height, pixels: Uint8Array.from({ length: width * height }, (_, at2) => inkAt(at2 % width, Math.floor(at2 / width))) };
};

/** The arms, from the farthest to the nearest. */
export const armSizes = [[16, 27], [32, 48], [48, 74], [64, 104]] as const;
/** Pictures of an arm that opens and closes its hand, then those in which it turns to you, and how many kinds there are. */
export const [poses, turns, armKinds] = [8, 3, 2] as const;
const armFrame = ([width, height]: readonly [number, number]): Frame => ({ width, height, high: 1.75, base: 0 });

/** Too thin for what is at their ends. */
const reaching = (pose: number, kind: number): Field => {
  const turn = (pose / poses) * 2 * Math.PI;
  const curl = 0.5 + 0.5 * Math.sin(turn + kind);
  const lean = (kind - 1) * 0.16 + 0.05 * Math.sin(turn);
  const tilt = lean * 0.7 + 0.12 * Math.sin(turn + 2);
  const towards = (angle: number, length: number, from: Point): Point =>
    [from[0] + Math.sin(tilt + angle) * length, from[1] + Math.cos(tilt + angle) * length, 0];
  const [elbow, wrist]: readonly [Point, Point] = [[lean * 0.3, 0.42, 0], [lean * 1.25 + 0.05 * Math.sin(turn + 1), 1.12, 0]];
  const palm = towards(0, 0.17, wrist);
  const fingers = [[-0.42, 0.17], [-0.15, 0.2], [0.12, 0.19], [0.38, 0.15]].flatMap(([angle = 0, length = 0], finger): readonly Stick[] => {
    const root = towards(angle * 1.5, 0.13, palm);
    const middle = towards(angle * (1.1 + curl * 0.3), length, root);
    const tip = towards(angle * 0.8 + (curl - 0.35) * 0.855 * (finger < 2 ? 1 : -1), length * (1.05 - 0.35 * curl), middle);
    return [[root, middle, 0.036, 0.032], [middle, tip, 0.033, 0.014]];
  });
  const first = towards(-1.15, 0.1, wrist);
  const second = towards(-0.85 + 0.3 * curl, 0.17, first);
  return sticksOf([
    [[0, -0.3, 0], elbow, 0.1, 0.078], [elbow, wrist, 0.085, 0.052], [wrist, palm, 0.062, 0.098], ...fingers,
    [wrist, first, 0.055, 0.044], [first, second, 0.042, 0.032], [second, towards(-0.35 + 0.8 * curl, 0.13, second), 0.032, 0.014],
  ], 0.035);
};

/** The same arm when it has noticed you: the hand opens, and comes out of the picture. `far` is how far, 0 to 1. */
const seeking = (far: number, kind: number): Field => {
  const [side, lean] = [kind % 2 === 1 ? 1 : -1, (kind - 1) * 0.12];
  const elbow: Point = [lean * 0.4, 0.45, 0.02 * far];
  const wrist: Point = [lean * (1.2 - 0.8 * far), 1.12 - 0.2 * far, 0.62 * far];
  const beside = (from: Point, x: number, y: number, z: number): Point => [from[0] + x, from[1] + y, from[2] + z];
  const palm = beside(wrist, 0, 0.17, 0.07 * far);
  const fingers = [[-0.5, 0.17], [-0.17, 0.2], [0.15, 0.19], [0.48, 0.15]].flatMap(([spread = 0, length = 0]): readonly Stick[] => {
    const angle = spread * (0.8 + 0.3 * far);
    const root = beside(palm, Math.sin(angle * 1.3) * 0.13, Math.cos(angle * 1.3) * 0.11, 0);
    const middle = beside(root, Math.sin(angle) * length, Math.cos(angle) * length, 0.07 * far);
    const tip = beside(middle, Math.sin(angle * 0.8) * length * 0.85, Math.cos(angle * 0.8) * length * (0.95 - 0.35 * far), 0.17 * far);
    return [[root, middle, 0.037, 0.032], [middle, tip, 0.033, 0.013]];
  });
  const first = beside(wrist, side * 0.12, 0.06, 0.04 * far);
  const second = beside(first, side * 0.13, 0.11, 0.06 * far);
  return sticksOf([
    [[0, -0.3, 0], elbow, 0.1, 0.078], [elbow, wrist, 0.08, 0.052], [wrist, palm, 0.062, 0.1 + 0.03 * far],
    [beside(wrist, -0.06, 0.1, 0), beside(palm, -0.07, 0.06, 0), 0.04, 0.06],
    [beside(wrist, 0.06, 0.1, 0), beside(palm, 0.07, 0.06, 0), 0.04, 0.06],
    ...fingers, [wrist, first, 0.055, 0.044], [first, second, 0.042, 0.032],
    [second, beside(second, side * 0.05, 0.11, 0.08 * far), 0.032, 0.013],
  ], 0.035);
};

/** For a size and kind: its poses, and then how it turns. */
export const drawArm = (size: number, kind: number, picture: number): Ink => {
  const frame = armFrame(armSizes[size] ?? [16, 16]);
  if (picture < poses) {
    return drawn(frame, reaching(picture, kind), { from: [-0.4, 0.75, -0.3], gain: 3, more: 0.14, at: (y) => 0.45 + 0.55 * clamp(y / 1.2, 0, 1) });
  }
  const far = (picture - poses + 1) / turns;
  return drawn(frame, seeking(far, kind), {
    from: [-0.3, 0.75 - 0.3 * far, 0.1 + 0.62 * far], gain: 2.7, more: 0.02 - 0.16 * far, at: (y) => clamp((y - 0.35) / 0.55, 0.15, 1),
  });
};

/** Four fingers that come round the edge of the picture. */
export const drawGrip = (): Ink => {
  const fingers = [[0.78, 0.1], [0.98, 0.06], [0.93, 0.02], [0.66, -0.03]].map(([length = 0, up = 0], finger) => {
    const y = 1.58 - finger * 0.4;
    const [a, b, c, d]: readonly [Point, Point, Point, Point] = [
      [-1.11, y - 0.12, 0], [-0.68 + 0.05 * (finger % 2), y + up, 0.5], [-0.68 + length * 0.68, y + up * 0.6 + 0.03, 0.42],
      [-0.68 + length * 1.12, y - 0.13 - 0.02 * finger, 0.02],
    ];
    const claw: Point = [d[0] + 0.17, d[1] - 0.13, d[2] - 0.05];
    const sticks: readonly Stick[] = [[a, b, 0.1, 0.085], [b, c, 0.082, 0.07], [c, d, 0.07, 0.05], [d, claw, 0.04, 0.006]];
    const knuckles: readonly (readonly [Point, number])[] = [[b, 0.115], [c, 0.098], [d, 0.062]];
    return { sticks, knuckles };
  });
  const [bones, knuckles] = [sticksOf(fingers.flatMap((each) => each.sticks), 0.02), fingers.flatMap((each) => each.knuckles)];
  const field: Field = (x, y, z) =>
    knuckles.reduce((d, [[a, b, c], radius]) => add(d, Math.hypot(x - a, y - b, z - c) - radius, 0.05), bones(x, y, z))
    + 0.006 * Math.sin(x * 60) * Math.max(0, Math.sin(x * 6)) + 0.005 * Math.sin(y * 60 + x * 9);
  return drawn({ width: 144, height: 176, high: 1.9, base: 0 }, field, { from: [0.25, 0.92, -0.1], gain: 2.5, more: -0.18, at: () => 1 });
};

/** Those who went before hang in the deep, and their hair goes up. The nearest ones first. */
export const bodySizes = [[96, 168], [64, 98], [32, 56]] as const;
export const bodyKinds = 3;

type Limb = readonly (readonly [number, number])[];
type Pose = { readonly bow: number; readonly head: number; readonly lean: number; readonly arms: readonly [Limb, Limb] };
const hanging: readonly Pose[] = [
  { bow: 0.13, head: 0.79, lean: 0.3, arms: [[[-0.13, 0.6], [-0.4, 0.56], [-0.62, 0.7], [-0.74, 0.6]], [[0.23, 0.6], [0.44, 0.44], [0.64, 0.42], [0.76, 0.3]]] },
  { bow: 0.05, head: 0.84, lean: -0.24, arms: [[[-0.13, 0.6], [-0.3, 0.36], [-0.48, 0.18], [-0.52, 0.04]], [[0.23, 0.6], [0.5, 0.62], [0.68, 0.8], [0.79, 0.72]]] },
  { bow: 0.17, head: 0.76, lean: 0.16, arms: [[[-0.13, 0.6], [-0.38, 0.68], [-0.6, 0.62], [-0.72, 0.47]], [[0.23, 0.6], [0.36, 0.34], [0.5, 0.14], [0.52, 0]]] },
];

export const drawBody = (size: number, kind: number): Ink => {
  const [{ bow, head, lean, arms }, side] = [hanging[kind] ?? { bow: 0, head: 0, lean: 0, arms: [[], []] }, kind % 2 === 1 ? 1 : -1];
  const at = (x: number, y: number, z: number): Point => [x * side, y, z];
  const armsOf = (limb: Limb): readonly Stick[] => {
    const [a, b, c, d] = limb.map(([x, y], joint) => at(x, y, joint * 0.05));
    if (a === undefined || b === undefined || c === undefined || d === undefined) return [];
    const fingers = [-0.05, 0, 0.05].map((apart): Stick => [c, [d[0] + apart * 1.1, d[1] + apart, d[2]], 0.02, 0.007]);
    return [[a, b, 0.05, 0.04], [b, c, 0.036, 0.024], ...fingers];
  };
  const bones = sticksOf([
    [at(0, 0, 0), at(0.03, 0.34, 0.02), 0.085, 0.1], [at(0.03, 0.34, 0.02), at(0.05, 0.56, 0.02), 0.115, 0.1],
    [at(-0.1, 0.6, 0.02), at(0.2, 0.6, 0.02), 0.055, 0.055], [at(0.05, 0.6, 0.02), at(bow * 0.8, head - 0.06, 0.12), 0.042, 0.042],
    ...arms.flatMap(armsOf),
    [at(-0.06, 0, 0), at(-0.11, -0.44, 0.12), 0.07, 0.046], [at(-0.11, -0.44, 0.12), at(-0.16, -0.86, -0.04), 0.044, 0.026],
    [at(-0.16, -0.86, -0.04), at(-0.15, -1.04, 0.04), 0.028, 0.012], [at(0.07, 0, 0), at(0.13, -0.42, 0.02), 0.07, 0.046],
    [at(0.13, -0.42, 0.02), at(0.07, -0.8, -0.18), 0.044, 0.026], [at(0.07, -0.8, -0.18), at(0.08, -0.97, -0.12), 0.028, 0.012],
  ], 0.03);
  const hair = sticksOf(Array.from({ length: 9 }, (_, index): readonly Stick[] => {
    const [a, length, sway] = [(index - 4) / 4, 0.13 + 0.12 * chance(index * 3 + kind), 0.05 * Math.sin(index * 1.9 + kind)];
    const middle = at(bow + a * 0.15 + sway, head + 0.13 + length * 0.6, -0.04);
    return [
      [at(bow + a * 0.075, head + 0.1 - 0.05 * a * a, -0.02), middle, 0.016, 0.011],
      [middle, at(bow + a * 0.2 - sway * 1.5, head + 0.13 + length * 1.35, -0.05), 0.011, 0.003],
    ];
  }).flat(), 0.012);
  const [cos, sin] = [Math.cos(lean * side), Math.sin(lean * side)];
  const field: Field = (x0, y0, z) => {
    const [x, y] = [x0 * cos - y0 * sin, x0 * sin + y0 * cos];
    const [hx, hy, hz] = [x - bow * side, y - head, z - 0.12];
    const shirt = Math.max(
      Math.hypot((x - 0.03 * side) * (1 - 0.35 * clamp(-y, 0, 1)), z * 1.3) - 0.13 - 0.04 * clamp(0.2 - y, 0, 1),
      y - 0.5, -0.24 + 0.1 * Math.sin(x * 40) - y,
    );
    const body = Math.min(add(ellipsoid(hx, hy, hz, 0.085, 0.115, 0.1), bones(x, y, z), 0.03), shirt * 0.8);
    return Math.min(cut(body, Math.hypot(Math.abs(hx) - 0.036, hy + 0.025, hz - 0.1) - 0.028, 0.01), hair(x, y, z));
  };
  const [width, height] = bodySizes[size] ?? [16, 16];
  return drawn({ width, height, high: 2.4, base: -1.08 }, field,
    { from: [-0.3 * side, 0.72, 0.42], gain: 2.4, more: -0.1, at: (y) => (y > head + 0.1 ? 0 : 1) });
};
