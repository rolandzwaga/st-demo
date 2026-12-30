import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { pictureChanges, pictureCount, pictureOrder, processionFrame, processionParts, processionSizes, momentAt } from '../../tools/graphics/procession.ts';
import { digestIn, processionPath, readProcession, sourceDigest } from '../../tools/procession/asset.ts';
import { firstMoving, raises, steps, view } from '../../tools/procession/scene.ts';
import { processionBegins, processionTimes } from '../../tools/procession/times.ts';
import { wallTimes } from '../../tools/wall/times.ts';

const { width, height } = view;
const moments = Array.from({ length: processionTimes.ends }, (_, frame) => momentAt(frame));
const litIn = (frame: number): number => {
  const { rgb } = processionFrame(frame).shown;
  return Array.from({ length: width * height }, (_, pixel) => rgb.readUIntBE(pixel * 3, 3)).filter((colour) => colour !== 0).length;
};

test('the procession on the disk is the one that the scene describes', async () => {
  // If not: npm run sculpt:procession
  assert.ok(digestIn(await readFile(processionPath)).equals(await sourceDigest()));
  const { pictures, eyes } = readProcession();
  assert.equal(pictures.length, steps / 2 + raises);
  assert.ok(pictures.every((picture) => picture.length === width * height && picture.every((ink) => ink < 4)));
  assert.ok(eyes.length > 100);
  // What is above the monks does not move.
  assert.ok(pictures.every((picture) => picture.subarray(0, firstMoving * width).every((ink, at) => ink === pictures[0]?.[at])));
});

test('the part lasts from the face in the dark to the wall', () => {
  assert.equal(processionBegins + processionTimes.ends, wallTimes.hands.begins);
});

test('both halves of a picture are drawn before it is seen, into planes that are not', () => {
  moments.forEach((moment, frame) => {
    const before = moments[frame - 1];
    if (before === undefined || before.picture === moment.picture) return;
    const changed = moments.slice(0, frame).findLastIndex(({ picture }) => picture !== before.picture) + 1;
    const meanwhile = moments.slice(changed, frame);
    assert.ok(meanwhile.every(({ next, shown }) => next === moment.picture && shown === before.shown), `frame ${frame}`);
    assert.equal(new Set(meanwhile.map(({ half }) => half)).size, 2, `frame ${frame}`);
    assert.notEqual(before.shown, moment.shown, `frame ${frame}`);
  });
  // The eyes have the planes in which an empty picture was drawn last.
  const { watches } = processionTimes;
  assert.ok(moments.slice(watches - 10, watches).every(({ shown, next }) => shown === 'low' && next === pictureCount));
  assert.ok(moments.slice(watches).every(({ shown, picture }) => shown === 'eyes' && picture === pictureCount - 1));
});

test('they walk through all pictures of a step in order, and then the hoods come up', () => {
  const seen = moments.map(({ picture }) => picture).filter((picture, frame, all) => picture !== all[frame - 1]);
  seen.slice(0, 14 * steps).forEach((picture, index) => assert.equal(picture, index % steps));
  assert.deepEqual(seen.slice(14 * steps), [0, ...Array.from({ length: raises }, (_, index) => steps + index)]);
});

test('it begins in the dark, and in the end only eyes are seen, until these are gone', () => {
  const { appears, bright, dark, blinks, last } = processionTimes;
  assert.equal(litIn(appears - 1), 0);
  assert.ok(litIn(bright + 10) > 50_000);
  assert.ok(litIn(dark + 5) > 200 && litIn(dark + 5) < 3000);
  assert.equal(litIn(blinks), 0);
  assert.ok(litIn(last - 1) > 0 && litIn(last - 1) < 100);
  assert.equal(litIn(last + 4), 0);
});

test('the pictures can be made from what is packed, and no index is beyond its table', () => {
  assert.equal(pictureChanges().length, pictureOrder.length);
  assert.ok(pictureChanges().every((changes) => changes.length === (height - firstMoving) * 27 * 4));
  const { MONKS_SCRIPT: script, MONKS_CHANGES: changes, MONKS_INKS: inks } = processionParts();
  assert.equal(script.length, (processionTimes.ends + 1) * 8);
  assert.equal(inks.length, (processionSizes['MONKS_STRENGTHS'] ?? 0) * (processionSizes['MONKS_ROWS'] ?? 0) * 8);
  const from = Array.from({ length: processionTimes.ends + 1 }, (_, frame) => script.readUInt16BE(frame * 8 + 6));
  assert.ok(from.every((at, frame) => at % 8 === 0 && at >= (from[frame - 1] ?? 0) && at <= changes.length));
  // More would not be done before the next frame.
  assert.ok(from.slice(1).every((at, frame) => at - (from[frame] ?? 0) <= 32 * 8));
  Array.from({ length: processionTimes.ends }, (_, frame) => script.subarray(frame * 8, frame * 8 + 8)).forEach((record, frame) => {
    const [gate = NaN, torches = NaN, shown = NaN, eyes = NaN, next = NaN, where = NaN] = record;
    assert.ok(Math.max(gate, torches) < (processionSizes['MONKS_STRENGTHS'] ?? 0) && [0, 4, 8].includes(shown) && eyes < 2, `frame ${frame}`);
    assert.ok(next <= 2 * pictureCount && where < 4, `frame ${frame}`);
  });
});
