import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  chained, countAt, curveFrames, legionBar, legionBars, legionCounts, legionCross, legionPicture, legionTimes, restPicture, zoomPicture,
  zoomPictures, zoomWay,
} from '../../tools/graphics/legion.ts';
import { dubstep, frameOfBar } from '../../tools/sound/dubstep.ts';

const [width, height] = [320, 200];
const least = (values: readonly number[]): number => values.reduce((one, other) => Math.min(one, other), Infinity);
const most = (values: readonly number[]): number => values.reduce((one, other) => Math.max(one, other), -Infinity);

test('the part lasts from its bar to the end of the tune', () => {
  assert.equal(frameOfBar(legionBar), 5120);
  assert.equal(frameOfBar(legionBar + legionBars), dubstep.frames.length);
});

test('no picture of the zoom has a line with a hole in it', () => {
  // Everything below the hole would have another colour than both of its neighbours.
  Array.from({ length: zoomPictures }, (_, picture) => zoomPicture(picture)).forEach((pixels, picture) => {
    const streaks = Array.from({ length: width - 2 }, (_, index) => index + 1).filter((x) =>
      [150, 175, 199].every((y) => {
        const at = y * width + x;
        return pixels[at] !== pixels[at - 1] && pixels[at] !== pixels[at + 1] && pixels[at - 1] === pixels[at + 1];
      }));
    assert.deepEqual(streaks, [], `picture ${picture}`);
  });
});

test('the way goes from one picture to the next, and ends with the first one', () => {
  const [way, all] = [zoomWay(), 2 * zoomPictures];
  assert.equal(way.length, legionTimes.rests);
  [...way, 0].slice(1).forEach((place, index) => {
    const step = ((place - (way[index] ?? NaN) + all + zoomPictures) % all) - zoomPictures;
    assert.ok(Math.abs(step) <= 1, `from frame ${index} it goes ${step}`);
  });
});

test('the pictures are shown no sooner than they are drawn', () => {
  // legion_draw takes 4 frames for each, 2 are there before the first frame, and picture 1 comes first.
  const seen = zoomWay().slice(16, 16 + 4 * zoomPictures).map((place) => (place + zoomPictures - 1) % zoomPictures);
  assert.equal(seen[0], 0);
  seen.forEach((picture, frame) => assert.ok(picture <= 1 + Math.floor(frame / 4), `frame ${frame}: ${picture}`));
});

test('one pentagram is left, and stands in the middle of the screen', () => {
  const pixels = restPicture();
  const inside = Array.from(pixels.keys()).filter((at) => pixels[at] !== 0);
  const [columns, rows] = [inside.map((at) => at % width), inside.map((at) => Math.floor(at / width))];
  assert.ok(Math.abs(least(columns) + most(columns) - width) <= 2);
  assert.ok(least(rows) > 0 && most(rows) < height - 1);
});

test('the crosses are inverted ones', () => {
  const lines = legionCross();
  const widths = Array.from({ length: 24 }, (_, y) => 8 - (lines[y * 4] ?? 0).toString(2).replace(/0/g, '').length);
  assert.ok(widths.slice(0, 12).indexOf(8) >= 5, widths.join(' '));
  assert.ok(widths.slice(12).indexOf(8) >= 5, widths.join(' '));
});

test('666 crosses have come when the counter says so, and then it goes on without them', () => {
  assert.ok(countAt(legionTimes.counts - 1) <= chained && countAt(legionTimes.counts) - chained < 10);
  assert.ok(countAt(legionTimes.reached - 2) < 666);
  assert.equal(countAt(legionTimes.reached), 666);
  assert.equal(countAt(legionTimes.races - 1), 666);
  assert.equal(countAt(legionTimes.ends), 6_666_666);
  const counts = Array.from({ length: legionTimes.ends - legionTimes.counts + 1 }, (_, index) => countAt(legionTimes.counts + index));
  counts.slice(1).forEach((count, index) => assert.ok(count >= (counts[index] ?? NaN), `${index}`));
  const encoded = legionCounts();
  // Longs, a digit in every 4 bits.
  assert.deepEqual(counts.map((count) => Number.parseInt(String(count), 16)), counts.map((_, index) => encoded.readUInt32BE(index * 4)));
});

test('a curve is closed before the next one begins', () => {
  legionTimes.curves.slice(1).forEach((from, index) =>
    assert.ok(from - (legionTimes.curves[index] ?? NaN) >= curveFrames, `curve ${index}`));
});

test('in the end the screen is full of crosses', () => {
  const { pixels } = legionPicture(1270, 7);
  const count = pixels.filter((colour) => colour !== 0).length;
  assert.ok(count > 20_000, String(count));
});
