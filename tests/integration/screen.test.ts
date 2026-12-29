/**
 * The engine's test picture, booted from a floppy image and compared with its golden
 * frame: the reference for opening the borders.
 *
 * Needs the installed toolchain: npm run toolchain:install
 */

import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build, engineTestSource, repoRoot } from '../../tools/build/build.ts';
import { checkGolden } from '../../tools/frames/golden.ts';
import { debuggerValues } from '../../tools/hatari/log.ts';
import { runHatari } from '../../tools/hatari/run.ts';
import { takeover } from './moments.ts';

const golden = fileURLToPath(new URL('../golden/overscan.png', import.meta.url));
const failureDir = join(repoRoot, 'build', 'golden-failures');

/** In frames since the demo took the interrupts. The picture is there soon after. */
const settledFrame = 80;

let dir = '';
let image = '';

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'st-demo-screen-'));
  image = (await build({ outDir: join(dir, 'build'), payload: engineTestSource })).image;
});

after(async () => {
  await rm(dir, { recursive: true, force: true });
});

test('the floppy boots into the borderless screen, exactly as in its golden frame', async () => {
  const at = [settledFrame, settledFrame + 100];
  const result = await runHatari(
    {
      media: { kind: 'floppy', image },
      display: 'headless',
      after: await takeover(join(dir, 'build')),
      frames: settledFrame + 110,
      actions: at.map((frame) => ({
        frame,
        screenshot: `at-${frame}.png`,
        debuggerCommands: [
          'info video',
          'info ym',
          'e ($ff820a).b',
          'e ($ff8260).b & 3',
          'e ($10004).w',
          'e ($70).l',
          'e ($466).l',
          'e ($4ba).l',
        ],
      })),
    },
    { outDir: join(dir, 'golden') },
  );
  assert.ok(result.ok, result.log);
  const { ok, message } = await checkGolden({
    golden,
    capture: result.screenshots[0] ?? '',
    failureDir,
    name: 'overscan',
  });
  assert.ok(ok, message);

  assert.match(result.log, /^Refresh rate : 50 Hz$/m);
  const values = debuggerValues(result.log);
  const [sync, resolution, crash, vector = 0, count = 0, clock] = values.slice(0, 6);
  const [laterCount = 0, laterClock] = values.slice(10);
  assert.deepEqual([sync, resolution, crash], [2, 0, 0]);
  // It is our handler that counts the frames, and it misses none. The ROM's 200 Hz
  // clock has stopped.
  assert.ok(vector > 0x10000 && vector < 0x20000);
  assert.equal(laterCount - count, 100);
  assert.equal(laterClock, clock);
  // Sound chip port A: bits 1 and 2 select the drives when they are 0.
  const portA = Number.parseInt(/^Reg \$0E : \$([0-9A-F]{2})$/m.exec(result.log)?.[1] ?? '0', 16);
  assert.equal(portA & 0b110, 0b110, 'a drive was left selected');
});
