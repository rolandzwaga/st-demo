/**
 * Boots floppy images made by the build on the emulated STFM: the demo itself,
 * and images that make each failure path of the loader and the exception
 * handlers happen.
 *
 * Needs the installed toolchain: npm run toolchain:install
 */

import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { build, defaultLoadAddress, engineTestSource, repoRoot } from '../../tools/build/build.ts';
import { bootChecksum, bootOffsets, sectorBytes, wordSum } from '../../tools/disk/format.ts';
import { payloadOf } from '../../tools/disk/image.ts';
import { lightCycle, litPalette } from '../../tools/graphics/lights.ts';
import { allOpen, displayedLines } from '../../tools/graphics/overscan.ts';
import { testPalette } from '../../tools/graphics/test-pattern.ts';
import { debuggerValues } from '../../tools/hatari/log.ts';
import { runHatari } from '../../tools/hatari/run.ts';
import type { RunResult } from '../../tools/hatari/run.ts';
import { digestOf } from '../../tools/lib/digest.ts';
import { labelsOf, reaching, takeover } from './moments.ts';

/** What a payload written for a test shows when it gets past the point under test. */
const survived = 0x070;

/** src/include/atari.i */
const colours = {
  crashed: 0x700,
  noRoom: 0x077,
  noRead: 0x770,
  badData: 0x707,
} as const;

/** Long after the boot has finished, in one way or another. */
const settledFrame = 1250;

let dir = '';

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'st-demo-boot-'));
});

after(async () => {
  await rm(dir, { recursive: true, force: true });
});

const paletteCommands = Array.from(
  { length: 16 },
  (_, index) => `e ($${(0xff8240 + index * 2).toString(16)}).w`,
);

const boot = async (
  name: string,
  image: string,
  options: {
    readonly captures?: readonly number[];
    readonly commands?: readonly string[];
    readonly after?: string;
    /** The frame to look at the palette in. */
    readonly settled?: number;
  } = {},
): Promise<RunResult> => {
  const settled = options.settled ?? settledFrame;
  const result = await runHatari(
    {
      media: { kind: 'floppy', image },
      display: 'headless',
      frames: settled + 100,
      actions: [
        ...(options.captures ?? []).map((frame) => ({ frame, screenshot: `at-${frame}.png` })),
        {
          frame: settled,
          screenshot: 'settled.png',
          debuggerCommands: [...paletteCommands, ...(options.commands ?? [])],
        },
      ],
      ...(options.after === undefined ? {} : { after: options.after }),
    },
    { outDir: join(dir, name) },
  );
  assert.ok(result.ok, result.log);
  return result;
};

/** With all 16 entries the same, nothing but that colour can be on the screen. */
const assertScreenIs = (result: RunResult, colour: number): void =>
  assert.deepEqual(debuggerValues(result.log).slice(0, 16), Array(16).fill(colour), result.log);

/** The payload's own palette is set, which it does last of all. */
const assertRuns = (result: RunResult, palette: readonly number[]): void =>
  assert.deepEqual(debuggerValues(result.log).slice(0, palette.length), palette, result.log);

/** The title is there: the palette is that of its last line, in one of the frames until its lights repeat. */
const assertTitleRuns = (result: RunResult): void => {
  // The last colour is that of the eyes, which are not in that line.
  const inLine = (palette: readonly number[]): string => palette.slice(0, 15).join();
  const possible = Array.from({ length: lightCycle }, (_, frame) =>
    inLine(litPalette(displayedLines(allOpen).end - 1, frame)));
  assert.ok(possible.includes(inLine(debuggerValues(result.log))), result.log);
};

/** Checksums, not the pictures: Node runs out of memory when it describes how two of those differ. */
const captureSumsOf = (result: RunResult, count: number): Promise<readonly string[]> =>
  Promise.all(result.screenshots.slice(0, count).map(async (path) => digestOf(await readFile(path)).sha256));

/** The image with some of its boot sector replaced, and the checksum made right again. */
const withBootFields = (image: Buffer, offset: number, bytes: readonly number[]): Buffer => {
  const changed = Buffer.concat([
    image.subarray(0, offset),
    Buffer.from(bytes),
    image.subarray(offset + bytes.length, bootOffsets.checksum),
    Buffer.alloc(2),
  ]);
  const correction = (bootChecksum - wordSum(changed)) & 0xffff;
  return Buffer.concat([
    changed.subarray(0, bootOffsets.checksum),
    Buffer.from([correction >> 8, correction & 0xff]),
    image.subarray(sectorBytes),
  ]);
};

