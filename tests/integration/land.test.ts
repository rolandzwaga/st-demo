/**
 * The experiment with a flight over a landscape, against a model of it.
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
import { flowed, land, landMap, landPicture, lavaFrames, skyAt, skyColour, view } from '../../tools/graphics/land.ts';
import { debuggerValues } from '../../tools/hatari/log.ts';
import { runHatari } from '../../tools/hatari/run.ts';
import { labelsOf, reaching } from './moments.ts';

const outDir = join(repoRoot, 'build', 'land-test');

test('a landscape is flown over at 25 pictures a second, and every pixel is where it should be', async () => {
  const map = landMap();
  const expected = (picture: number, moves: number): Frame => {
    const palette = flowed(moves);
    const colours = [...landPicture(map, picture)].map((pixel, index) => {
      return pixel === skyColour ? skyAt(Math.floor(index / 320) - view.top) : palette[pixel] ?? 0;
    });
    return {
      width: 320,
      height: 200,
      rgb: Buffer.from(colours.flatMap((colour) => [colour >> 8, (colour >> 4) & 7, colour & 7].map((part) => part * 0x22))),
    };
  };
  const { image } = await build({ outDir, payload: join(repoRoot, 'src', 'experiments', 'land_test.s') });
  const labels = await labelsOf(outDir);
  const read = (label: string): string => `e ($${labels.get(label)?.toString(16)}).w`;
  // The whole flight is 256 pictures. An odd number of frames between two captures: so both frames of a picture are seen.
  const every = 13;
  const frames = Array.from({ length: 44 }, (_, index) => 40 + index * every);
  const { ok, log, screenshots } = await runHatari(
    {
      media: { kind: 'floppy', image },
      display: 'headless',
      frames: (frames.at(-1) ?? 0) + 5,
      after: reaching(labels, 'land_draw'),
      actions: frames.map((frame) => ({
        frame,
        screenshot: `at-${frame}.png`,
        debuggerCommands: [read('land_picture'), read('land_late'), read('land_flow')],
      })),
    },
    { outDir: join(outDir, 'run') },
  );
  assert.ok(ok, log);
  const values = debuggerValues(log);
  const moments = frames.map((_, index) => {
    const [drawn = NaN, late = NaN, flow = NaN] = values.slice(index * 3, index * 3 + 3);
    return { shown: (drawn + land.length - 1) % land.length, late, moves: Math.floor(flow / lavaFrames) };
  });
  // Every picture is seen for two frames: none was late after the first of these.
  assert.deepEqual(new Set(moments.map(({ late }) => late)).size, 1);
  moments.slice(2).forEach(({ shown }, index) => {
    assert.equal((shown - (moments[index]?.shown ?? NaN) + land.length) % land.length, every);
  });

  const captures = await Promise.all(screenshots.map((path) => readFile(path)));
  captures.forEach((capture, index) => {
    const { shown, moves } = moments[index] ?? { shown: NaN, moves: NaN };
    const frame = decodePng(capture);
    const middle = crop(frame, { x: 48, y: 29, width: 320, height: 200 });
    assert.deepEqual(compareFrames(expected(shown, moves), middle), { kind: 'same' }, `picture ${shown}`);
    [0, 368].forEach((x) => {
      const border = crop(frame, { x, y: 0, width: 48, height: frame.height });
      assert.ok(border.rgb.every((part) => part === 0), `the border at picture ${shown}`);
    });
  });
});
