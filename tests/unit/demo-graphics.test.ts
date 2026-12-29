/** The pictures and tables of the demo's own effects: what the 68000 code relies on. */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allOpen, lineBytes, normal, toOverscanMemory, visible } from '../../tools/graphics/overscan.ts';
import { toPlanar } from '../../tools/graphics/planar.ts';
import {
  cycle,
  pentagramField,
  plasmaColour,
  plasmaColours,
  plasmaPalette,
  steps,
  waves,
  waveTable,
} from '../../tools/graphics/plasma.ts';
import { encodeStrip, scrollText, scrollWave, stripColumns, stripHeight } from '../../tools/graphics/scroller.ts';
import { changesPerFrame, crossProgram, crossScale, crossTimes, encodeProgram, isBehindCross, starsWithCross } from '../../tools/graphics/cross.ts';
import { credits, creditsFont, encodeCredits, quarter, starsAt, starWays } from '../../tools/graphics/stars.ts';
import { inTitle, loadingPicture, titleBorder, titleChanges, titlePicture } from '../../tools/graphics/title.ts';
import { encodeView, starTunnelView, tunnelPalettes, tunnelTexture, tunnelView } from '../../tools/graphics/tunnel.ts';
import { fontOrder, fontSheet, logoPalette, smallFont, uncials } from '../../tools/graphics/uncial.ts';

const wordsOf = (table: Buffer): readonly number[] =>
  Array.from({ length: table.length / 2 }, (_, index) => table.readUInt16BE(index * 2));
const signedWordsOf = (table: Buffer): readonly number[] =>
  Array.from({ length: table.length / 2 }, (_, index) => table.readInt16BE(index * 2));
const isStColour = (colour: number): boolean => (colour & ~0x777) === 0;

test('the logo fills the ordinary screen, with every colour of an ST palette', () => {
  const { width, height, pixels } = loadingPicture();
  assert.deepEqual([width, height, pixels.length], [320, 200, 64_000]);
  assert.equal(new Set(pixels).size, 16);
  assert.ok(logoPalette.length === 16 && logoPalette.every(isStColour));
  assert.equal(logoPalette[0], 0, 'the border is black');
});

test('nothing on the loading screen is cut off by the edge, so its border does not show', () => {
  const { pixels } = loadingPicture();
  const colours = (isThere: (x: number, y: number) => boolean): readonly number[] =>
    pixels.filter((_, index) => isThere(index % 320, Math.floor(index / 320)));
  assert.ok(colours((x) => x < 8 || x >= 312).every((colour) => colour === 0), 'left and right');
  // The circle of the seal closes just within the screen: this is its soft outer edge. The
  // one brighter pixel is the tip of the T.
  assert.equal(colours((_, y) => y === 0 || y === 199).filter((colour) => colour > 2).length, 1, 'above and below');
});

test('the loading screen, the changes and the border make the title, on a boundary of 16 pixels', () => {
  const [loading, whole] = [toPlanar(loadingPicture()), titlePicture()];
  const [bytes, first] = [lineBytes(allOpen), 160 + 28 * lineBytes(allOpen) + 24];
  const memory = toOverscanMemory(whole, allOpen);
  const changes = signedWordsOf(titleChanges());
  const places = changes.filter((_, index) => index % 2 === 0);
  const changed = new Map(
    places.map((_, index) => [places.slice(0, index + 1).reduce((sum, each) => sum + each, 0), changes[index * 2 + 1]]),
  );
  const wrong = Array.from({ length: loading.length / 2 }, (_, index) => index).filter((index) => {
    const place = first + Math.floor(index / 80) * bytes + (index % 80) * 2;
    return (changed.get(place) ?? loading.readInt16BE(index * 2)) !== memory.readInt16BE(place);
  });
  assert.deepEqual(wrong, []);
  assert.equal((inTitle.left + 4) % 16, 0);
  assert.equal(titleBorder().length, 160 + 28 * 230 + 200 * (230 - 160));
  const text = whole.pixels.slice((normal.top + normal.height) * visible.width);
  assert.ok(text.every((colour) => colour === 0), 'there is nothing where the text is');
});

