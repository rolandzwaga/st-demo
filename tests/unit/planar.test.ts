import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawIndexed, lowRes, toPaletteWords, toPlanar } from '../../tools/graphics/planar.ts';
import { testPalette, testPattern } from '../../tools/graphics/test-pattern.ts';

const line = (colourAt: (x: number) => number): string =>
  toPlanar(drawIndexed(16, 1, colourAt)).toString('hex');

test('one pixel of each colour sets the bits of that colour, one word per plane', () => {
  for (let colour = 0; colour < 16; colour += 1) {
    const expected = [0, 1, 2, 3].map((plane) => ((colour >> plane) & 1 ? '8000' : '0000')).join('');
    assert.equal(line((x) => (x === 0 ? colour : 0)), expected, `colour ${colour}`);
  }
});

test('the leftmost pixel is the highest bit, the rightmost the lowest', () => {
  assert.equal(line((x) => (x === 0 ? 1 : 0)), '8000' + '0000'.repeat(3));
  assert.equal(line((x) => (x === 15 ? 1 : 0)), '0001' + '0000'.repeat(3));
});

test('alternating pixels', () => {
  assert.equal(line((x) => (x % 2 === 0 ? 1 : 0)), 'aaaa' + '0000'.repeat(3));
  assert.equal(line((x) => (x % 2 === 0 ? 0b0101 : 0b1010)), 'aaaa5555aaaa5555');
});

test('each plane on its own fills only its own word of every group', () => {
  for (let plane = 0; plane < 4; plane += 1) {
    const words = toPlanar(drawIndexed(32, 1, () => 1 << plane)).toString('hex');
    const group = [0, 1, 2, 3].map((other) => (other === plane ? 'ffff' : '0000')).join('');
    assert.equal(words, group.repeat(2), `plane ${plane}`);
  }
});

test('the corners of the screen are in its first and last group', () => {
  const corner = (cornerX: number, cornerY: number): readonly number[] => {
    const screen = toPlanar(
      drawIndexed(320, 200, (x, y) => (x === cornerX && y === cornerY ? 15 : 0)),
    );
    assert.equal(screen.length, lowRes.bytes);
    return [...screen].flatMap((byte, offset) => (byte === 0 ? [] : [offset]));
  };
  assert.deepEqual(corner(0, 0), [0, 2, 4, 6]);
  assert.deepEqual(corner(319, 0), [153, 155, 157, 159]);
  assert.deepEqual(corner(0, 199), [31_840, 31_842, 31_844, 31_846]);
  assert.deepEqual(corner(319, 199), [31_993, 31_995, 31_997, 31_999]);
});

test('horizontal colour bands stay on their lines', () => {
  const screen = toPlanar(drawIndexed(320, 200, (_, y) => Math.floor(y / 13) % 16));
  for (const y of [0, 12, 13, 100, 199]) {
    const colour = Math.floor(y / 13) % 16;
    const group = [0, 1, 2, 3].map((plane) => ((colour >> plane) & 1 ? 'ffff' : '0000')).join('');
    assert.equal(screen.toString('hex', y * 160, (y + 1) * 160), group.repeat(20), `line ${y}`);
  }
});

test('pictures and palettes the hardware cannot show are refused', () => {
  assert.throws(() => toPlanar(drawIndexed(17, 1, () => 0)), /multiple of 16/);
  assert.throws(() => toPlanar(drawIndexed(16, 1, () => 16)), /not a colour index/);
  assert.throws(() => toPlanar({ width: 16, height: 2, pixels: Array(16).fill(0) }), /do not make/);
  assert.throws(() => toPaletteWords([0]), /not 16/);
  assert.throws(() => toPaletteWords(Array(16).fill(0x800)), /not an ST colour/);
  assert.throws(() => toPaletteWords(Array(16).fill(0x008)), /not an ST colour/);
});

test('the test screen uses 16 different colours, and every level of every component', () => {
  assert.equal(new Set(testPalette).size, 16);
  for (const shift of [0, 4, 8]) {
    const levels = new Set(testPalette.map((colour) => (colour >> shift) & 7));
    assert.equal(levels.size, 8, `component at bit ${shift}`);
  }
  assert.deepEqual([testPattern.width, testPattern.height], [320, 200]);
  assert.equal(new Set(testPattern.pixels).size, 16);
  assert.equal(toPaletteWords(testPalette).toString('hex', 0, 6), '000007770700');
});
