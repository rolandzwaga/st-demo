/**
 * Interrupts and timing: taking them from the ROM and giving them back, what
 * routines cost, and the first raster routine.
 *
 * Needs the installed toolchain: npm run toolchain:install
 */

import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build, engineTestSource, repoRoot } from '../../tools/build/build.ts';
import { checkGolden } from '../../tools/frames/golden.ts';
import { debuggerValues } from '../../tools/hatari/log.ts';
import type { FrameAction } from '../../tools/hatari/plan.ts';
import { runHatari } from '../../tools/hatari/run.ts';
import type { RunResult } from '../../tools/hatari/run.ts';
import { measure } from '../../tools/measure/measure.ts';
import { parseProfile } from '../../tools/measure/profile.ts';
import { labelsOf, reaching } from './moments.ts';

const golden = fileURLToPath(new URL('../golden/overscan.png', import.meta.url));
const engine = (name: string): string => join(repoRoot, 'src', 'engine', name);

let dir = '';

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'st-demo-timing-'));
});

after(async () => {
  await rm(dir, { recursive: true, force: true });
});

const run = async (
  name: string,
  payload: string,
  actions: readonly FrameAction[],
  {
    frames = Math.max(...actions.map(({ frame }) => frame)) + 10,
    from,
  }: { readonly frames?: number; /** Count from when it reaches this label. */ readonly from?: string } = {},
): Promise<RunResult> => {
  const outDir = join(dir, name);
  const { image } = await build({ outDir, payload });
  const result = await runHatari(
    {
      media: { kind: 'floppy', image },
      display: 'headless',
      frames,
      actions,
      ...(from === undefined ? {} : { after: reaching(await labelsOf(outDir), from) }),
    },
    { outDir: join(dir, `${name}-run`) },
  );
  assert.ok(result.ok, result.log);
  return result;
};

const payloadFrom = async (name: string, lines: readonly string[]): Promise<string> => {
  const path = join(dir, `${name}.s`);
  await writeFile(
    path,
    ['        include "atari.i"', '        org     LOAD_ADDRESS', ...lines, ''].join('\n'),
  );
  return path;
};

test('a program that gives the interrupts back can return to the ROM', async () => {
  // Asks the keyboard for the time. Its answer, 7 bytes, comes in by interrupt.
  const askKeyboard = '        move.b  #$1c,$fffffc02.w';
  const wait = (frames: number): readonly string[] => [
    `        move.w  #${frames - 1},d3`,
    '        bsr.w   wait',
  ];
  const leaving = await payloadFrom('leaving', [
    '        bra.s   main',
    'taken:  dc.l    0                       ; +2   200 Hz clock when we took over',
    'late:   dc.l    0                       ; +6   and when we gave back',
    'full:   dc.b    0                       ; +10  keyboard port at that moment',
    'empty:  dc.b    0                       ; +11  and after another question to it',
    'main:',
    '        bsr.w   drives_wait_off',
    '        bsr.w   interrupts_take',
    '        move.l  $4ba.w,taken',
    ...wait(50),
    askKeyboard,
    ...wait(50),
    '        move.b  $fffffc00.w,full',
    '        move.l  $4ba.w,late',
    '        bsr.w   interrupts_restore',
    ...wait(10),
    askKeyboard,
    ...wait(10),
    '        move.b  $fffffc00.w,empty',
    'leave:  rts',
    'wait:   bsr.w   frame_wait',
    '        dbra    d3,wait',
    '        rts',
    ...['drives.s', 'interrupts.s', 'music.s', 'palette.s', 'screen.s'].map((name) => `        include "${name}"`),
  ]);
  // In frames since the return to the ROM.
  const desktopThere = 1300;
  const [left, never] = await Promise.all([
    run('leaving', leaving, [
      // Before it leaves: TOS 1.04 clears the memory soon after.
      { frame: 0, debuggerCommands: ['e ($10002).l', 'e ($10006).l', 'e ($1000a).b', 'e ($1000b).b'] },
      { frame: desktopThere - 100, debuggerCommands: ['e ($4ba).l'] },
      { frame: desktopThere, screenshot: 'desktop.png', debuggerCommands: ['e ($4ba).l', 'e ($70).l'] },
    ], { from: 'leave' }),
    run('never', await payloadFrom('never', ['leave:  rts']), [
      { frame: desktopThere, screenshot: 'desktop.png', debuggerCommands: ['e ($70).l'] },
    ], { from: 'leave' }),
  ]);

  const [taken = 0, late, full = 0, empty = 0, clock = 0, clockLater = 0, vector] =
    debuggerValues(left.log);
  assert.ok(taken > 0);
  assert.equal(late, taken, 'the 200 Hz clock stood still while we had the interrupts');
  // 100 frames are 1.998 seconds, 399.6 ticks. A machine whose interrupts nobody took has the same.
  assert.ok([399, 400].includes(clockLater - clock), `and runs again, at 200 Hz: ${clockLater - clock}`);
  assert.equal(vector, debuggerValues(never.log)[0]);
  // Bit 0: a byte is waiting to be read.
  assert.equal(full & 1, 1, 'the keyboard answered while nobody was listening');
  assert.equal(empty & 1, 0, 'the ROM has read that, and the second answer');

  const [desktop, expected] = await Promise.all(
    [left, never].map(({ screenshots }) => readFile(screenshots[0] ?? '')),
  );
  assert.ok(expected !== undefined && desktop?.equals(expected), 'the desktops differ');
});