test('two builds from the same sources give the same image, and the manifest describes it', async () => {
  const [first, second] = await Promise.all([
    build({ outDir: join(dir, 'build1') }),
    build({ outDir: join(dir, 'build2') }),
  ]);
  const image = await readFile(first.image);
  assert.deepEqual(image, await readFile(second.image));

  const manifest = JSON.parse(await readFile(first.manifest, 'utf8')) as {
    readonly image: unknown;
    readonly payload: {
      readonly firstSector: number;
      readonly sectorCount: number;
      readonly sha256: string;
    };
  };
  const { firstSector, sectorCount, sha256 } = manifest.payload;
  assert.equal(firstSector, image.readUInt16BE(bootOffsets.firstSector));
  assert.equal(sectorCount, image.readUInt16BE(bootOffsets.sectorCount));
  assert.deepEqual(manifest.image, { file: 'demo.st', ...digestOf(image) });
  assert.equal(sha256, digestOf(payloadOf(image)).sha256);
});

test('a cold boot reaches the demo without any input, the same way every time', async () => {
  const outDir = join(dir, 'demo');
  const { image } = await build({ outDir });
  const bootsAlike = async (
    name: string,
    captures: readonly number[],
    from: { readonly after?: string; readonly settled?: number } = {},
  ): Promise<void> => {
    const options = { captures, commands: ['e ($10004).w'], ...from };
    const runs = await Promise.all([1, 2, 3].map((run) => boot(`${name}${run}`, image, options)));
    runs.forEach((run) => {
      assertTitleRuns(run);
      assert.equal(debuggerValues(run.log)[16], 0, 'no crash is recorded');
    });
    const [first, ...others] = await Promise.all(runs.map((run) => captureSumsOf(run, captures.length)));
    others.forEach((other) => assert.deepEqual(other, first));
  };
  // The ROM's own screen, and the black one while the loading screen is unpacked. That takes 9
  // frames. When it begins depends on the ROM, and boots differ by up to 8 frames.
  await Promise.all([
    bootsAlike('cold', [100, 200]),
    // The title is there from 400 to 650 frames after that, for 900.
    bootsAlike('black', [1, 5], { after: reaching(await labelsOf(outDir, 'packed.lst'), 'show'), settled: 900 }),
  ]);
});

test('each side of the disk is read in one turn', async () => {
  // It takes the ROM two for a side if it misses the first sector the payload has there. EmuTOS never
  // does. An original TOS did when that was sector 1, so this is of use with ST_TOS_ROM above all.
  const outDir = join(dir, 'turns');
  const { image } = await build({ outDir });
  const labels = await labelsOf(outDir);
  const valueOf = (label: string): string => `e ($${(labels.get(label) ?? 0).toString(16)}).l`;
  // 47 sides after the first part, of the last one only some sectors. The disk is done in frame 478, or one later.
  // A turn is 10 frames, so one more for any of them would be seen.
  const frame = 480;
  const result = await runHatari(
    {
      media: { kind: 'floppy', image },
      display: 'headless',
      frames: frame + 5,
      after: reaching(await labelsOf(outDir, 'packed.lst'), 'show'),
      actions: [{ frame, debuggerCommands: [valueOf('loading_there'), valueOf('loading_bytes')] }],
    },
    { outDir: join(dir, 'turns-run') },
  );
  assert.ok(result.ok, result.log);
  const [there, all = 0] = debuggerValues(result.log);
  assert.ok(all > 100_000);
  assert.equal(there, all, 'the disk is still being read');
});

test('a payload that spans both sides of several tracks is loaded completely', async () => {
  const filler = join(dir, 'filler.bin');
  const source = join(dir, 'large.s');
  await writeFile(
    filler,
    Buffer.from(Array.from({ length: 100_000 }, (_, index) => (index * index + (index >> 8)) & 0xff)),
  );
  await writeFile(
    source,
    `        include "${engineTestSource}"\n        incbin  "${filler}"\n`,
  );
  const outDir = join(dir, 'large');
  const { image, report } = await build({ outDir, payload: source });
  assert.match(report.join('\n'), / in [3-9]\d\d sectors /);
  // While the first effect, the picture, is there.
  assertRuns(await boot('large-run', image, { after: await takeover(outDir), settled: 80 }), testPalette);
});

