import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { brightest, groups, rows } from '../../tools/face/light.ts';
import { lightPlaces, view } from '../../tools/face/way.ts';
import { faceParts } from '../../tools/graphics/face.ts';
import { allPlaces, stillSizes } from '../../tools/graphics/still.ts';
import { wallFrame, wallMoments, wallParts } from '../../tools/graphics/wall.ts';
import { actNames, digestIn, readWall, sourceDigest, wallPath } from '../../tools/wall/asset.ts';
import { wallTimes } from '../../tools/wall/times.ts';

const isBlack = (act: (typeof actNames)[number], frame: number): boolean => wallFrame(act, frame).rgb.every((part) => part === 0);

test('the wall on the disk is the one that the skin describes', async () => {
  // If not: npm run sculpt:wall
  assert.ok(digestIn(await readFile(wallPath)).equals(await sourceDigest()));
  Object.values(readWall()).forEach(({ picture, levels }) => {
    assert.equal(picture.length, view.width * view.height);
    assert.equal(levels.length, lightPlaces * rows * groups);
    assert.ok(picture.every((group) => group <= groups) && levels.every((level) => level <= brightest));
  });
});

test('its tables are as long as those of the face, as the same routine shows them', () => {
  const lengths = (parts: Readonly<Record<string, Buffer>>) => Object.entries(parts).map(([name, { length }]) => [name, length]);
  actNames.forEach((act) => assert.deepEqual(lengths(wallParts(act)), lengths(faceParts())));
});

test('the face begins where the hands end, and both begin and end in the dark', () => {
  assert.equal(wallTimes.hands.begins + wallTimes.hands.ends, wallTimes.scream.begins);
  actNames.forEach((act) => {
    const { lights, dark, ends } = wallTimes[act];
    assert.equal(wallMoments(act).length, ends);
    assert.deepEqual([0, lights - 1, dark, ends - 1].map((frame) => isBlack(act, frame)), [true, true, true, true], act);
    assert.equal(isBlack(act, lights + 60), false, act);
  });
  // The hands go into the dark, the scream is cut off.
  assert.equal(isBlack('scream', wallTimes.scream.dark - 1), false);
});

test('the skin moves without a leap, and only forwards', () => {
  actNames.forEach((act) => wallMoments(act).slice(1).forEach(({ step, strength }, index) => {
    const before = wallMoments(act)[index]?.step ?? 0;
    assert.ok(step >= before && step - before <= 1 && step <= 4 * (allPlaces - 1), `${act}, frame ${index + 1}`);
    assert.ok(strength < (stillSizes['FACE_STRENGTHS'] ?? 0) - 1);
  }));
});

test('the light does not flash more than three times a second', () => {
  // The scream trembles by one strength at most.
  actNames.forEach((act) => {
    const strengths = wallMoments(act).map(({ strength }) => strength);
    const { lights, dark } = wallTimes[act];
    const isOn = strengths.slice(lights + 40, dark - 24);
    assert.ok(Math.max(...isOn) - Math.min(...isOn) <= 6, act);
  });
});
