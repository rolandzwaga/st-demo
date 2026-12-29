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

test('a solid cross turns at 25 pictures a second, and every pixel is where it should be', async () => {
  const { image } = await build({ outDir, payload: join(repoRoot, 'src', 'experiments', 'vectors_test.s') });
  const labels = await labelsOf(outDir);
  const read = (label: string, size: 'w' | 'l'): string => `e ($${labels.get(label)?.toString(16)}).${size}`;
  // The whole movement is 1,024 pictures of two frames. Odd steps, so that both screens are seen.
  const frames = Array.from({ length: 48 }, (_, index) => 100 + index * 45);
  const { ok, log, screenshots } = await runHatari(
    {
      media: { kind: 'floppy', image },
      display: 'headless',
      frames: 2230,
      after: reaching(labels, 'interrupts_take'),
      actions: frames.map((frame) => ({
        frame,
        screenshot: `at-${frame}.png`,
        debuggerCommands: [read('picture', 'w'), read('worst', 'l')],
      })),
    },
    { outDir: join(outDir, 'run') },
  );
  assert.ok(ok, log);
  const values = debuggerValues(log);
  const pictures = frames.map((_, index) => values[index * 2] ?? NaN);
  // No picture was late in more than a thousand.
  const first = pictures[0] ?? NaN;
  pictures.forEach((picture, index) =>
    assert.ok(Math.abs(picture - first - ((frames[index] ?? NaN) - 100) / 2) < 1, `frame ${frames[index]}`));
  assert.ok((pictures.at(-1) ?? 0) - first > 1024);
  assert.equal(values.at(-1), 1, 'frames that had begun when the slowest picture was ready');

  const captures = await Promise.all(screenshots.map((path) => readFile(path)));
  captures.forEach((capture, index) => {
    // The one that is being drawn is not seen yet.
    const shown = (pictures[index] ?? NaN) - 1;
    const middle = crop(decodePng(capture), { x: 48, y: 29, width: 320, height: 200 });
    assert.deepEqual(compareFrames(expected(shown), middle), { kind: 'same' }, `picture ${shown}`);
  });
});
