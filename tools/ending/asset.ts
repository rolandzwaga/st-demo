/** assets/ending.bin: the digest of what it was made from, and behind that, deflated, the pictures one after the other. */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { deflateSync, inflateSync } from 'node:zlib';
import { armKinds, armSizes, bodyKinds, bodySizes, drawArm, drawBody, drawGrip, drawMoon, drawSky, poses, sunken, turns, view } from './scene.ts';
import type { Ink } from './shapes.ts';

export const endingPath = fileURLToPath(new URL('../../assets/ending.bin', import.meta.url));
const digestBytes = 32;

type Job = { readonly width: number; readonly height: number; readonly draw: () => Ink };
const upTo = (count: number): readonly number[] => Array.from({ length: count }, (_, index) => index);

/** The sky, the arms by size, kind and picture, the hand, the bodies by size and kind, and the moon from below. */
export const jobs: readonly Job[] = [
  { width: view.width, height: view.horizon, draw: drawSky },
  ...armSizes.flatMap(([width, height], size) => upTo(armKinds).flatMap((kind) =>
    upTo(poses + turns).map((picture) => ({ width, height, draw: () => drawArm(size, kind, picture) })))),
  { width: 144, height: 176, draw: drawGrip },
  ...bodySizes.flatMap(([width, height], size) => upTo(bodyKinds).map((kind) => ({ width, height, draw: () => drawBody(size, kind) }))),
  { width: sunken.size, height: sunken.size, draw: drawMoon },
];

export type Ending = {
  readonly sky: Ink;
  /** By size, kind and picture. */
  readonly arms: readonly (readonly (readonly Ink[])[])[];
  readonly grip: Ink;
  /** By size and kind. */
  readonly bodies: readonly (readonly Ink[])[];
  readonly moon: Ink;
};

export const sourceDigest = async (): Promise<Buffer> => {
  const sources = await Promise.all(['scene.ts', 'shapes.ts'].map((name) => readFile(new URL(name, import.meta.url))));
  return createHash('sha256').update(Buffer.concat(sources)).digest();
};

export const encodeEnding = (pictures: readonly Uint8Array[], digest: Buffer): Buffer =>
  Buffer.concat([digest, deflateSync(Buffer.concat(pictures), { level: 9 })]);

export const digestIn = (file: Buffer): Buffer => file.subarray(0, digestBytes);

export const decodeEnding = (file: Buffer): Ending => {
  const all = inflateSync(file.subarray(digestBytes));
  const starts = jobs.reduce<readonly number[]>((sums, { width, height }) => [...sums, (sums.at(-1) ?? 0) + width * height], [0]);
  const inks = jobs.map(({ width, height }, job): Ink => ({ width, height, pixels: all.subarray(starts[job], starts[job + 1]) }));
  const at = (index: number): Ink => inks[index] ?? { width: 0, height: 0, pixels: new Uint8Array() };
  const pictures = poses + turns;
  const behind = 1 + armSizes.length * armKinds * pictures;
  return {
    sky: at(0),
    arms: armSizes.map((_, size) => upTo(armKinds).map((kind) =>
      upTo(pictures).map((picture) => at(1 + (size * armKinds + kind) * pictures + picture)))),
    grip: at(behind),
    bodies: bodySizes.map((_, size) => upTo(bodyKinds).map((kind) => at(behind + 1 + size * bodyKinds + kind))),
    moon: at(behind + 1 + bodySizes.length * bodyKinds),
  };
};

export const readEnding = (): Ending => decodeEnding(readFileSync(endingPath));
