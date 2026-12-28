import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { compareFrames, crop, differenceFrame } from '../../tools/frames/frame.ts';
import type { Frame } from '../../tools/frames/frame.ts';
import { checkGolden } from '../../tools/frames/golden.ts';
import { decodePng, encodePng } from '../../tools/frames/png.ts';
import { testPalette, testPattern } from '../../tools/graphics/test-pattern.ts';

const draw = (
  width: number,
  height: number,
  colourAt: (x: number, y: number) => readonly number[],
): Frame => ({
  width,
  height,
  rgb: Buffer.from(
    Array.from({ length: width * height }, (_, index) =>
      colourAt(index % width, Math.floor(index / width)),
    ).flat(),
  ),
});

const base = draw(8, 6, (x, y) => [x * 30, y * 40, 90]);
const changed = draw(8, 6, (x, y) =>
  (x === 2 && y === 1) || (x === 5 && y === 4) ? [1, 2, 3] : [x * 30, y * 40, 90],
);

test('a frame survives being written as PNG and read back', () => {
  assert.deepEqual(decodePng(encodePng(base)), base);
});

test('comparing counts the pixels that differ and says where they are', () => {
  assert.deepEqual(compareFrames(base, base), { kind: 'same' });
  assert.deepEqual(compareFrames(base, changed), {
    kind: 'different',
    pixels: 2,
    bounds: { x: 2, y: 1, width: 4, height: 4 },
  });
  assert.deepEqual(compareFrames(base, crop(base, { x: 0, y: 0, width: 4, height: 6 })), {
    kind: 'size',
  });
});

test('a region is cut out exactly and cannot go beyond the frame', () => {
  const region = { x: 3, y: 2, width: 4, height: 3 };
  assert.deepEqual(crop(base, region), draw(4, 3, (x, y) => [(x + 3) * 30, (y + 2) * 40, 90]));
  assert.throws(() => crop(base, { ...region, width: 6 }), /goes beyond/);
  assert.throws(() => crop(base, { ...region, x: -1 }), /not a region/);
});

test('the difference image marks exactly the pixels that differ', () => {
  const { rgb } = differenceFrame(base, changed);
  const red = Array.from({ length: 48 }, (_, index) => index).filter(
    (index) => rgb[index * 3] === 255,
  );
  assert.deepEqual(red, [1 * 8 + 2, 4 * 8 + 5]);
});

test('a capture that differs from its golden frame is kept, with a difference image', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'st-demo-golden-'));
  try {
    const [golden, capture, failureDir] = ['golden.png', 'capture.png', 'failures'].map((name) =>
      join(dir, name),
    ) as [string, string, string];
    await writeFile(golden, encodePng(base));
    await writeFile(capture, encodePng(changed));
    const check = { golden, capture, failureDir, name: 'case' };

    const bad = await checkGolden(check);
    assert.equal(bad.ok, false);
    assert.match(bad.message, /2 pixels differ, all within 4 x 4 at \(2, 1\)/);
    assert.deepEqual(await readFile(join(failureDir, 'case.actual.png')), await readFile(capture));
    assert.deepEqual(
      decodePng(await readFile(join(failureDir, 'case.difference.png'))),
      differenceFrame(base, changed),
    );

    const region = { x: 0, y: 2, width: 5, height: 4 };
    assert.deepEqual(await checkGolden({ ...check, region }), { ok: true, message: '' });
    const missing = await checkGolden({ ...check, golden: join(dir, 'none.png') });
    assert.equal(missing.ok, false);
    assert.match(missing.message, /no golden frame/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('the golden frame of the test screen is the picture it was made from', async () => {
  // Independent of the conversion to bitplanes and of the assembly code: the
  // description of the pattern, drawn straight into the area Hatari shows.
  const [left, top] = [48, 29];
  const rgbOf = (colour: number): readonly number[] =>
    [8, 4, 0].map((shift) => ((colour >> shift) & 7) * 0x22);
  const border = rgbOf(testPalette[0] ?? NaN);
  const expected = draw(416, 276, (x, y) => {
    const [column, line] = [x - left, y - top];
    const inside = column >= 0 && column < 320 && line >= 0 && line < 200;
    return inside
      ? rgbOf(testPalette[testPattern.pixels[line * 320 + column] ?? NaN] ?? NaN)
      : border;
  });
  const golden = decodePng(
    await readFile(new URL('../golden/test-screen.png', import.meta.url)),
  );
  assert.deepEqual(compareFrames(expected, golden), { kind: 'same' });
});