test('the demo starts again after a reset while it has the interrupts', async () => {
  await Promise.all(
    ['soft', 'hard'].map(async (kind) => {
      const state = ['e ($10000).w', 'e ($70).l'];
      // Hatari counts its frames from zero again after a reset, but not those after which it
      // stops. So the second look is 10 frames later in the second boot than the first one was in
      // the first.
      const result = await run(
        `reset-${kind}`,
        engineTestSource,
        [
          { frame: 80, debuggerCommands: [...state, 'w $10000 0 0', state[0] ?? '', `reset ${kind}`] },
          { frame: 90, screenshot: 'again.png', debuggerCommands: state },
        ],
        { frames: 100, from: 'interrupts_take' },
      );
      const [code, vector, wiped, codeAgain, vectorAgain] = debuggerValues(result.log);
      assert.ok(vector !== undefined && vector > 0x10000 && vector < 0x20000, 'we have the interrupt');
      assert.equal(wiped, 0);
      assert.equal(codeAgain, code, 'the demo was loaded again');
      assert.equal(vectorAgain, vector);
      const { ok, message } = await checkGolden({
        golden,
        capture: result.screenshots[0] ?? '',
        failureDir: join(repoRoot, 'build', 'golden-failures'),
        name: `overscan-after-${kind}-reset`,
      });
      assert.ok(ok, message);
    }),
  );
});

test('measuring a routine gives its cycles, and refuses to give wrong ones', async () => {
  const fill = {
    routine: 'palette_fill',
    sources: [engine('palette.s')],
    setup: ['move.w #$700,d0'],
    calls: 100,
    handler: false,
  };
  const [filled, handled] = await Promise.all([
    measure({ ...fill, outDir: join(dir, 'fill') }),
    measure({
      ...fill,
      routine: 'vbl_handler',
      sources: [engine('interrupts.s'), engine('music.s')],
      setup: [],
      handler: true,
      outDir: join(dir, 'handler'),
    }),
    // It waits for an interrupt that cannot come.
    assert.rejects(
      measure({
        ...fill,
        routine: 'frame_wait',
        sources: [engine('screen.s'), engine('palette.s')],
        outDir: join(dir, 'endless'),
      }),
      /did not finish/,
    ),
    // An odd address.
    assert.rejects(
      measure({ ...fill, setup: ['lea 1.w,a1', 'move.w (a1),d0'], outDir: join(dir, 'crash') }),
      /CPU exception 3/,
    ),
  ]);
  // lea 8, moveq 4, 16 x move 8, dbra 15 x 12 and 16 the last time, rts 16.
  assert.equal(filled.cyclesPerCall, 8 + 4 + 16 * 8 + 15 * 12 + 16 + 16);
  assert.deepEqual(filled.lines.map(({ timesPerCall }) => timesPerCall), [1, 1, 16, 16, 1]);
  // The music's 348, the calls to it and saving its registers; 44 without it.
  assert.equal(handled.cyclesPerCall, 480);
});

test('one interrupt per scanline costs what docs/timing.md says', async () => {
  const source = join(repoRoot, 'src', 'experiments', 'raster_budget.s');
  const passes = 'e ($10050).l';
  const [counted, profiled] = await Promise.all([
    run('raster', source, [540, 590, 650, 750].map((frame) => ({ frame, debuggerCommands: [passes] }))),
    run('raster-profile', source, [
      { frame: 650, debuggerCommands: ['profile on'] },
      { frame: 750, debuggerCommands: ['profile save profile.txt', 'profile off', 'e ($10004).w'] },
    ]),
  ]);
  assert.deepEqual(debuggerValues(profiled.log), [0], 'no crash is recorded');

  // Two ways to the same figure: the passes the main program lost ...
  const [a = 0, b = 0, c = 0, d = 0] = debuggerValues(counted.log);
  const passCycles = 32;
  const lost = (((b - a) / 50 - (d - c) / 100) * passCycles) / 313;
  // ... and everything the profiler saw, less the main program and the VBL.
  const lines = parseProfile(profiled.log);
  const total = lines.reduce((sum, { cycles }) => sum + cycles, 0);
  // One more or less where the hundred frames begin and end: no two boots start
  // the program at exactly the same cycle.
  const handler = lines.filter(({ count }) => Math.abs(count - 31_300) <= 1);
  const [loop] = lines;
  const inHandler = handler.reduce((sum, { cycles }) => sum + cycles, 0) / 31_300;
  const vblCycles = 180;
  const perLine = (total - (loop?.count ?? 0) * passCycles - vblCycles * 100) / 31_300;

  assert.equal(handler.length, 6, 'all six instructions of the handler ran 313 times a frame');
  assert.ok(Math.abs(total / 100 - 160_256) < 2);
  assert.equal(Math.round(inHandler), 100);
  assert.equal(Math.round(lost), 158);
  assert.equal(Math.round(perLine), 158);
});
