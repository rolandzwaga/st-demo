/**
 * The payload as it is stored on the disk: whole sectors that end in a
 * correction, chosen so that the sum over all of it is a known value. The boot
 * sector computes the same sum before it starts the payload.
 */

import { sectorBytes } from './format.ts';

/** 'STMD'. Not zero, so that memory nothing was loaded into does not pass. */
export const payloadSumTarget = 0x53544d44;

const longBytes = 4;

/**
 * Times three plus the next long word, so that the order counts. Rotating by a
 * bit instead looks as good and is not: a sector is 128 long words, after which
 * the rotation is back where it was. Tried on sectors that are mostly zeros, as
 * tables and graphics are, it missed nearly every pair that was exchanged.
 */
const addLong = (sum: number, value: number): number => (Math.imul(sum, 3) + value) >>> 0;

export const payloadSum = (data: Buffer): number =>
  Array.from({ length: data.length / longBytes }, (_, index) =>
    data.readUInt32BE(index * longBytes),
  ).reduce(addLong, 0);

export const sealPayload = (code: Buffer): Buffer => {
  const stored = Math.ceil((code.length + longBytes) / sectorBytes) * sectorBytes;
  const body = Buffer.concat([code, Buffer.alloc(stored - longBytes - code.length)]);
  const correction = Buffer.alloc(longBytes);
  correction.writeUInt32BE((payloadSumTarget - addLong(payloadSum(body), 0)) >>> 0);
  return Buffer.concat([body, correction]);
};

/**
 * For a payload the boot sector calls before all of it is there: the first part, whole sectors
 * that end in a free long word, is sealed as well.
 */
export const sealParts = (code: Buffer, firstBytes: number): Buffer => {
  if (firstBytes % sectorBytes !== 0 || code.readUInt32BE(firstBytes - longBytes) !== 0) {
    throw new Error('The first part does not end in a free long word at the end of a sector');
  }
  const first = sealPayload(code.subarray(0, firstBytes - longBytes));
  return sealPayload(Buffer.concat([first, code.subarray(firstBytes)]));
};
