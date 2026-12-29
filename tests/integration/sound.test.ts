/**
 * What comes out of the sound chip, recorded by Hatari: the register test on its
 * own, and the tune under the demo.
 *
 * Needs the installed toolchain: npm run toolchain:install
 */

import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { build, engineTestSource, repoRoot } from '../../tools/build/build.ts';
import { debuggerValues } from '../../tools/hatari/log.ts';
import { runHatari } from '../../tools/hatari/run.ts';
import { dubstep } from '../../tools/sound/dubstep.ts';
import {
  between,
  crossingsPerSecond,
  loudness,
  soundOfAvi,
} from '../../tools/sound/recording.ts';
import { registerTest, stepFrames, testTones } from '../../tools/sound/register-test.ts';
import { framesPerSecond } from '../../tools/sound/tune.ts';
import { labelsOf, reaching } from './moments.ts';

let dir = '';

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'st-demo-sound-'));
});

after(async () => {
  await rm(dir, { recursive: true, force: true });
});

const near = (value: number, expected: number, tolerance: number, what: string): void =>
  assert.ok(Math.abs(value - expected) <= tolerance, `${what}: ${value}, not ${expected}`);

test('every voice, the noise and the envelope sound as they should', async () => {
  const outDir = join(dir, 'registers');
  const { image } = await build({
    outDir,
    payload: join(repoRoot, 'src', 'experiments', 'sound_test.s'),
  });
  const started = (await labelsOf(outDir)).get('started') ?? 0;
  const { ok, log, movie = '' } = await runHatari(
    {
      media: { kind: 'floppy', image },
      display: 'headless',
      frames: 1000,
      movie: 'sound.avi',
      actions: [{ frame: 995, debuggerCommands: [`e ($${started.toString(16)}).l`, 'e ($466).l'] }],
    },
    { outDir: join(dir, 'registers-run') },
  );
  assert.ok(ok, log);
  const recording = soundOfAvi(await readFile(movie));

  // The first whole pass of the test, in frames since power-on.
  const [startedAt = NaN, clock = NaN] = debuggerValues(log);
  const begin = 995 - (clock - startedAt);
  const step = (index: number, from: number, to: number) =>
    between(
      recording,
      (begin + index * stepFrames + from) / framesPerSecond,
      (begin + index * stepFrames + to) / framesPerSecond,
    );
  const heard = (index: number) => step(index, 5, 45);

  testTones.forEach((tone, index) => {
    near(crossingsPerSecond(heard(index)), tone, tone * 0.01, `voice ${index}`);
  });
  const full = loudness(heard(0));
  assert.ok(full > 5000, `a voice at full volume: ${full}`);
  assert.ok(crossingsPerSecond(heard(3)) > 3000, 'noise');
  assert.ok(loudness(heard(3)) > full / 2, 'noise');

  const falling = [0, 1, 2, 3, 4].map((part) => loudness(step(4, part * 8 + 2, part * 8 + 8)));
  falling.slice(1).forEach((level, index) => {
    assert.ok(level < (falling[index] ?? 0) / 1.5, `the envelope falls: ${falling.join(' ')}`);
  });
  assert.ok(loudness(heard(5)) < 1, 'silence');
  assert.equal(registerTest.frames.length, 6 * stepFrames);
});

test('the chip holds what the tune says for the frame, under both effects', async () => {
  const outDir = join(dir, 'demo');
  const { image } = await build({ outDir, payload: engineTestSource });
  const labels = await labelsOf(outDir);
  const long = (label: string): string => `e ($${(labels.get(label) ?? 0).toString(16)}).l`;
  const frames = [80, 81, 130, 180, 580, 780, 1057, 1280, 1450, 1880];
  const { ok, log } = await runHatari(
    {
      media: { kind: 'floppy', image },
      display: 'headless',
      frames: 1900,
      after: reaching(labels, 'interrupts_take'),
      actions: frames.map((frame) => ({
        frame,
        debuggerCommands: ['info ym', long('music_next'), long('music_start')],
      })),
    },
    { outDir: join(dir, 'demo-run') },
  );
  assert.ok(ok, log);

  const values = debuggerValues(log);
  const chip = [...log.matchAll(/^Reg \$([0-9A-F]{2}) : \$([0-9A-F]{2})$/gm)];
  assert.equal(chip.length, 16 * frames.length);
  const length = dubstep.frames.length;
  frames.forEach((frame, index) => {
    // The highest byte of the address is the beat.
    const position = (((values[index * 2] ?? NaN) & 0xffffff) - (values[index * 2 + 1] ?? NaN)) / 32;
    const { registers = [], samples } = dubstep.frames[(position - 1 + length) % length] ?? {};
    const held = chip
      .slice(index * 16, index * 16 + 13)
      .map((match) => Number.parseInt(match[2] ?? '', 16));
    // With samples, these registers of voices A and B say which, or are left alone.
    const isOwn = (_: number, register: number): boolean =>
      samples === undefined || ![0, 1, 3, 8, 9].includes(register);
    // The two highest bits of the mixer are the directions of the ports.
    assert.deepEqual(
      held.map((value, register) => (register === 7 ? value & 0x3f : value)).filter(isOwn),
      registers.filter(isOwn),
      `frame ${frame}`,
    );
    assert.equal((held[7] ?? 0) & 0xc0, 0xc0, 'both ports are still outputs');
  });
});
