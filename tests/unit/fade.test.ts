import assert from 'node:assert/strict';
import { test } from 'node:test';
import { faded, fadeTable, framesPerLevel, fullLevel, levelAt } from '../../tools/graphics/fade.ts';

test('a colour gets darker evenly, down to almost black', () => {
  const white = Array.from({ length: fullLevel + 1 }, (_, level) => faded(0x777, level));
  assert.deepEqual(white, [0x000, 0x111, 0x222, 0x333, 0x444, 0x555, 0x666, 0x777]);
  assert.equal(faded(0x740, 4), 0x420);
  assert.equal(faded(0x531, fullLevel), 0x531);
});

test('the table gives the same for every colour, a byte at a time', () => {
  const table = fadeTable();
  assert.equal(table.length, (fullLevel - 1) * 128);
  Array.from({ length: 0x778 }, (_, colour) => colour & 0x777).forEach((colour) =>
    [1, 4, fullLevel - 1].forEach((level) => {
      const at = (level - 1) * 128;
      const red = table[at + (colour >> 8)] ?? NaN;
      assert.equal((red << 8) | (table[at + (colour & 0xff)] ?? NaN), faded(colour, level));
    }),
  );
});

test('an effect is darkest in its first and last frames, and bright in between', () => {
  const frames = 60;
  const levels = Array.from({ length: frames }, (_, frame) => levelAt(frame, frames - frame));
  assert.deepEqual(levels, levels.toReversed());
  assert.deepEqual(levels.slice(0, framesPerLevel + 1), [1, 1, 1, 2]);
  assert.equal(levels.filter((level) => level === fullLevel).length, frames - 2 * framesPerLevel * (fullLevel - 1));
});
