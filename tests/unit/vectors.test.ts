import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encodeSolidText, solidPicture, solidTextSize, vectorsLines, vectorsPicture } from '../../tools/graphics/vectors.ts';

const [width, height] = [320, 200];
/** All through the movement of 2,048, and two in which we look along a side of an arm. */
const numbers = [...Array.from({ length: 64 }, (_, index) => index * 32), 1254, 1818];
const pictures = numbers.map(vectorsPicture);

/** Which pixels of the background can be reached from the corner of the screen, going straight. */
const outside = (pixels: Uint8Array): Uint8Array => {
  const seen = new Uint8Array(width * height);
  const open = [0];
  seen[0] = 1;
  while (open.length > 0) {
    const at = open.pop() ?? 0;
    const x = at % width;
    [x > 0 ? at - 1 : -1, x < width - 1 ? at + 1 : -1, at - width, at + width]
      .filter((next) => next >= 0 && next < pixels.length && seen[next] === 0 && pixels[next] === 0)
      .forEach((next) => {
        seen[next] = 1;
        open.push(next);
      });
  }
  return seen;
};

test('the cross stays away from the edges of the screen, and from the text', () => {
  pictures.forEach(({ pixels }, index) => {
    const isEmpty = pixels.every((pixel, at) => {
      const [x, y] = [at % width, Math.floor(at / width)];
      return pixel === 0 || (x >= 32 && x < 288 && y >= 1 && y < vectorsLines);
    });
    assert.ok(isEmpty, `picture ${numbers[index]}`);
  });
});

test('its faces leave no holes where they meet', () => {
  pictures.forEach(({ pixels }, index) => {
    const reached = outside(pixels);
    assert.ok(pixels.every((pixel, at) => pixel !== 0 || reached[at] === 1), `picture ${numbers[index]}`);
  });
});

test('the text is on the screen, below the cross, and has none of its colours', () => {
  // SOLID_TEXT_GROUPS in src/effects/solid.s
  assert.equal(solidTextSize.width, 14 * 16);
  assert.equal(encodeSolidText().length, 14 * 8 * solidTextSize.height);
  assert.ok(vectorsLines + solidTextSize.height <= height);
  const below = solidPicture(0).pixels.slice(vectorsLines * width);
  assert.ok(below.some((colour) => colour !== 0));
  assert.ok(below.every((colour) => colour === 0 || colour > 3));
});
