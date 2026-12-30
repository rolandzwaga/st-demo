import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  columnAt, distances, eyeAt, kinds, land, landFrames, landLimits, landMap, landPatterns, landRays, landTune, looks, rays, reachAt, rowAt, shared, skyBands, view,
} from '../../tools/graphics/land.ts';

const map = landMap();

test('the looks of two columns have room in a word with a sign', () => {
  assert.equal(looks.flat().length, 3 * kinds);
  assert.ok(looks.flat().length <= 64);
  assert.ok(landPatterns().length <= 0x8000);
});

test('a height has room in a byte with a sign', () => {
  assert.ok(map.every(({ height, kind }) => height >= 0 && height <= 127 && kind > 0 && kind < kinds));
});

test('the way round of the tune is as long as the landscape', () => {
  assert.equal(landTune.returns - landTune.to + landTune.leaves - landTune.again, landFrames);
});

test('the sky is only seen where it has its colours', () => {
  const below = Array.from({ length: land.length }, (_, picture) => eyeAt(picture)).flatMap((eye) =>
    Array.from({ length: view.columns }, (_, column) => columnAt(map, eye, column).at(-1)?.row ?? view.rows));
  assert.ok(Math.max(...below) <= skyBands * 2);
});

test('the steps along a ray add up to where it goes, and stay in the map', () => {
  const table = landRays();
  Array.from({ length: rays }, (_, ray) => ray).forEach((ray) => {
    [distances.map((_, step) => step).slice(0, shared), distances.map((_, step) => step).slice(shared)].forEach((steps) => {
      steps.reduce((sum, step) => {
        const place = sum + table.readInt16BE((ray * distances.length + step) * 2);
        assert.equal(place, 2 * reachAt(ray, step));
        return place;
      }, 0);
    });
    distances.forEach((_, step) => {
      assert.ok(reachAt(ray, step) >= -land.width && reachAt(ray, step) < (land.beyond - 1) * land.width);
    });
  });
});

test('one comparison tells whether a place is hidden', () => {
  const limits = landLimits();
  distances.forEach((_, step) => {
    Array.from({ length: view.rows + 1 }, (_unused, row) => row).forEach((row) => {
      const limit = limits.readInt16BE((step * (view.rows + 1) + row) * 2);
      Array.from({ length: 128 }, (_unused, height) => height).forEach((height) => {
        [0, 2 * (kinds - 1)].forEach((kind) => {
          assert.equal(height * 256 + kind <= limit, rowAt(height, step) >= row, `height ${height}, step ${step}, row ${row}`);
        });
      });
    });
  });
});
