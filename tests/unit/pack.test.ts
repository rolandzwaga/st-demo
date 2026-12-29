import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pack, toDifferences, unpack } from '../../tools/pack/pack.ts';

const fromWords = (words: readonly number[]): Buffer => {
  const buffer = Buffer.alloc(words.length * 2);
  words.forEach((word, index) => buffer.writeUInt16BE(word & 0xffff, index * 2));
  return buffer;
};

/** Words without a pattern, always the same ones. */
const noise = (length: number, seed: number): readonly number[] =>
  Array.from({ length }, (_, index) => (Math.imul(index + seed, 0x9e3779b1) >>> 13) & 0xffff);

const sizeOf = ({ words, bytes }: ReturnType<typeof pack>): number => words.length + bytes.length;

test('what is packed unpacks to the same', () => {
  const block = noise(700, 1);
  const samples: Readonly<Record<string, readonly number[]>> = {
    nothing: [],
    'one word': [0x1234],
    'one word, many times': Array(10_000).fill(0xffff),
    'nothing that repeats': noise(3000, 5),
    'a copy from as near as a byte reaches': [...noise(256, 1), ...noise(256, 1)],
    'and from one word further': [...noise(257, 1), ...noise(257, 1)],
    'a copy from as far as a word reaches': [...block, ...Array(0xffff - 700).fill(7), ...block],
    'and from too far': [...block, ...Array(0x10000 - 700).fill(7), ...block],
    'copies of every length up to 100': Array.from({ length: 100 }, (_, length) => [
      ...block.slice(0, length + 1),
      0x8000 + length,
    ]).flat(),
  };
  Object.entries(samples).forEach(([name, words]) => {
    const data = fromWords(words);
    assert.deepEqual(unpack(pack(data)), data, name);
  });
});

test('the format is the one the unpacker reads', () => {
  const { words, bytes } = pack(fromWords([0x1111, 0x2222, 0x1111, 0x2222, 0x1111, 0x2222, 0x3333, 0x2222]));
  // Two new words, four from 2 back, a new one, one from 2 back, the end:
  // 0 0 10+10100 0 10+0 11
  assert.deepEqual([...bytes], [254, 254]);
  assert.equal(words.toString('hex'), [0b0010_1010_0010_0110, 0x1111, 0x2222, 0x3333, 0].map((word) => word.toString(16).padStart(4, '0')).join(''));
});

test('repetition is found, and data without any hardly grows', () => {
  assert.ok(sizeOf(pack(fromWords(Array(4096).fill(3)))) < 16);
  const data = fromWords(noise(4096, 9));
  assert.ok(sizeOf(pack(data)) <= data.length * (17 / 16) + 4);
});

test('what lies in front of the data can be copied from', () => {
  const [before, data] = [fromWords(noise(500, 3)), fromWords([...noise(500, 3), 1, 2, 3])];
  const packed = pack(data, before);
  assert.ok(sizeOf(packed) < 16);
  assert.deepEqual(unpack(packed, before), data);
});

test('half a word cannot be packed', () => {
  assert.throws(() => pack(Buffer.alloc(3)), /whole words/);
});

test('differences add up to the table they were made from', () => {
  [1, 8].forEach((apart) => {
    const table = fromWords(Array.from({ length: 1000 }, (_, index) => Math.round(3000 * Math.sin(index / 500))));
    const { data, from, count } = toDifferences(table, apart);
    assert.equal(count % 16, 0);
    assert.ok(from >= apart && from < apart + 16 && from + count === 1000);
    // As src/engine/unpack.s does it: in place, from the front.
    const sums = Buffer.from(data);
    Array.from({ length: count }, (_, index) => from + index).forEach((at) =>
      sums.writeUInt16BE((sums.readUInt16BE(at * 2) + sums.readUInt16BE((at - apart) * 2)) & 0xffff, at * 2),
    );
    assert.deepEqual(sums, table);
    assert.ok(sizeOf(pack(data)) < sizeOf(pack(table)) / 2);
  });
});
