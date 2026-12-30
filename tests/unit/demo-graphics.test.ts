/** The pictures and tables of the demo's own effects: what the 68000 code relies on. */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  beamCells, beamed, beamSteps, beamSway, cells, flight, hiddenBits, hiddenWords, pairs,
} from '../../tools/graphics/beam.ts';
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
import {
  isInShadow,
  shadowBend,
  shadowLast,
  shadowRows,
  shadowSpeed,
  shadowStride,
  shadowStrip,
  shadowTop,
  shadowWords,
} from '../../tools/graphics/shadow.ts';
import { encodeStrip, scrollText, scrollWave, stripColumns, stripHeight, stripPairs } from '../../tools/graphics/scroller.ts';
import { changesPerFrame, crossProgram, crossScale, crossTimes, encodeProgram, isBehindCross, starsWithCross } from '../../tools/graphics/cross.ts';
import { credits, creditsFont, encodeCredits, quarter, starsAt, starWays } from '../../tools/graphics/stars.ts';
import { inTitle, loadingPicture, titleBorder, titleChanges, titlePicture } from '../../tools/graphics/title.ts';
import {
  encodeView,
  groupsPerHalf,
  lights,
  programBytes,
  shadeAt,
  starTunnelView,
  tunnelPalettes,
  tunnelProgram,
  tunnelProgramBefore,
  texturePeriod,
  tunnelTexture,
  tunnelView,
} from '../../tools/graphics/tunnel.ts';
import { lightCycle, lightDegrees, lightShades, litPalette } from '../../tools/graphics/lights.ts';
import { bloodHeights, levelOfLine, loadingTable, withBlood } from '../../tools/graphics/loading.ts';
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
  // The circle of the seal closes just within the screen: this is its soft outer edge.
  assert.ok(colours((_, y) => y === 0 || y === 199).every((colour) => colour <= 2), 'above and below');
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

test('the beam takes every letter to its place, and what the letters hide is stored', () => {
  const [letters, bare] = [titlePicture(), titlePicture(false)];
  assert.deepEqual(beamed(-1).pixels, bare.pixels);
  assert.deepEqual(beamed(beamSteps - 1).pixels, letters.pixels);
  // title_bare knows the metal of a letter by its colour, and only adds what is behind the black of it.
  letters.pixels.forEach((colour, index) => {
    const behind = bare.pixels[index] ?? 0;
    if (colour === behind) return;
    assert.ok(behind < 7 && (colour === 0 || (colour >= 7 && colour < 15)), `pixel ${index}`);
  });
  // BEAM_PAIRS and BEAM_CELL in title.s
  assert.equal(pairs.length, 505);
  assert.equal(beamCells().length, cells.length * 28);
  const wordsThere = [...hiddenBits()].reduce(
    (sum, byte) => sum + [...byte.toString(2)].filter((bit) => bit === '1').length, 0);
  assert.equal(hiddenWords().length, 2 * wordsThere);
});