test('every character of the font can be told from the others', () => {
  const sheet = fontSheet(smallFont);
  const cells = [...fontOrder].map((_, index) =>
    Array.from({ length: 256 }, (_unused, at) => sheet.pixels[(at >> 4) * sheet.width + index * 16 + (at & 15)] ?? 0),
  );
  assert.equal(new Set(cells.map((cell) => cell.map((colour) => (colour > 0 ? 1 : 0)).join(''))).size, fontOrder.length);
  assert.equal(creditsFont().length, fontOrder.length * 64);
});

test('all that the demo writes can be written in its font', () => {
  const written = new Set([...scrollText, ...credits.flat().join('')].filter((character) => character !== ' '));
  assert.deepEqual([...written].filter((character) => uncials[character] === undefined), []);
});

test('the text comes from beyond the right edge and leaves the screen completely', () => {
  const columnBytes = stripHeight * 4;
  const strip = encodeStrip('A');
  const columns = strip.length / columnBytes;
  const lit = Array.from({ length: columns }, (_, column) => column).filter((column) =>
    strip.subarray(column * columnBytes, (column + 1) * columnBytes).some((byte) => byte !== 0),
  );
  assert.ok((lit[0] ?? 0) >= 40, 'a screen of nothing first');
  assert.ok((lit.at(-1) ?? columns) < columns - 52, 'and last');
});

test('the wave keeps the text within the lower border', () => {
  const rows = signedWordsOf(scrollWave()).map((offset) => offset / lineBytes(allOpen));
  assert.ok(rows.every((row) => Number.isInteger(row) && row >= 0 && row <= 12));
});

test('the stars stay on the screen and never turn back', () => {
  const ways = starWays();
  assert.equal(ways.length, 64 * 128 * 2);
  Array.from({ length: ways.length / 2 }, (_, index) => index).forEach((index) => {
    const [x = 0, y = 0] = ways.subarray(index * 2, index * 2 + 2);
    assert.ok(x < quarter.width && y < quarter.height);
    if (index % 128 === 0) return;
    assert.ok(x >= (ways[index * 2 - 2] ?? 0) && y >= (ways[index * 2 - 1] ?? 0), `step ${index % 128}`);
  });
});

test('no star is in the first line, which has another width, or beyond the last', () => {
  Array.from({ length: 128 }, (_, frame) => starsAt(frame)).forEach((stars) => {
    assert.equal(stars.length, 2048);
    assert.ok(stars.every(({ x, y }) => x >= 0 && x < 412 && y >= 1 && y <= 272));
  });
});

test('no star is ever seen behind the cross, and those it throws off stay on the screen', () => {
  const program = crossProgram();
  assert.equal(program.length, crossTimes.end - crossTimes.start);
  const frames = Array.from({ length: Math.ceil(program.length / 5) + 4 }, (_, index) => crossTimes.start + index * 5);
  frames.forEach((frame) => {
    const stars = starsWithCross(frame, program);
    assert.ok(stars.every((star) => !isBehindCross(star, crossScale(frame))), `frame ${frame}`);
    assert.ok(stars.every(({ x, y }) => x >= 0 && x < 412 && y >= 1 && y <= 272), `frame ${frame}`);
    assert.ok(stars.length > 1600, `frame ${frame}: ${stars.length}`);
  });
  assert.equal(starsWithCross(crossTimes.start - 1, program).length, 2048);
  assert.equal(crossScale(crossTimes.start + crossTimes.growing), 1);
});

