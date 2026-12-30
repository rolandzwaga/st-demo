/** assets/wall.bin: the digest of what it was made from, and behind that, deflated, the picture and the brightnesses of both acts. */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { deflateSync, inflateSync } from 'node:zlib';
import type { Grouped } from '../face/light.ts';
import { view } from '../face/way.ts';
import type { Act } from './skin.ts';

export const wallPath = fileURLToPath(new URL('../../assets/wall.bin', import.meta.url));
const digestBytes = 32;
export const actNames: readonly Act[] = ['hands', 'scream'];

/** Of the skin, and of what sorts the pixels into groups. */
export const sourceDigest = async (): Promise<Buffer> => {
  const sources = await Promise.all(['skin.ts', '../face/light.ts'].map((name) => readFile(new URL(name, import.meta.url))));
  return createHash('sha256').update(Buffer.concat(sources)).digest();
};

export const encodeWall = (acts: readonly Grouped[], digest: Buffer): Buffer =>
  Buffer.concat([digest, deflateSync(Buffer.concat(acts.flatMap(({ picture, levels }) => [picture, levels])), { level: 9 })]);

export const digestIn = (file: Buffer): Buffer => file.subarray(0, digestBytes);

export const readWall = (): Readonly<Record<Act, Grouped>> => {
  const all = inflateSync(readFileSync(wallPath).subarray(digestBytes));
  const pixels = view.width * view.height;
  const bytes = all.length / actNames.length;
  const act = (index: number): Grouped => ({
    picture: all.subarray(index * bytes, index * bytes + pixels), levels: all.subarray(index * bytes + pixels, (index + 1) * bytes),
  });
  return { hands: act(0), scream: act(1) };
};