test('two ghosts in the same line are never on their way in the same words', () => {
  pairs.forEach(({ cell, line }, index) => {
    const others = pairs.slice(index + 1, index + flight + 2).filter((other) => other.line === line);
    assert.ok(others.every((other) => Math.abs(other.cell.left - cell.left) > 6 * 16), `pair ${index}`);
  });
  const most = Math.max(...beamSway().map((value) => (value > 127 ? 256 - value : value)));
  const table = signedWordsOf(beamCells());
  cells.forEach((_, index) => {
    // BEAM_CELL_SHIFT: from there a ghost sways to both sides, and title_shifts has 48 distances.
    const shift = table[index * 14 + 8] ?? NaN;
    assert.ok(shift - most >= 0 && shift + most < 48, `letter ${index}`);
  });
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

test('the text comes from the right edge, and the title ends before its picture does', () => {
  const columnBytes = stripHeight * 4;
  const strip = encodeStrip('A');
  const columns = strip.length / columnBytes;
  const lit = Array.from({ length: columns }, (_, column) => column).filter((column) =>
    strip.subarray(column * columnBytes, (column + 1) * columnBytes).some((byte) => byte !== 0),
  );
  assert.ok((lit[0] ?? 0) >= 40, 'a screen of nothing first');
  // The title has 977 frames at most, in which the text moves on by 489 columns. 52 more are to be seen.
  assert.ok(encodeStrip(scrollText).length / columnBytes >= 489 + 52 + 1);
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

test('for the text further to the left there is a column for each two that are beside each other', () => {
  const numbers = wordsOf(stripColumns(encodeStrip(scrollText)).order);
  const { different, order } = stripPairs(stripColumns(encodeStrip(scrollText)).order);
  const pairs = wordsOf(order);
  const twoAt = (index: number): string => `${numbers[index]},${numbers[index + 1] ?? 0}`;
  // title_init makes a column where the next number comes for the first time.
  const made = pairs.reduce<readonly string[]>((all, pair, index) => (pair === all.length ? [...all, twoAt(index)] : all), []);
  assert.equal(made.length, different);
  assert.ok(pairs.every((pair, index) => made[pair] === twoAt(index)));
  assert.equal(numbers[0], 0);
  assert.ok(stripColumns(encodeStrip(scrollText)).columns.subarray(0, 4 * stripHeight).every((byte) => byte === 0));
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

test('both tunnels fill the screen, in every degree of light', () => {
  [tunnelView, starTunnelView].map(encodeView).forEach((view) => {
    const words = wordsOf(view);
    assert.equal(words.length, 104 * 68);
    assert.equal(new Set(words.map((word) => word >> 12)).size, lights);
  });
  assert.ok(tunnelTexture().every((level) => level < 4));
  // The effect has it only as far as it does not repeat.
  assert.equal(tunnelTexture().length, 2 * texturePeriod);
  assert.deepEqual(tunnelTexture().subarray(texturePeriod), tunnelTexture().subarray(0, texturePeriod));
  const palettes = wordsOf(tunnelPalettes());
  assert.ok(palettes.every(isStColour));
  assert.ok(palettes.every((colour, index) => index % 16 !== 0 || colour === 0), 'the border is black');
});

test('a block gets lighter pixel by pixel', () => {
  const sums = Array.from({ length: lights }, (_, light) =>
    Array.from({ length: 16 }, (_, index) => shadeAt(light, index % 4, index >> 2)).reduce((sum, shade) => sum + shade, 0));
  assert.deepEqual([sums[0], sums.at(-1)], [0, 3 * 16]);
  assert.ok(sums.every((sum, index) => index === 0 || sum > (sums[index - 1] ?? 0)));
});

test('the program of the tunnel draws every group, and has its switches at the right cycles', () => {
  type Group = { readonly number: number; readonly done: number };
  const cyclesOf = [16, 20, 20, 20, 16];
  const others = [
    { cycles: 4 },
    { cycles: 20, at: [508, 440] },
    { cycles: 16, at: [372] },
    { cycles: 8, at: [476] },
    { cycles: 8, at: [16] },
    { cycles: 16, at: [508] },
    // A sample, first in the lines before the picture, and in line 34.
    { cycles: 28, at: [64, 80, 248] },
    { cycles: 16 },
  ];
  const program = [...tunnelProgram()];
  const registers: (Group | undefined)[] = [];
  let [cycle, begun, finished] = [80, 0, 0];
  program.forEach((token, index) => {
    const [kind, low] = [token >> 3, token & 7];
    if (kind === 5) {
      const { cycles, at } = others[low] ?? { cycles: NaN };
      assert.ok(at?.includes(cycle % 512) ?? true, `switch ${low} at ${cycle % 512}`);
      // or.l is 2 cycles shorter in front of a switch.
      const before = (program[index - 1] ?? 0) >> 3;
      assert.ok(low === 0 || before === 0 || before > 3, 'no or.l in front of a switch');
      cycle += cycles;
      if (low === 7) {
        // Up to here in lines 4 to 33. From here on after the top border.
        assert.equal(cycle, 80 + 29 * 512 + 28 + 200 + 16);
        cycle = 248;
      }
      return;
    }
    const group = registers[low];
    if (kind === 0) {
      assert.equal(group, undefined);
      registers[low] = { number: begun++, done: 1 };
    } else {
      assert.ok(group);
      assert.equal(Math.min(group.done, 4), kind);
      registers[low] = group.done === 7 ? undefined : { ...group, done: group.done + 1 };
      finished += group.done === 7 ? 1 : 0;
    }
    cycle += cyclesOf[kind] ?? NaN;
  });
  assert.deepEqual([begun, finished], [groupsPerHalf, groupsPerHalf]);
  // From the first displayed line to the end of the last one that can be seen, 274 in all.
  assert.equal(cycle, 274 * 512 - 4 + 16);
  // TUNNEL_HALF and TUNNEL_BEFORE in src/effects/tunnel.s
  assert.equal(programBytes(tunnelProgram()), 38_256);
  assert.equal(programBytes(tunnelProgramBefore()), 4_868);
});

test('the plasma has 7 colours in every cycle, as many darker ones, and black for the border', () => {
  const colours = new Set(
    Array.from({ length: 416 * 276 }, (_, index) => plasmaColour(pentagramField, index % 416, Math.floor(index / 416))),
  );
  assert.deepEqual([...colours].sort((a, b) => a - b), Array.from({ length: steps }, (_, index) => index + 1));
  const palettes = Array.from({ length: cycle }, (_, position) => plasmaPalette(position));
  assert.ok(palettes.every((palette) => palette.length === 16 && palette[0] === 0 && palette.every(isStColour)));
  assert.deepEqual(plasmaPalette(cycle), plasmaPalette(0));
  const brightness = (colour: number): number => (colour >> 8) + ((colour >> 4) & 7) + (colour & 7);
  palettes.forEach((palette) =>
    palette.slice(1, 8).forEach((colour, index) =>
      assert.ok(brightness(palette[index + 9] ?? NaN) <= brightness(colour) / 2, 'the shadow can be seen')));
});

test('the blood on the loading screen starts below the picture and ends above it, and only adds plane 3', () => {
  const frames = Array.from({ length: 64 }, (_, frame) => frame);
  assert.ok(frames.every((frame) => Math.max(...bloodHeights(0, frame)) <= 4));
  assert.ok(frames.every((frame) => bloodHeights(204 * levelOfLine, frame).every((height) => height === 200)));
  // loading_vbl reads both waves with offsets in frames and columns, and with their sum a line behind them.
  const words = signedWordsOf(loadingTable());
  assert.equal(words.length, 2 * (64 + 40) + 213);
  assert.ok(words.slice(0, 208).every((offset) => Math.abs(offset) <= 4 && offset % 2 === 0));
  assert.deepEqual([words[208], words[212], words[412], words[420]], [32_000, 32_000, 0, 0]);
  const picture = loadingPicture();
  assert.deepEqual(withBlood(picture, Array<number>(40).fill(200)), picture);
  assert.ok(withBlood(picture, Array<number>(40).fill(0)).pixels.every((colour, index) => colour === ((picture.pixels[index] ?? NaN) & 7)));
});

test('the lights of the title are black at the border, never golden, and the same after a cycle', () => {
  const palettes = Array.from({ length: lightCycle }, (_, line) => litPalette(line, 0));
  assert.ok(palettes.every((palette) => palette.length === 16 && palette[0] === 0 && palette.every(isStColour)));
  // On the letters green never gets ahead of blue as in gold: at most by one step.
  assert.ok(palettes.flatMap((palette) => palette.slice(8)).every((colour) => ((colour >> 4) & 7) - (colour & 7) <= 1));
  assert.ok(new Set(palettes.map((palette) => palette.join())).size > 50);
  assert.deepEqual(litPalette(300, 0), litPalette(300 - lightCycle, 0));
  assert.deepEqual(litPalette(5, lightCycle), litPalette(5, 0));
  // TITLE_DEGREES and TITLE_CYCLE in src/effects/title.s
  assert.deepEqual([lightShades().length, lightDegrees().length], [1024, 512]);
  assert.ok(lightDegrees().every((degree) => degree < 32));
  // TITLE_EYES_AT and TITLE_EYES_LINES: colour 15 is nowhere else.
  const eyes = titlePicture().pixels.flatMap((colour, index) => (colour === 15 ? [Math.floor(index / 416)] : []));
  assert.deepEqual([Math.min(...eyes), Math.max(...eyes)], [124, 128]);
  assert.ok(encodeStrip(scrollText).every((_, at, strip) =>
    at % 4 !== 0 || ((strip[at] ?? 0) & (strip[at + 1] ?? 0) & (strip[at + 2] ?? 0) & (strip[at + 3] ?? 0)) === 0));
});

test('the shadow is there before the line it falls on, and gone before the plasma is', () => {
  const bends = signedWordsOf(shadowBend());
  assert.equal(bends.length, 256 + shadowRows);
  assert.ok(bends.every((pixels) => pixels >= 0 && pixels <= 16));
  // Two lines of the monitor, from the second one on, for each of the text.
  assert.ok(Array.from({ length: shadowRows }, (_, row) => row).every((row) => 2 * row + 2 < shadowTop + row));

  const strip = shadowStrip();
  // plasma_vbl shifts two words at a time, the first one behind those that can be seen.
  const furthest = (shadowRows - 1) * shadowStride + (shadowLast >> 4) * 2 + 2 * (shadowWords + 1) + 4;
  assert.ok(furthest <= strip.length);
  // It takes 4 frames for a column, so the text must not get there earlier.
  assert.ok(Math.floor(16 / shadowSpeed) >= 4);
  assert.equal(shadowRows % 4, 0);
  // Before that plasma_init shifts only the last column that can be seen: the others are empty.
  assert.ok(Array.from({ length: shadowRows }, (_, row) => row * shadowStride).every((row) =>
    strip.subarray(row, row + 2 * shadowWords).every((byte) => byte === 0)));
  const seen = (moved: number): boolean =>
    Array.from({ length: 412 * 276 }, (_, index) => isInShadow(index % 412, Math.floor(index / 412), moved, index % 256)).includes(true);
  assert.deepEqual([0, 300, shadowLast].map(seen), [false, true, false]);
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
  // plasma_init only works out the first of them.
  assert.deepEqual(plasmaColours().subarray(cycle * 32), plasmaColours().subarray(0, plasmaColours().length - cycle * 32));
  assert.equal(lineBytes(allOpen), 230);
});
