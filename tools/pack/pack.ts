/**
 * Packs what the disk holds, for src/engine/unpack.s. Pure.
 *
 * The method is that of the ST's packers around 1990 (LZ77: a piece is either new or a copy
 * of something that came before), but in words where they worked in bytes. Everything in
 * the payload is made of words, and the 68000 moves a word as fast as a byte.
 *
 * Two streams:
 *
 * - words: new words, far distances, and between them words of 16 control bits, each at the
 *   place where the unpacker runs out of bits
 * - bytes: near distances
 *
 * Control bits, the highest one first:
 *
 *   0          one new word, from the stream of words
 *   1 0 n      copy n words, n from 1, from at most 256 words back: a byte, 256 - distance
 *   1 1 n-1    copy n words, n from 2, from further back: a word, 65536 - 2 * distance
 *   1 1        with the word 0: the end
 *
 * A number is a 0 for 1. Otherwise, for each binary digit after the first, a 1 and the digit,
 * and then a 0. (Elias's gamma code, with its two halves interleaved.)
 */

export type Packed = { readonly words: Buffer; readonly bytes: Buffer };

/** A piece of the data: new words have no distance. */
type Piece = { readonly length: number; readonly distance?: number };

const nearest = 256;
/** In bytes it just fits into a word: from further back next to nothing is copied. */
const farthest = 0x7fff;
const longestCopy = 4096;
/** Earlier places with the same word that are looked at. More than this gains next to nothing. */
const mostCandidates = 1500;

const numberBits = (value: number): number => 2 * (31 - Math.clz32(value)) + 1;
const newWordBits = 1 + 16;
const isNear = (distance: number): boolean => distance <= nearest;
const copyBits = (distance: number, length: number): number =>
  isNear(distance) ? 2 + 8 + numberBits(length) : 2 + 16 + numberBits(length - 1);

/**
 * About how many cycles src/engine/unpack.s takes for a piece, measured in Hatari. What a cycle is worth in bits is a choice:
 * so little that half a frame costs about a sector.
 */
const digitsOf = (value: number): number => 31 - Math.clz32(value);
const newWordCycles = 24;
const nearCycles = (length: number): number =>
  length === 1 ? 80 : length < 4 ? 121 + 12 * length : 126 + 12 * length + 44 * digitsOf(length);
const farCycles = (length: number): number =>
  length === 2 ? 117 : length < 5 ? 120 + 14 * length : 141 + 12 * length + 44 * digitsOf(length - 1);
const copyCycles = (distance: number, length: number): number => (isNear(distance) ? nearCycles(length) : farCycles(length));
const bitsPerCycle = 0.08;
const shortestCopy = (distance: number): number => (isNear(distance) ? 1 : 2);

const wordsOf = (data: Buffer): Uint16Array =>
  Uint16Array.from({ length: data.length / 2 }, (_, index) => data.readUInt16BE(index * 2));

/** The pieces that take the fewest bits, and of about as many those that are unpacked faster: the cheapest way to every place, from `start`. */
const cheapestPieces = (data: Uint16Array, start: number): readonly Piece[] => {
  const count = data.length;
  // For each place the latest one before it with the same word, or -1.
  const latest = new Int32Array(0x10000).fill(-1);
  const before = Int32Array.from(data, (word, index) => {
    const found = latest[word] ?? -1;
    latest[word] = index;
    return found;
  });
  const cost = new Float64Array(count + 1).fill(Infinity);
  const lengths = new Uint16Array(count + 1);
  const distances = new Uint16Array(count + 1);
  const offer = (from: number, length: number, distance: number, bits: number): void => {
    const total = (cost[from] ?? 0) + bits;
    if (total >= (cost[from + length] ?? 0)) return;
    cost[from + length] = total;
    lengths[from + length] = length;
    distances[from + length] = distance;
  };
  cost[start] = 0;
  for (let at = start; at < count; at += 1) {
    offer(at, 1, 0, newWordBits + bitsPerCycle * newWordCycles);
    const most = Math.min(longestCopy, count - at);
    let longest = 0;
    let from = before[at] ?? -1;
    for (let tried = 0; from >= 0 && at - from <= farthest && tried < mostCandidates && longest < most; tried += 1) {
      // The nearer ones came first, so only a longer copy can be better.
      if (longest === 0 || data[from + longest] === data[at + longest]) {
        let length = 0;
        while (length < most && data[from + length] === data[at + length]) length += 1;
        const distance = at - from;
        for (let each = Math.max(longest + 1, shortestCopy(distance)); each <= length; each += 1) {
          offer(at, each, distance, copyBits(distance, each) + bitsPerCycle * copyCycles(distance, each));
        }
        longest = Math.max(longest, length);
      }
      from = before[from] ?? -1;
    }
  }
  const pieces: Piece[] = [];
  for (let end = count; end > start; end -= lengths[end] ?? 1) {
    const [length, distance] = [lengths[end] ?? 1, distances[end] ?? 0];
    pieces.push(distance === 0 ? { length } : { length, distance });
  }
  return pieces.reverse();
};

