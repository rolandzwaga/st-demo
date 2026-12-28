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
