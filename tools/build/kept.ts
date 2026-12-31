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

const padded = (data: Buffer, multiple: number): Buffer =>
  Buffer.concat([data, Buffer.alloc((multiple - (data.length % multiple)) % multiple)]);

/** The words of all, which have to be at even addresses, and then the bytes of all. */
const piecesOf = (streams: Streams): readonly { readonly name: string; readonly data: Buffer }[] => {
  const all = Object.entries(streams);
  return [
    ...all.map(([name, parts]) => ({ name: `KEPT_${name}_WORDS`, data: Buffer.concat(parts.map(({ words }) => words)) })),
    ...all.map(([name, parts], index) => {
      const bytes = Buffer.concat(parts.map((part) => part.bytes));
      return { name: `KEPT_${name}_BYTES`, data: index === all.length - 1 ? padded(bytes, 2) : bytes };
    }),
  ];
};

/**
 * What is needed longest comes first. So when only that is needed, all the memory behind it, from KEPT_OTHERS on, is free. And
 * where everything is, for the sources.
 */
export const keep = (longest: Streams, others: Streams): { readonly data: Buffer; readonly places: Readonly<Record<string, number>> } => {
  const pieces = [...piecesOf(longest), { name: 'KEPT_OTHERS', data: Buffer.alloc(0) }, ...piecesOf(others)];
  const data = padded(Buffer.concat(pieces.map((piece) => piece.data)), block);
  const { places } = pieces.reduce<{ readonly at: number; readonly places: Readonly<Record<string, number>> }>(
    (done, piece) => ({ at: done.at + piece.data.length, places: { ...done.places, [piece.name]: done.at } }), { at: 0, places: {} });
  return { data, places: { ...places, KEPT_LENGTH: data.length } };
};
