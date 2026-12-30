/**
 * The engine that runs effects one after the other: a picture and a box in turns for
 * ten minutes, and effects that break the contract (docs/engine.md).
 *
 * Needs the installed toolchain: npm run toolchain:install
 */

import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build, engineTestSource } from '../../tools/build/build.ts';
import { compareFrames } from '../../tools/frames/frame.ts';
import type { Frame } from '../../tools/frames/frame.ts';
import { decodePng } from '../../tools/frames/png.ts';
import { debuggerValues } from '../../tools/hatari/log.ts';
import type { FrameAction } from '../../tools/hatari/plan.ts';
import { runHatari } from '../../tools/hatari/run.ts';
import type { RunResult } from '../../tools/hatari/run.ts';
import { dubstep } from '../../tools/sound/dubstep.ts';
import { labelsOf, reaching } from './moments.ts';

const golden = fileURLToPath(new URL('../golden/overscan.png', import.meta.url));

/** src/include/atari.i */
const colours = { noRoom: 0x077, badEffect: 0x730 } as const;

let dir = '';

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'st-demo-effects-'));
});

after(async () => {
  await rm(dir, { recursive: true, force: true });
});

const run = async (
  name: string,
  image: string,
  actions: readonly FrameAction[],
  after?: string,
): Promise<RunResult> => {
  const result = await runHatari(
    {
      media: { kind: 'floppy', image },
      display: 'headless',
      frames: Math.max(...actions.map(({ frame }) => frame)) + 5,
      actions,
      ...(after === undefined ? {} : { after }),
    },
    { outDir: join(dir, name) },
  );
  assert.ok(result.ok, result.log);
  return result;
};

type Built = {
  readonly image: string;
  /** Debugger commands that print a long and a byte at a label. */
  readonly long: (label: string) => string;
  readonly byte: (label: string) => string;
  /** The moment at which it takes the interrupts. */
  readonly takesOver: string;
};

const buildWithLabels = async (name: string, payload?: string): Promise<Built> => {
  const outDir = join(dir, name);
  const { image } = await build({ outDir, ...(payload === undefined ? {} : { payload }) });
  const labels = await labelsOf(outDir);
  const read = (size: string) => (label: string) => {
    const address = labels.get(label);
    if (address === undefined) throw new Error(`no label ${label}`);
    return `e ($${address.toString(16)}).${size}`;
  };
  return { image, long: read('l'), byte: read('b'), takesOver: reaching(labels, 'interrupts_take') };
};

const inGroupsOf = <T>(size: number, values: readonly T[]): readonly (readonly T[])[] =>
  Array.from({ length: values.length / size }, (_, index) =>
    values.slice(index * size, (index + 1) * size),
  );

/** There and back again between 0 and `end`. */
const bounce = (position: number, end: number): number => {
  const at = position % (2 * end);
  return at <= end ? at : 2 * end - at;
};

/** box_glow in src/effects/box.s, as Hatari shows the colours. */
const glow = [0x357, 0x246, 0x235, 0x135, 0x124, 0x024, 0x013].map((colour) =>
  [colour >> 8, (colour >> 4) & 7, colour & 7].map((component) => component * 0x22),
);

/** The box effect as drawn for this frame, this many frames after a beat. */
const boxFrame = (frame: number, sinceBeat: number): Frame => {
  const [left, top] = [48 + bounce(2 * frame, 286), 29 + bounce(frame, 168)];
  const [background, box] = [
    glow[Math.min(sinceBeat, glow.length - 1)],
    [0xee, 0xee, 0xee],
  ];
  return {
    width: 416,
    height: 276,
    rgb: Buffer.from(
      Array.from({ length: 416 * 276 }, (_, at) => {
        const [x, y] = [at % 416, Math.floor(at / 416)];
        const inside = x >= left && x < left + 32 && y >= top && y < top + 32;
        return (inside ? box : background) ?? [];
      }).flat(),
    ),
  };
};

/** Vectors, interrupt masks and video mode: what an effect must not leave changed. */
const machineState = [
  ...Array.from({ length: 10 }, (_, index) => `e ($${(8 + index * 4).toString(16)}).l`),
  ...['$68', '$84', '$88', '$b4', '$b8', '$114', '$118'].map((address) => `e (${address}).l`),
  ...['$fffa07', '$fffa09', '$fffa13', '$fffa15', '$ff820a'].map((address) => `e (${address}).b`),
  'e ($ff8260).b & 3',
];