test('the loader stops with a colour of its own for each thing that can go wrong', async () => {
  const good = await readFile((await build({ outDir: join(dir, 'good') })).image);
  const variant = async (name: string, content: Buffer): Promise<RunResult> => {
    const path = join(dir, `${name}.st`);
    await writeFile(path, content);
    return boot(name, path);
  };
  // A small payload: the build refuses the demo where its effects would not fit.
  const payload = join(repoRoot, 'src', 'experiments', 'raster_budget.s');
  const loadingAt = async (name: string, loadAddress: number): Promise<RunResult> =>
    boot(`${name}-run`, (await build({ outDir: join(dir, name), payload, loadAddress })).image);

  const damaged = (sector: number): Buffer => {
    const at = sector * sectorBytes + 188;
    return Buffer.concat([
      good.subarray(0, at),
      Buffer.from([(good[at] ?? 0) ^ 1]),
      good.subarray(at + 1),
    ]);
  };
  const [badStart, badEnd, noRead, tooLow, tooHigh] = await Promise.all([
    // In the loading screen, which is unpacked before the rest is there, and behind it.
    variant('damaged-start', damaged(19)),
    variant('damaged-end', damaged(200)),
    // Sector 1440 would be on track 80, which the disk does not have.
    variant('unreadable', withBootFields(good, bootOffsets.firstSector, [1440 >> 8, 1440 & 0xff])),
    loadingAt('low', 0x8000),
    // Ends below 1 MiB, but on top of the ROM's screen.
    loadingAt('high', 0xf7e00),
  ]);
  assertScreenIs(badStart, colours.badData);
  assertScreenIs(badEnd, colours.badData);
  assertScreenIs(noRead, colours.noRead);
  assertScreenIs(tooLow, colours.noRoom);
  assertScreenIs(tooHigh, colours.noRoom);
});

test('a CPU exception ends in a red screen and a record of what happened', async () => {
  const crash = async (name: string, instructions: readonly string[]) => {
    const source = join(dir, `${name}.s`);
    await writeFile(
      source,
      [
        '        include "atari.i"',
        '        org     LOAD_ADDRESS',
        '        bra.w   main',
        '        include "crash_record.s"',
        'main:   bsr.w   exceptions_install',
        '        move.l  #$12345678,d7',
        ...instructions.map((instruction) => `        ${instruction}`),
        `        move.w  #${survived},d0`,
        '        bsr.w   palette_fill',
        'stay:   bra.s   stay',
        '        include "exceptions.s"',
        '        include "palette.s"',
        '',
      ].join('\n'),
    );
    const { image } = await build({ outDir: join(dir, name), payload: source });
    const at = (offset: number): string => `$${(defaultLoadAddress + offset).toString(16)}`;
    const result = await boot(`${name}-run`, image, {
      commands: [
        `e (${at(4)}).w`,
        `e (${at(6)}).w`,
        `e (${at(8)}).l`,
        `e (${at(12)}).l`,
        `e (${at(16 + 7 * 4)}).l`,
      ],
    });
    assertScreenIs(result, colours.crashed);
    const [vector, sr, pc, access, d7] = debuggerValues(result.log).slice(16);
    assert.equal(d7, 0x12345678, 'the registers are those of the crash');
    assert.equal((sr ?? 0) & 0x2000, 0x2000, 'it happened in supervisor mode');
    const opcodes = await readFile(join(dir, name, 'payload.bin'));
    return { vector, access, opcode: opcodes.readUInt16BE((pc ?? 0) - defaultLoadAddress) };
  };

  const [illegal, hidden, odd, zero] = await Promise.all([
    crash('illegal', ['illegal']),
    // The ROM would have emulated this 68010 instruction without a word.
    crash('from-ccr', ['move.w  ccr,d0']),
    crash('odd-address', ['move.w  $20001,d0']),
    crash('zero-divide', ['moveq   #0,d1', 'divu.w  d1,d0']),
  ]);
  assert.deepEqual([illegal.vector, illegal.opcode], [4, 0x4afc]);
  assert.deepEqual([hidden.vector, hidden.opcode], [4, 0x42c0]);
  assert.deepEqual([odd.vector, odd.access], [3, 0x20001]);
  assert.equal(zero.vector, 5);
});