test('the cross never changes more than the effect has time for, and its data ends with a negative word', () => {
  const program = crossProgram();
  assert.ok(program.every(({ gone, moved }) => gone.length <= changesPerFrame.gone && moved.length <= changesPerFrame.moved));
  // No star twice in one frame.
  assert.ok(program.every(({ gone, moved }) => {
    const all = [...gone, ...moved.map(({ star }) => star)];
    return new Set(all).size === all.length;
  }));
  const words = signedWordsOf(encodeProgram(program));
  const after = program.reduce((at) => {
    const next = at + 1 + (words[at] ?? NaN);
    return next + 1 + 2 * (words[next] ?? NaN);
  }, 0);
  assert.equal(after, words.length - 1);
  assert.equal(words.at(-1), -1);
});

test('the different columns, in their order, make the whole text', () => {
  const strip = encodeStrip(scrollText);
  const { columns, order } = stripColumns(strip);
  const size = stripHeight * 4;
  assert.deepEqual(Buffer.concat(wordsOf(order).map((number) => columns.subarray(number * size, (number + 1) * size))), strip);
});

test('a page of credits is centred, ends with a negative word, and has a fixed size', () => {
  const words = signedWordsOf(encodeCredits([['', 'AB']]));
  assert.equal(words.length, 160);
  // Half the offset on a screen with open borders: line 83 of the picture, 48 + 9 * 16 pixels in.
  const place = (160 + (29 + 30 + 24 - 1) * 230 + 24 + 9 * 8 + 4) / 2;
  const [a = NaN, b = NaN] = ['A', 'B'].map((character) => fontOrder.indexOf(character) * 64);
  assert.deepEqual(words.slice(0, 5), [place, a, place + 4, b, -1]);
  assert.throws(() => encodeCredits([['THIS LINE IS MUCH TOO LONG']]), /longer than 20/);
  assert.throws(() => encodeCredits([['~']]), /no "~"/);
  assert.throws(() => encodeCredits([Array<string>(7).fill('A')]), /7 lines/);
  assert.throws(() => encodeCredits([Array<string>(6).fill('A'.repeat(20))]), /120 characters/);
});

test('both tunnels look only at the texture, in one of three shades', () => {
  [tunnelView, starTunnelView].map(encodeView).forEach((view) => {
    const words = wordsOf(view);
    assert.equal(words.length, 80 * 50);
    assert.ok(words.every((word) => word >> 14 < 3 && (word & 0x3fff) < 64 * 128 && (word & 127) < 64));
    assert.equal(new Set(words.map((word) => word >> 14)).size, 3);
  });
  assert.ok(tunnelTexture().every((level) => level < 5));
  assert.ok(wordsOf(tunnelPalettes()).every(isStColour));
});

test('the plasma has 15 colours in every cycle, and black for the border', () => {
  const colours = new Set(
    Array.from({ length: 416 * 276 }, (_, index) => plasmaColour(pentagramField, index % 416, Math.floor(index / 416))),
  );
  assert.deepEqual([...colours].sort((a, b) => a - b), Array.from({ length: steps }, (_, index) => index + 1));
  const palettes = Array.from({ length: cycle }, (_, position) => plasmaPalette(position));
  assert.ok(palettes.every((palette) => palette.length === 16 && palette[0] === 0 && palette.every(isStColour)));
  assert.deepEqual(plasmaPalette(cycle), plasmaPalette(0));
});

test('no line of the plasma can ask for a palette that is not in the table', () => {
  const furthest = waves.reduce((sum, wave) => {
    const words = signedWordsOf(waveTable(wave));
    assert.ok(words.every((offset) => offset >= 0 && offset % 32 === 0));
    // The effect starts reading up to 255 words into it, and reads one for each line.
    assert.ok(words.length >= 256 + 275);
    return sum + Math.max(...words);
  }, (cycle - 1) * 32);
  assert.ok(furthest + 32 <= plasmaColours().length);
  assert.ok(plasmaColours().length <= 32_768, 'the offsets are signed words');
  assert.equal(lineBytes(allOpen), 230);
});