test('for more than ten minutes the effects follow each other without a trace and without a lost frame', async () => {
  const { image, long, byte, takesOver } = await buildWithLabels('engine', engineTestSource);
  const round = dubstep.frames.length;
  const rounds = 4;
  const inPicture = 80;
  const inBox = 1057;
  const at = Array.from({ length: rounds }, (_, index) => index * round);
  const commands = [
    ...['effect_frame', 'frames_missed', 'sequence_now', 'music_at'].map(long),
    byte('music_beat'),
    'e ($466).l',
    'e ($70).l',
    ...machineState,
  ];
  const { log, screenshots } = await run(
    'engine-run',
    image,
    at.flatMap((start) =>
      [inPicture, inBox].map((frame) => ({
        frame: start + frame,
        screenshot: `at-${start + frame}.png`,
        debuggerCommands: commands,
      })),
    ),
    takesOver,
  );
  const values = inGroupsOf(commands.length, debuggerValues(log));
  assert.equal(values.length, 2 * rounds);
  const pictures = values.filter((_, index) => index % 2 === 0);
  const boxes = values.filter((_, index) => index % 2 === 1);

  // The same frame of the same effect and of the tune, in every round: nothing drifts.
  [pictures, boxes].forEach((all) => {
    assert.equal(new Set(all.map(([frame, , entry, next]) => `${frame} ${entry} ${next}`)).size, 1);
    assert.deepEqual(new Set(all.map(([, missed]) => missed)), new Set([0]));
  });
  assert.notEqual(pictures[0]?.[6], boxes[0]?.[6], 'each effect has its own interrupt handler');
  const states = new Set(values.map((all) => all.slice(7).join(' ')));
  assert.equal(states.size, 1, [...states].join('\n'));

  const captures = (await Promise.all(screenshots.map((path) => readFile(path)))).map(decodePng);
  const picture = decodePng(await readFile(golden));
  captures.forEach((capture, index) => {
    // The debugger stops as a new frame begins. The capture is the one before it,
    // and showed what the frame routine had drawn in the frame before that.
    const [frame = NaN, , , , beat = NaN] = values[index] ?? [];
    const expected = index % 2 === 0 ? picture : boxFrame(frame - 1, beat >> 5);
    assert.deepEqual(compareFrames(expected, capture), { kind: 'same' }, `capture ${index}`);
  });
});

/** A payload whose sequence is one effect, written for a test. */
const payloadWith = async (
  name: string,
  memory: string,
  frameRoutine: readonly string[],
): Promise<string> => {
  await mkdir(join(dir, name), { recursive: true });
  const path = join(dir, name, 'test.s');
  await writeFile(
    path,
    [
      '        include "atari.i"',
      '        org     LOAD_ADDRESS',
      '        bra.w   main',
      '        include "crash_record.s"',
      'main:   lea     stack_top,sp',
      '        bsr.w   exceptions_install',
      '        bsr.w   drives_wait_off',
      '        bsr.w   interrupts_take',
      '        lea     table,a0',
      '        bra.w   sequence_run',
      'table:  dc.l    tested,100,0',
      '        dc.l    0',
      `tested: dc.l    init,frame,nothing,vbl_handler,${memory},${memory}`,
      'init:   lea     screen,a0',
      '        lea     colours,a1',
      'nothing: rts',
      'frame:',
      ...frameRoutine.map((line) => `        ${line}`),
      '        rts',
      ...['drives', 'effects', 'exceptions', 'fade', 'interrupts', 'music', 'palette', 'screen'].map(
        (file) => `        include "${file}.s"`,
      ),
      '        even',
      'black_vbl equ   vbl_handler',
      'samples_room equ $100000',
      'colours: ds.w   16',
      '        ds.b    1024',
      'stack_top:',
      '        cnop    0,256',
      'screen: ds.b    32000',
      '        cnop    0,256',
      'effect_memory:',
      '',
    ].join('\n'),
  );
  return path;
};

const paletteOf = async (name: string, memory: string, frame: readonly string[]) => {
  const { image } = await buildWithLabels(name, await payloadWith(name, memory, frame));
  const { log } = await run(`${name}-run`, image, [
    {
      frame: 900,
      debuggerCommands: Array.from(
        { length: 16 },
        (_, index) => `e ($${(0xff8240 + index * 2).toString(16)}).w`,
      ),
    },
  ]);
  return debuggerValues(log);
};

test('an effect that breaks its promises stops the demo with a colour of its own', async () => {
  const [behaved, overrun, tooLarge] = await Promise.all([
    paletteOf('behaved', '1000', ['clr.l   996(a5)']),
    paletteOf('overrun', '1000', ['clr.l   1000(a5)']),
    paletteOf('too-large', '$f0000', ['nop']),
  ]);
  assert.deepEqual(behaved, Array(16).fill(0));
  assert.deepEqual(overrun, Array(16).fill(colours.badEffect));
  assert.deepEqual(tooLarge, Array(16).fill(colours.noRoom));
});

test('frames that pass during a slow frame routine are counted, and the effect ends on time', async () => {
  // Longer than one frame and shorter than two: every other frame is missed.
  const name = 'slow';
  const slow = ['move.w  #20000,d1', '.wait: dbra d1,.wait'];
  const { image, long } = await buildWithLabels(name, await payloadWith(name, '0', slow));
  const read = ['frames_missed', 'effect_started'].map(long);
  const frames = [700, 1000, 1300];
  const { log } = await run(
    `${name}-run`,
    image,
    frames.map((frame) => ({ frame, debuggerCommands: read })),
  );
  const [first, second, third] = inGroupsOf(2, debuggerValues(log));
  // 300 frames are a whole number of rounds of 100 and the change-over, 3 or so.
  const missed = [
    (second?.[0] ?? NaN) - (first?.[0] ?? NaN),
    (third?.[0] ?? NaN) - (second?.[0] ?? NaN),
  ];
  missed.forEach((count) => assert.ok(count > 130 && count < 155, `${count} missed in 300`));
  assert.ok((third?.[1] ?? 0) - (first?.[1] ?? 0) >= 500, 'the effect was not started again');
});
