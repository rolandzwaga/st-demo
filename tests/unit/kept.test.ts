import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keep } from '../../tools/build/kept.ts';
import { pack, unpack } from '../../tools/pack/pack.ts';

const data = [3, 40, 7].map((seed) => Buffer.from(Uint8Array.from({ length: 200 }, (_, index) => (index * seed) & 0x5a)));
const [one, two, three] = data.map((each) => pack(each));

test('what is kept can be found again, words at even addresses, and streams with several parts in one piece', () => {
  if (one === undefined || two === undefined || three === undefined) throw new Error('three were packed');
  const { data: file, places } = keep({ ONE: [one] }, { MORE: [two, three] });
  const at = (name: string): number => places[name] ?? NaN;
  assert.equal(file.length % 16, 0);
  assert.equal(file.length, at('KEPT_LENGTH'));
  assert.ok(['KEPT_ONE_WORDS', 'KEPT_OTHERS', 'KEPT_MORE_WORDS'].every((name) => at(name) % 2 === 0));
  const [words, bytes] = [file.subarray(at('KEPT_MORE_WORDS')), file.subarray(at('KEPT_MORE_BYTES'))];
  const more = [two, three].reduce<{ readonly word: number; readonly byte: number; readonly found: readonly Buffer[] }>(({ word, byte, found }, part) => ({
    word: word + part.words.length, byte: byte + part.bytes.length,
    found: [...found, unpack({ words: words.subarray(word, word + part.words.length), bytes: bytes.subarray(byte, byte + part.bytes.length) })],
  }), { word: 0, byte: 0, found: [] });
  assert.deepEqual(more.found, data.slice(1));
});
