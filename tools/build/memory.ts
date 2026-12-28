/**
 * What the demo needs of the machine's memory, read from the assembled payload
 * and its listing. Pure.
 */

import type { ListingLine } from '../measure/listing.ts';

export const ramBytes = 0x100000;

export type EffectMemory = { readonly name: string; readonly bytes: number };

export type MemoryUse = {
  readonly codeBytes: number;
  readonly dataBytes: number;
  readonly stackBytes: number;
  /** What the payload fills behind itself: the tune as it is played. */
  readonly workBytes: number;
  /** Where the memory of the running effect begins. */
  readonly effectMemory: number;
  readonly effects: readonly EffectMemory[];
  /** End of the memory in use while the most demanding effect runs. */
  readonly peakAddress: number;
  readonly freeBytes: number;
};

/** The tables of src/engine/effects.s. */
const entryBytes = 12;
const memoryField = 16;
const guardBytes = 4;

const labelOf = (line: ListingLine): string | undefined =>
  /^([A-Za-z_]\w*):/.exec(line.source)?.[1];

/** Labels with their addresses. One on a line of its own belongs to what follows it. */
export const labelAddresses = (listing: readonly ListingLine[]): ReadonlyMap<string, number> => {
  const addressFrom = listing.reduceRight<readonly (number | undefined)[]>(
    (later, line) => [...later, line.address ?? later.at(-1)],
    [],
  );
  return new Map(
    listing.flatMap((line, index) => {
      const label = labelOf(line);
      const address = addressFrom[listing.length - 1 - index];
      return label === undefined || address === undefined ? [] : [[label, address] as const];
    }),
  );
};

/** Undefined for a payload without a sequence of effects, such as an experiment. */
export const memoryUse = (
  listing: readonly ListingLine[],
  payload: Buffer,
  loadAddress: number,
): MemoryUse | undefined => {
  const labels = labelAddresses(listing);
  const sequence = labels.get('sequence');
  const dataStart = labels.get('data_start');
  const stackEnd = labels.get('stack_end');
  const memoryStart = labels.get('memory_start');
  if (
    sequence === undefined ||
    dataStart === undefined ||
    stackEnd === undefined ||
    memoryStart === undefined
  ) {
    return undefined;
  }

  const names = new Map([...labels].map(([name, address]) => [address, name]));
  const long = (address: number): number => payload.readUInt32BE(address - loadAddress);
  const effectsFrom = (entry: number): readonly number[] =>
    long(entry) === 0 ? [] : [long(entry), ...effectsFrom(entry + entryBytes)];
  const effects = [...new Set(effectsFrom(sequence))].map((address) => ({
    name: names.get(address) ?? String(address),
    bytes: long(address + memoryField),
  }));

  // The loading screen lies in front of the code.
  const loadingBytes = (labels.get('loading_end') ?? 0) - (labels.get('loading_start') ?? 0);
  const payloadEnd = loadAddress + payload.length;
  const effectMemory = long(memoryStart);
  const peakAddress = effectMemory + Math.max(0, ...effects.map(({ bytes }) => bytes)) + guardBytes;
  return {
    codeBytes: dataStart - loadAddress - loadingBytes,
    dataBytes: stackEnd - dataStart + loadingBytes,
    stackBytes: payloadEnd - stackEnd,
    workBytes: effectMemory - payloadEnd,
    effectMemory,
    effects,
    peakAddress,
    freeBytes: ramBytes - peakAddress,
  };
};
