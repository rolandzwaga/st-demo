/**
 * The way of the flame in front of the face, and how both are seen: a pixel is a 108th of a unit, and there is no
 * perspective. Pure.
 */

import type { V } from './sculpt.ts';

export const view = { width: 416, height: 276 } as const;
/** Pixels per unit, and the pixel in which x and y are 0. */
export const scale = 108;
export const middle = { x: 208, y: 140 } as const;

/** The light is worked out for so many places on the way. In between the ST mixes it. */
export const lightPlaces = 29;

const points: readonly V[] = [
  [-1.8, -0.8, 0.95], [-1.7, 0.3, 1.0], [-1.15, 0.45, 1.15], [-0.85, -0.45, 1.25], [-0.45, -1.05, 1.35], [0.35, -1.15, 1.4],
  [1.05, -0.6, 1.25], [1.45, 0.15, 1.1], [1.15, 0.85, 1.15], [0.3, 0.95, 1.35], [-0.45, 0.55, 1.5], [-0.5, -0.4, 1.5], [0, -1.02, 1.45],
];

/** Where the flame is when it has done a part of its way, 0 to 1. */
export const flameAt = (part: number): V => {
  const at = Math.min(0.99999, Math.max(0, part)) * (points.length - 1);
  const [index, f] = [Math.floor(at), at % 1];
  const point = (n: number): V => points[Math.min(points.length - 1, Math.max(0, n))] ?? [0, 0, 0];
  const [a, b, c, d] = [point(index - 1), point(index), point(index + 1), point(index + 2)];
  const axis = (n: 0 | 1 | 2): number =>
    0.5 * (2 * b[n] + (c[n] - a[n]) * f + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * f * f + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * f ** 3);
  return [axis(0), axis(1), axis(2)];
};

/** The pixel in which a point is seen. */
export const seenAt = ([x, y]: V): { readonly x: number; readonly y: number } => ({ x: middle.x + x * scale, y: middle.y - y * scale });
