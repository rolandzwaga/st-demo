/** assets/procession.bin: the digest of what it was made from, and behind that, deflated, the eyes and the pictures. */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { deflateSync, inflateSync } from 'node:zlib';
import { raises, steps, view } from './scene.ts';
import type { Eyes } from './scene.ts';

export const processionPath = fileURLToPath(new URL('../../assets/procession.bin', import.meta.url));
const digestBytes = 32;

export type Procession = {
  readonly eyes: readonly Eyes[];
  /** Half of the pictures of a step, and then those in which the hoods come up: 0 to 3 for each pixel. */
  readonly pictures: readonly Uint8Array[];
};
export const pictureCount = steps / 2 + raises;

export const sourceDigest = async (): Promise<Buffer> => {
  const sources = await Promise.all(['scene.ts', 'ink.ts'].map((name) => readFile(new URL(name, import.meta.url))));
  return createHash('sha256').update(Buffer.concat(sources)).digest();
};

export const encodeProcession = ({ eyes, pictures }: Procession, digest: Buffer): Buffer => {
  const text = Buffer.from(JSON.stringify(eyes));
  const length = Buffer.alloc(4);
  length.writeUInt32BE(text.length);
  return Buffer.concat([digest, deflateSync(Buffer.concat([length, text, ...pictures]), { level: 9 })]);
};

export const digestIn = (file: Buffer): Buffer => file.subarray(0, digestBytes);

export const decodeProcession = (file: Buffer): Procession => {
  const all = inflateSync(file.subarray(digestBytes));
  const begin = 4 + all.readUInt32BE(0);
  const pixels = view.width * view.height;
  return {
    eyes: JSON.parse(all.subarray(4, begin).toString()) as readonly Eyes[],
    pictures: Array.from({ length: pictureCount }, (_, index) => all.subarray(begin + index * pixels, begin + (index + 1) * pixels)),
  };
};

export const readProcession = (): Procession => decodeProcession(readFileSync(processionPath));
