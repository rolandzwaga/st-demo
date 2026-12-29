/**
 * The experiment with solid 3D objects: a turning cross, against a model of it.
 *
 * Needs the installed toolchain: npm run toolchain:install
 */

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { build, repoRoot } from '../../tools/build/build.ts';
import { compareFrames, crop } from '../../tools/frames/frame.ts';
import type { Frame } from '../../tools/frames/frame.ts';
import { decodePng } from '../../tools/frames/png.ts';
import { vectorsPicture } from '../../tools/graphics/vectors.ts';
import { debuggerValues } from '../../tools/hatari/log.ts';
import { runHatari } from '../../tools/hatari/run.ts';
import { labelsOf, reaching } from './moments.ts';

const outDir = join(repoRoot, 'build', 'vectors-test');

const expected = (picture: number): Frame => {
  const { pixels, colours } = vectorsPicture(picture);
  const palette = [0, ...colours].map((colour) =>
    [colour >> 8, (colour >> 4) & 7, colour & 7].map((component) => component * 0x22));
  return { width: 320, height: 200, rgb: Buffer.from([...pixels].flatMap((pixel) => palette[pixel] ?? [])) };
};

test('a solid cross turns at 50 pictures a second, and every pixel is where it should be', async () => {
  const { image } = await build({ outDir, payload: join(repoRoot, 'src', 'experiments', 'vectors_test.s') });
  const labels = await labelsOf(outDir);
  const read = (label: string, size: 'w' | 'l'): string => `e ($${labels.get(label)?.toString(16)}).${size}`;
  // The whole movement is 2,048 pictures. With these steps all five screens are seen.
  const frames = Array.from({ length: 48 }, (_, index) => 100 + index * 46);
  const { ok, log, screenshots } = await runHatari(
    {
      media: { kind: 'floppy', image },
      display: 'headless',
      frames: 2280,
      after: reaching(labels, 'interrupts_take'),
      actions: frames.map((frame) => ({
        frame,
        screenshot: `at-${frame}.png`,
        debuggerCommands: [read('shown', 'w'), read('late', 'w')],
      })),
    },
    { outDir: join(outDir, 'run') },
  );
  assert.ok(ok, log);
  const values = debuggerValues(log);
  const pictures = frames.map((_, index) => values[index * 2] ?? NaN);
  // A new one in every frame, all through the movement.
  const first = pictures[0] ?? NaN;
  assert.deepEqual(pictures.map((picture) => picture - first), frames.map((frame) => frame - 100));
  assert.ok((pictures.at(-1) ?? 0) - first > 2048);
  assert.equal(values.at(-1), 0, 'frames for which no new picture was ready');

  const captures = await Promise.all(screenshots.map((path) => readFile(path)));
  captures.forEach((capture, index) => {
    const shown = pictures[index] ?? NaN;
    const middle = crop(decodePng(capture), { x: 48, y: 29, width: 320, height: 200 });
    assert.deepEqual(compareFrames(expected(shown), middle), { kind: 'same' }, `picture ${shown}`);
  });
});
