/**
 * Border removal: each border on its own and all of them together, in all four
 * wake-up states, across cold boots, and after a frame that came too late.
 *
 * Needs the installed toolchain: npm run toolchain:install
 */

import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { build, engineTestSource, repoRoot } from '../../tools/build/build.ts';
import { compareFrames } from '../../tools/frames/frame.ts';
import { checkGolden } from '../../tools/frames/golden.ts';
import { decodePng } from '../../tools/frames/png.ts';
import {
  allOpen,
  expectedCapture,
  overscanPattern,
  toOverscanMemory,
} from '../../tools/graphics/overscan.ts';
import type { Borders } from '../../tools/graphics/overscan.ts';
import { toPaletteWords } from '../../tools/graphics/planar.ts';
import { testPalette } from '../../tools/graphics/test-pattern.ts';
import { wakeUpStates } from '../../tools/hatari/plan.ts';
import type { FrameAction, RunSpec, WakeUpState } from '../../tools/hatari/plan.ts';
import { runHatari } from '../../tools/hatari/run.ts';
import type { RunResult } from '../../tools/hatari/run.ts';
import { takeover } from './moments.ts';

const golden = fileURLToPath(new URL('../golden/overscan.png', import.meta.url));
const failureDir = join(repoRoot, 'build', 'golden-failures');
const experiment = join(repoRoot, 'src', 'experiments', 'open_borders.s');

/** The picture of the experiments is there by then. */
const settledFrame = 800;

const closed: Borders = { top: false, bottom: false, left: false, right: false };

let dir = '';

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'st-demo-borders-'));
});

after(async () => {
  await rm(dir, { recursive: true, force: true });
});

/** An image that opens these borders and shows the diagnostic picture. */
const buildExperiment = async (
  name: string,
  borders: Borders,
  definitions: readonly string[] = [],
): Promise<string> => {
  const outDir = join(dir, name);
  const payload = join(outDir, 'experiment.s');
  await mkdir(outDir, { recursive: true });
  await Promise.all([
    writeFile(join(outDir, 'picture.pal'), toPaletteWords(testPalette)),
    writeFile(join(outDir, 'picture.scr'), toOverscanMemory(overscanPattern, borders)),
    writeFile(
      payload,
      [
        ...Object.entries(borders).map(
          ([side, open]) => `OPEN_${side.toUpperCase()} equ ${open ? 1 : 0}`,
        ),
        ...definitions,
        `        include "${experiment}"`,
        '',
      ].join('\n'),
    ),
  ]);
  return (await build({ outDir, payload })).image;
};

const run = async (
  name: string,
  image: string,
  actions: readonly FrameAction[],
  options: Pick<RunSpec, 'after' | 'wakeUpState'> = {},
): Promise<RunResult> => {
  const result = await runHatari(
    {
      media: { kind: 'floppy', image },
      display: 'headless',
      frames: Math.max(...actions.map(({ frame }) => frame)) + 5,
      actions,
      ...options,
    },
    { outDir: join(dir, name) },
  );
  assert.ok(result.ok, result.log);
  return result;
};

/** The first cycle of an ordinary line's display, which tells the states apart. */
const displayStart: Readonly<Record<WakeUpState, number>> = { 1: 56, 2: 59, 3: 57, 4: 58 };

const variants: readonly (readonly [string, Borders])[] = [
  ['no', closed],
  ['the top', { ...closed, top: true }],
  ['the bottom', { ...closed, bottom: true }],
  ['the left', { ...closed, left: true }],
  ['the right', { ...closed, right: true }],
  ['every', allOpen],
];

variants.forEach(([which, borders], index) =>
  test(`with ${which} border open the picture is where it should be, in every wake-up state`, async () => {
    const image = await buildExperiment(`variant${index}`, borders);
    const expected = expectedCapture(overscanPattern, testPalette, borders);
    await Promise.all(
      wakeUpStates.map(async (state) => {
        const { screenshots, log } = await run(
          `variant${index}-ws${state}`,
          image,
          [
            { frame: settledFrame, screenshot: 'first.png' },
            {
              frame: settledFrame + 1,
              screenshot: 'second.png',
              debuggerCommands: ['trace video_border_h,video_border_v'],
            },
          ],
          { wakeUpState: state },
        );
        const frames = await Promise.all(screenshots.map((path) => readFile(path)));
        frames.map(decodePng).forEach((frame) =>
          assert.deepEqual(compareFrames(expected, frame), { kind: 'same' }, `state ${state}`),
        );
        // Every switch makes Hatari report the line's display. This shows that the
        // state was the one asked for.
        if (borders.top) assert.match(log, new RegExp(`H_DE ${displayStart[state]}<->`));
      }),
    );
  }),
);

test('twenty cold boots, each in another second, all show the golden frame', async () => {
  const outDir = join(dir, 'engine');
  const { image } = await build({ outDir, payload: engineTestSource });
  const after = await takeover(outDir);
  const boots = Array.from({ length: 20 }, (_, index) => index);
  await Promise.all(
    boots.map(async (index) => {
      // Hatari varies the boot with the time of day in seconds (docs/timing.md).
      await pause(index * 1050);
      const { screenshots } = await run(`boot${index}`, image, [
        { frame: 80, screenshot: 'settled.png' },
      ], { after });
      const { ok, message } = await checkGolden({
        golden,
        capture: screenshots[0] ?? '',
        failureDir,
        name: `overscan-boot-${index}`,
      });
      assert.ok(ok, message);
    }),
  );
});

test('after a frame that comes too late, the picture is right again within a few', async () => {
  // 150,000 cycles: most of a frame. The interrupt is served far too late.
  const image = await buildExperiment('late', allOpen, [
    `DISTURB_AT equ ${settledFrame}`,
    'DISTURB_FOR equ 12500',
  ]);
  const expected = expectedCapture(overscanPattern, testPalette, allOpen);
  const at = Array.from({ length: 20 }, (_, index) => index + 1);
  const { screenshots } = await run(
    'late-run',
    image,
    at.map((frame) => ({ frame, screenshot: `at-${frame}.png` })),
    // The ROM's count of frames, which the experiment goes by, is not that of Hatari.
    { after: `($466).l = ${settledFrame}` },
  );
  const kinds = (await Promise.all(screenshots.map((path) => readFile(path))))
    .map(decodePng)
    .map((frame) => compareFrames(expected, frame).kind);
  assert.ok(kinds.slice(0, 10).includes('different'), 'no frame was disturbed');
  assert.deepEqual(new Set(kinds.slice(10)), new Set(['same']));
});
