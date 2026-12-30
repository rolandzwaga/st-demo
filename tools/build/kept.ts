/**
 * What is packed already when the payload is made: the pictures and tables that an effect unpacks when it begins. Packing them
 * again gains nothing. So they are not a part of the payload that is packed, but follow it on the disk as they are, and main.s puts
 * them behind the tune. Pure.
 */

import type { Packed } from '../pack/pack.ts';

/** Streams with a name each. Those with several parts are unpacked one after the other. */
export type Streams = Readonly<Record<string, readonly Packed[]>>;

/** Its length is a multiple of this. */
const block = 16;

/** The words of all, which have to be at even addresses, and then the bytes of all; and where they are, for the sources. */
export const keep = (streams: Streams): { readonly data: Buffer; readonly places: Readonly<Record<string, number>> } => {
  const pieces = [
    ...Object.entries(streams).map(([name, parts]) => ({ name: `KEPT_${name}_WORDS`, data: Buffer.concat(parts.map(({ words }) => words)) })),
    ...Object.entries(streams).map(([name, parts]) => ({ name: `KEPT_${name}_BYTES`, data: Buffer.concat(parts.map(({ bytes }) => bytes)) })),
  ];
  const all = Buffer.concat(pieces.map(({ data }) => data));
  const data = Buffer.concat([all, Buffer.alloc((block - (all.length % block)) % block)]);
  const { places } = pieces.reduce<{ readonly at: number; readonly places: Readonly<Record<string, number>> }>(
    (done, piece) => ({ at: done.at + piece.data.length, places: { ...done.places, [piece.name]: done.at } }), { at: 0, places: {} });
  return { data, places: { ...places, KEPT_LENGTH: data.length } };
};
