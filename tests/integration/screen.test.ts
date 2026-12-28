/**
 * The test screen, booted from the floppy image and compared with its golden
 * frame: once at a fixed frame, and throughout ten minutes.
 *
 * Needs the installed toolchain: npm run toolchain:install
 */

import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build, repoRoot } from '../../tools/build/build.ts';
import { checkGolden } from '../../tools/frames/golden.ts';
import { debuggerValues } from '../../tools/hatari/log.ts';
import { runHatari } from '../../tools/hatari/run.ts';
import type { RunResult } from '../../tools/hatari/run.ts';

const golden = fileURLToPath(new URL('../golden/test-screen.png', import.meta.url));
const failureDir = join(repoRoot, 'build', 'golden-failures');

const tenMinutes = 30_000;
/** The first is well after the boot; the picture appears around frame 415. */
const firstCapture = 600;

let dir = '';
let image = '';

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'st-demo-screen-'));
  image = (await build({ outDir: join(dir, 'build') })).image;
});

after(async () => {
  await rm(dir, { recursive: true, force: true });
});

const run = async (name: string, captures: readonly number[]): Promise<RunResult> => {
  const last = captures.at(-1) ?? 0;
  const result = await runHatari(
    {
      media: { kind: 'floppy', image },
      display: 'headless',
      frames: last + 10,
      actions: captures.map((frame) => ({
        frame,
        screenshot: `at-${frame}.png`,
        debuggerCommands: [
          'e ($466).l',
          ...(frame === last
            ? ['info video', 'e ($ff820a).b', 'e ($ff8260).b & 3', 'e ($10004).w', 'e ($70).l', 'e ($4ba).l', 'info ym']
            : []),
        ],
      })),
    },
    { outDir: join(dir, name) },
  );
  assert.ok(result.ok, result.log);
  return result;
};

test('the floppy boots into the test screen, exactly as in its golden frame', async () => {
  const result = await run('golden', [firstCapture]);
  const { ok, message } = await checkGolden({
    golden,
    capture: result.screenshots[0] ?? '',
    failureDir,
    name: 'test-screen',
  });
  assert.ok(ok, message);

  // The mode was set by us or left right by the ROM; either way it is this one.
  assert.match(result.log, /^Refresh rate : 50 Hz$/m);
  assert.match(result.log, /^ {2}value at \(\$ff820a\)\.b = \$2$/m);
  assert.match(result.log, /^= %0 \(bin\), #0 \(dec\), \$0 \(hex\)$/m);
  assert.match(result.log, /^ {2}value at \(\$10004\)\.w = \$0$/m);
});

test('for ten minutes the picture does not change and no frame is missed', async () => {
  const captures = [
    firstCapture,
    ...Array.from({ length: tenMinutes / 1000 }, (_, index) => (index + 1) * 1000),
  ];
  const { screenshots, log } = await run('soak', captures);
  assert.equal(screenshots.length, captures.length);
  const [first, ...others] = await Promise.all(screenshots.map((path) => readFile(path)));
  const changedAt = captures.slice(1).filter((_, index) => !others[index]?.equals(first ?? Buffer.alloc(0)));
  assert.deepEqual(changedAt, []);

  const values = debuggerValues(log);
  const counted = values.slice(0, captures.length);
  const behind = captures.map((frame, index) => frame - (counted[index] ?? 0));
  assert.deepEqual(new Set(behind), new Set([behind[0]]), 'our count and the emulator\'s drift apart');
  // It was our handler that counted: the vector points into the payload, and the
  // ROM's 200 Hz clock stopped before the first capture.
  const [vector = 0, clock = 0] = values.slice(-2);
  assert.ok(vector > 0x10000 && vector < 0x20000);
  assert.ok(clock < firstCapture * 4);
  // Sound chip port A: bits 1 and 2 select the drives when they are 0.
  const portA = Number.parseInt(/^Reg \$0E : \$([0-9A-F]{2})$/m.exec(log)?.[1] ?? '0', 16);
  assert.equal(portA & 0b110, 0b110, 'a drive was left selected');

  const { ok, message } = await checkGolden({
    golden,
    capture: screenshots.at(-1) ?? '',
    failureDir,
    name: 'test-screen-after-ten-minutes',
  });
  assert.ok(ok, message);
});
