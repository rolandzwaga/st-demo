import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  breaks, encodeSolidText, solidBreaks, solidLights, solidOther, solidPicture, solidTexts, twist, twistFrame, vectorsLines, vectorsPicture,
} from '../../tools/graphics/vectors.ts';
import { dubstep } from '../../tools/sound/dubstep.ts';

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

test('both texts are on the screen, below the cross, and have none of its colours', () => {
  solidTexts.forEach((text) => {
    // SOLID_TEXT_GROUPS and SOLID_TEXT_LINES in src/effects/solid.s
    assert.deepEqual([text.width, text.height], [14 * 16, 31]);
    assert.ok(vectorsLines + text.height <= height);
    assert.ok(text.pixels.some((colour) => colour !== 0));
    // SOLID_METAL and SOLID_METALS
    assert.ok(text.pixels.every((colour) => colour === 0 || (colour >= 7 && colour < 15)));
  });
  assert.equal(encodeSolidText().length, (14 + 14 - solidOther) * 8 * 31);
});

test('the texts differ only in the part that solid_write changes', () => {
  const [one, other] = solidTexts;
  const differ = one?.pixels.flatMap((colour, index) => (colour === other?.pixels[index] ? [] : [index % one.width])) ?? [];
  assert.ok(differ.length > 0 && Math.min(...differ) >= solidOther * 16);
});

test('the text is struck on a beat of the tune, and says something else for less than half a second', () => {
  assert.ok(dubstep.beats.includes(twistFrame));
  assert.ok(twist.length < 25);
  assert.ok(twist.includes(0xffffffff));
});

test('the light on the letters has 16 levels, each at least as bright as the one before', () => {
  const words = solidLights();
  assert.equal(words.length, 16 * 8 * 2);
  const brightness = Array.from({ length: 16 }, (_, level) =>
    Array.from({ length: 8 }, (_unused, index) => words.readUInt16BE((level * 8 + index) * 2))
      .reduce((sum, colour) => sum + (colour >> 8) + ((colour >> 4) & 7) + (colour & 7), 0));
  assert.ok(brightness.every((sum, level) => sum >= (brightness[level - 1] ?? 0)));
  assert.ok((brightness.at(-1) ?? 0) > 2 * (brightness[0] ?? 0));
});

test('bad reception never covers the text, and never flashes more than is safe', () => {
  const numbers = breaks.map(({ picture }) => picture);
  assert.deepEqual(numbers, [...new Set(numbers)].toSorted((one, other) => one - other));
  // Not while the part fades in or out: the noise has the same colours all the time.
  assert.ok(numbers.every((picture) => picture > 20 && picture < 420));
  breaks.forEach(({ bands, noise, snow }) => {
    assert.ok(bands.every(({ top, lines }) => top + lines <= vectorsLines));
    // Less than a quarter of the picture.
    assert.ok(bands.reduce((sum, { lines }) => sum + lines, 0) < 50);
    // SOLID_NOISE_PAGES
    assert.ok(noise < 16 && snow < 16);
  });
  // The whole picture goes at most once in a second.
  const lost = breaks.filter(({ snow }) => snow !== 0).map(({ picture }) => picture);
  const begins = lost.filter((picture) => !lost.includes(picture - 1));
  assert.ok(begins.length > 0 && begins.every((picture, index) => index === 0 || picture - (begins[index - 1] ?? 0) > 50));
});

test('the ST gets 8 bytes for each picture with bad reception, and an end', () => {
  const bytes = solidBreaks();
  assert.equal(bytes.length, breaks.length * 8 + 2);
  assert.equal(bytes.readUInt16BE(bytes.length - 2), 0xffff);
  assert.deepEqual(breaks.map((_, index) => bytes.readUInt16BE(index * 8)), breaks.map(({ picture }) => picture));
});

test('half of the noise is lit', () => {
  const { picture = 0 } = breaks.find(({ snow }) => snow !== 0) ?? {};
  const { pixels, palette } = solidPicture(picture);
  const lit = pixels.filter((colour) => colour !== 0);
  assert.ok(Math.abs(lit.length / pixels.length - 0.5) < 0.01);
  assert.deepEqual([...new Set(lit)].toSorted().map((colour) => palette[colour]), [0x777, 0x444]);
});