const numberCode = (value: number): readonly number[] => [
  ...[...value.toString(2)].slice(1).flatMap((digit) => [1, Number(digit)]),
  0,
];

const buffer16 = (words: readonly number[]): Buffer => {
  const buffer = Buffer.alloc(words.length * 2);
  words.forEach((word, index) => buffer.writeUInt16BE(word, index * 2));
  return buffer;
};

/** `before`: what lies in front of the data when it is unpacked, and can be copied from. */
export const pack = (data: Buffer, before: Buffer = Buffer.alloc(0)): Packed => {
  if (data.length % 2 !== 0 || before.length % 2 !== 0) throw new Error('Only whole words can be packed');
  const source = wordsOf(Buffer.concat([before, data]));
  const start = before.length / 2;
  const words: number[] = [];
  const bytes: number[] = [];
  const control = { at: 0, left: 0 };
  const putBits = (bits: readonly number[]): void =>
    bits.forEach((bit) => {
      if (control.left === 0) {
        control.at = words.push(0) - 1;
        control.left = 16;
      }
      control.left -= 1;
      words[control.at] = (words[control.at] ?? 0) | (bit << control.left);
    });

  let at = start;
  cheapestPieces(source, start).forEach(({ length, distance }) => {
    if (distance === undefined) {
      putBits([0]);
      words.push(source[at] ?? 0);
    } else if (isNear(distance)) {
      putBits([1, 0]);
      bytes.push(nearest - distance);
      putBits(numberCode(length));
    } else {
      putBits([1, 1]);
      words.push(0x10000 - 2 * distance);
      putBits(numberCode(length - 1));
    }
    at += length;
  });
  putBits([1, 1]);
  words.push(0);
  return { words: buffer16(words), bytes: Buffer.from(bytes) };
};

/** What src/engine/unpack.s makes of it: the description of the format the tests hold both to. */
export const unpack = ({ words, bytes }: Packed, before: Buffer = Buffer.alloc(0)): Buffer => {
  const next = { word: 0, byte: 0, control: 0, left: 0 };
  const word = (): number => words.readUInt16BE(2 * next.word++);
  const bit = (): number => {
    if (next.left === 0) Object.assign(next, { control: word(), left: 16 });
    next.left -= 1;
    return (next.control >> next.left) & 1;
  };
  const number = (): number => {
    let value = 1;
    while (bit() === 1) value = value * 2 + bit();
    return value;
  };
  const out: number[] = Array.from(wordsOf(before));
  const copy = (distance: number, length: number): void => {
    for (let index = 0; index < length; index += 1) out.push(out[out.length - distance] ?? 0);
  };
  for (;;) {
    if (bit() === 0) {
      out.push(word());
    } else if (bit() === 0) {
      const distance = nearest - bytes.readUInt8(next.byte++);
      copy(distance, number());
    } else {
      const far = word();
      if (far === 0) return buffer16(out.slice(before.length / 2));
      copy((0x10000 - far) / 2, number() + 1);
    }
  }
};

/** src/engine/unpack.s adds so many at a time. */
const sumsAtOnce = 16;

export type Differences = {
  readonly data: Buffer;
  /** The first word that is a difference, and how many are. */
  readonly from: number;
  readonly count: number;
};

/**
 * Words that change little by little pack badly, but the differences between them pack well.
 * Each becomes the difference from the one `apart` words before it. The first ones stay, as
 * many as leave a multiple of 16.
 */
export const toDifferences = (data: Buffer, apart: number): Differences => {
  const words = wordsOf(data);
  const count = Math.floor((words.length - apart) / sumsAtOnce) * sumsAtOnce;
  const from = words.length - count;
  const changed = Array.from(words, (word, index) =>
    index < from ? word : (word - (words[index - apart] ?? 0)) & 0xffff,
  );
  return { data: buffer16(changed), from, count };
};
