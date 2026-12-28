/** Tables of numbers that are too slow to work out on the ST (docs/graphics.md). Pure. */

/** Big-endian, two's complement. */
export type Entry = 'byte' | 'word' | 'long';

const bytesPerEntry = { byte: 1, word: 2, long: 4 } as const;

export type TableSpec = {
  readonly entry: Entry;
  readonly length: number;
  /** Rounded to the nearest whole number. */
  readonly valueAt: (index: number) => number;
};

export const encodeTable = ({ entry, length, valueAt }: TableSpec): Buffer => {
  const size = bytesPerEntry[entry];
  const limit = 2 ** (size * 8 - 1);
  const table = Buffer.alloc(length * size);
  Array.from({ length }, (_, index) => Math.round(valueAt(index))).forEach((value, index) => {
    if (!(value >= -limit && value < limit)) {
      throw new Error(`entry ${index} is ${value}, which does not fit in a ${entry}`);
    }
    table.writeIntBE(value, index * size, size);
  });
  return table;
};

/** One full turn of a sine in words, from -amplitude to amplitude. Cosine: a quarter further on. */
export const sineTable = (length: number, amplitude: number): Buffer => {
  if (length % 4 !== 0) throw new Error(`${length} entries have no whole quarter for the cosine`);
  return encodeTable({
    entry: 'word',
    length,
    valueAt: (index) => amplitude * Math.sin((2 * Math.PI * index) / length),
  });
};
