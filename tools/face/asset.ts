/** assets/face.bin: the digest of what it was made from, and behind that, deflated, the picture and the brightnesses. */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { deflateSync, inflateSync } from 'node:zlib';
import type { Grouped } from './light.ts';
import { view } from './way.ts';

export const facePath = fileURLToPath(new URL('../../assets/face.bin', import.meta.url));
const digestBytes = 32;

/** Of the sculpture, the light and the way of the flame. */
export const sourceDigest = async (): Promise<Buffer> => {
  const sources = await Promise.all(['sculpt.ts', 'light.ts', 'way.ts'].map((name) => readFile(new URL(name, import.meta.url))));
  return createHash('sha256').update(Buffer.concat(sources)).digest();
};

export const encodeFace = ({ picture, levels }: Grouped, digest: Buffer): Buffer =>
  Buffer.concat([digest, deflateSync(Buffer.concat([picture, levels]), { level: 9 })]);

export const digestIn = (file: Buffer): Buffer => file.subarray(0, digestBytes);

export const decodeFace = (file: Buffer): Grouped => {
  const all = inflateSync(file.subarray(digestBytes));
  const pixels = view.width * view.height;
  return { picture: all.subarray(0, pixels), levels: all.subarray(pixels) };
};

export const readFace = (): Grouped => decodeFace(readFileSync(facePath));
