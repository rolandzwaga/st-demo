import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  allOpen,
  expectedCapture,
  lineBytes,
  overscanPattern,
  rasterColours,
  toOverscanMemory,
  visible,
} from '../../tools/graphics/overscan.ts';
import type { Borders } from '../../tools/graphics/overscan.ts';
import { drawIndexed, toPlanar } from '../../tools/graphics/planar.ts';
import { testPalette, testPattern } from '../../tools/graphics/test-pattern.ts';

const closed: Borders = { top: false, bottom: false, left: false, right: false };

test('open side borders make the line longer by a fixed number of bytes', () => {
  assert.equal(lineBytes(closed), 160);
  assert.equal(lineBytes({ ...closed, left: true }), 186);
  assert.equal(lineBytes({ ...closed, right: true }), 204);
  assert.equal(lineBytes(allOpen), 230);
});

test('with all borders closed the memory is that of the ordinary screen', () => {
  assert.deepEqual(toOverscanMemory(overscanPattern, closed), toPlanar(testPattern));
});

test('with all borders open the first line is an ordinary one, and 275 long ones follow', () => {
  const memory = toOverscanMemory(overscanPattern, allOpen);
  assert.equal(memory.length, 160 + 275 * 230);

  // A single pixel at the left edge of the second line. Hatari shows long lines 4
  // pixels further left, so it is the fifth pixel of the line in memory.
  const dot = drawIndexed(visible.width, visible.height, (x, y) => (x === 0 && y === 1 ? 1 : 0));
  const lit = [...toOverscanMemory(dot, allOpen)].flatMap((byte, at) => (byte === 0 ? [] : [[at, byte]]));
  assert.deepEqual(lit, [[160, 0b0000_1000]]);
});

test('the raster shows only where the picture has colour 0, and not in the first line', () => {
  const empty = drawIndexed(visible.width, visible.height, (x) => (x < 160 ? 1 : 0));
  const { rgb } = expectedCapture(empty, testPalette, allOpen, [0x700]);
  const at = (x: number, y: number): readonly number[] => [
    ...rgb.subarray((y * visible.width + x) * 3, (y * visible.width + x + 1) * 3),
  ];
  assert.deepEqual(at(170, 0), [0, 0, 0]);
  assert.deepEqual(at(159, 1), [0xee, 0xee, 0xee]);
  assert.deepEqual(at(160, 1), [0xee, 0, 0]);
  assert.deepEqual(at(229, 1), [0, 0, 0]);
  assert.deepEqual(at(170, 2), [0, 0, 0]);
});

test('the raster has one ST colour for each line read after the first', () => {
  assert.equal(rasterColours.length, 275);
  assert.ok(rasterColours.every((colour) => (colour & ~0x777) === 0));
  assert.deepEqual(rasterColours.slice(-2), [0, 0]);
});
