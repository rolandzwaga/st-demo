import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { digestIn, facePath, readFace, sourceDigest } from '../../tools/face/asset.ts';
import { brightest, groups, rows } from '../../tools/face/light.ts';
import { lightPlaces, view } from '../../tools/face/way.ts';
import { faceBar, faceBars, faceBegins, faceFrame, faceParts, faceTimes, momentAt } from '../../tools/graphics/face.ts';
import { allPlaces, stillSizes } from '../../tools/graphics/still.ts';
import { processionBar } from '../../tools/procession/times.ts';
import { frameOfBar } from '../../tools/sound/dubstep.ts';

const moments = Array.from({ length: faceTimes.ends }, (_, frame) => momentAt(frame));
/** The colours in a frame, and where they are. */
const lit = (frame: number): readonly { readonly x: number; readonly y: number }[] => {
  const { rgb } = faceFrame(frame);
  return Array.from({ length: view.width * view.height }, (_, index) => index)
    .filter((index) => rgb.readUIntBE(index * 3, 3) !== 0)
    .map((index) => ({ x: index % view.width, y: Math.floor(index / view.width) }));
};

test('the face on the disk is the one that the sculpture describes', async () => {
  // If not: npm run sculpt
  assert.ok(digestIn(await readFile(facePath)).equals(await sourceDigest()));
  const { picture, levels } = readFace();
  assert.equal(picture.length, view.width * view.height);
  assert.equal(levels.length, lightPlaces * rows * groups);
  assert.ok(picture.every((group) => group <= groups) && levels.every((level) => level <= brightest));
});

test('the part lasts from the crosses to the procession', () => {
  assert.equal(frameOfBar(faceBar), faceBegins);
  assert.equal(faceBar + faceBars, processionBar);
  assert.equal(frameOfBar(processionBar) - frameOfBar(faceBar), faceTimes.ends);
});

test('the flame goes on from each frame to the next, without a leap', () => {
  moments.slice(1).forEach((moment, index) => {
    const before = moments[index] ?? moment;
    assert.ok(moment.step >= 0 && moment.step <= 4 * (allPlaces - 1));
    assert.ok(Math.abs(moment.step - before.step) <= 4, `the light in frame ${index + 1}`);
    assert.ok(Math.hypot(moment.left - before.left, moment.top - before.top) <= 6, `the flame in frame ${index + 1}`);
  });
});

test('the eyes open once, blink once, and are what is left when the flame is gone', () => {
  const { opens, dark, blinks, closes } = faceTimes;
  assert.ok(moments.slice(0, opens).every(({ eyes }) => eyes === 0));
  const changes = moments.map(({ eyes }) => eyes !== 0).filter((open, index, all) => open !== all[index - 1]);
  assert.deepEqual(changes, [false, true, false, true, false]);
  assert.equal(moments[blinks]?.eyes, 0);
  assert.ok(moments.slice(dark).every(({ strength }) => strength === 0));
  const left = lit(dark + 40);
  assert.ok(left.length > 200 && left.every(({ x, y }) => Math.abs(Math.abs(x - 208) - 38) <= 13 && Math.abs(y - 126) < 12));
  assert.equal(lit(closes + 20).length, 0);
});

test('nothing of the face is seen before the flame burns', () => {
  assert.equal(lit(faceTimes.burns - 1).length, 0);
  assert.ok(lit(faceTimes.burns + 40).length > 1000);
});

test('no index in the script is beyond its table', () => {
  const script = faceParts().FACE_SCRIPT;
  Array.from({ length: faceTimes.ends }, (_, frame) => script.subarray(frame * 8, frame * 8 + 8)).forEach((record, frame) => {
    const [place = NaN, quarter = NaN, strength = NaN, eyes = NaN, flame = NaN, top = NaN] = record;
    assert.ok(place < allPlaces && (place < allPlaces - 1 || quarter === 0) && quarter < 4, `frame ${frame}`);
    // Odd rows use the next strength.
    assert.ok(strength < (stillSizes['FACE_STRENGTHS'] ?? 0) - 1 && eyes < (stillSizes['FACE_LOOKS'] ?? 0), `frame ${frame}`);
    assert.ok(flame >> 4 < (stillSizes['FACE_SHAPES'] ?? 0) && top + 16 < rows, `frame ${frame}`);
  });
});
