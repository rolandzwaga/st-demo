/** The pictures with three inks, and black between their dots. Pure. */

import { firstMoving, half, view } from './scene.ts';

/** How bright black and the inks are. */
const inks = [0, 0.13, 0.42, 1] as const;
/** More than 1 leaves fewer patterns, and purer inks. */
const contrast = 1.35;
const pattern = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((rank) => (rank + 0.5) / 16);

/** The ink for a brightness. The pattern of the right half is the left one's mirrored, as the pictures are. */
const inkOf = (light: number, x: number, y: number): number => {
  const l = Math.min(1, Math.max(0, light));
  const below = l >= inks[2] ? 2 : l >= inks[1] ? 1 : 0;
  const part = (l - (inks[below] ?? 0)) / ((inks[below + 1] ?? 1) - (inks[below] ?? 0));
  return below + ((part - 0.5) * contrast + 0.5 > (pattern[(y & 3) * 4 + (Math.min(x, view.width - 1 - x) & 3)] ?? 0) ? 1 : 0);
};

/** From the light of the left half and that of the other one, which is mirrored. What does not move comes from the `first` picture. */
export const inked = (left: Float32Array, right: Float32Array, first: Uint8Array | undefined): Uint8Array =>
  Uint8Array.from({ length: view.width * view.height }, (_, pixel) => {
    const [x, y] = [pixel % view.width, Math.floor(pixel / view.width)];
    if (y < firstMoving && first !== undefined) return first[pixel] ?? 0;
    const light = x < half ? left[(y * half + x) * 2] : right[(y * half + view.width - 1 - x) * 2];
    return inkOf(light ?? 0, x, y);
  });
