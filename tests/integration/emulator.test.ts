/**
 * Proves the emulated machine end to end: the pinned Hatari with the pinned
 * ROM under the checked-in profile is a PAL STFM, its captures are repeatable,
 * and code from the pinned assembler runs on it.
 *
 * Needs the installed toolchain: npm run toolchain:install
 */

import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { assemble } from '../../tools/asm/assemble.ts';
import { machineProfile, romStartsPrograms, runHatari } from '../../tools/hatari/run.ts';
import type { RunResult } from '../../tools/hatari/run.ts';
import { digestOf } from '../../tools/lib/digest.ts';
import { toolchainPaths, toolchainRoot } from '../../tools/toolchain/paths.ts';
import { pins } from '../../tools/toolchain/pins.ts';
import { notYetRejected } from './later-cpu.ts';

/**
 * By this frame the ROM has reached its desktop, or started the program it was given. Without a
 * disk EmuTOS is there before 1500, but TOS 1.04 only at about 3000.
 */
const settledFrame = 3200;
const frames = 3300;

/** Why a test is left out that has the ROM start a program, or false. */
const noPrograms = (await romStartsPrograms())
  ? false
  : 'Hatari can have a TOS start a program from version 1.04 on only';

let dir = '';

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'st-demo-emu-'));
});

after(async () => {
  await rm(dir, { recursive: true, force: true });
});

const bootRom = (name: string): Promise<RunResult> =>
  runHatari(
    {
      media: { kind: 'none' },
      display: 'headless',
      frames,
      actions: [
        {
          frame: settledFrame,
          screenshot: 'desktop.png',
          debuggerCommands: ['info video', 'e ($ff820a).b', 'e ($ff8260).b & 3'],
        },
      ],
    },
    { outDir: join(dir, name) },
  );

const onlyScreenshot = async (result: RunResult): Promise<Buffer> => {
  const [path] = result.screenshots;
  assert.ok(path !== undefined, result.log);
  return readFile(path);
};

test('the machine is a PAL ST in low resolution', async () => {
  const result = await bootRom('pal');
  assert.ok(result.ok, result.log);
  assert.ok(result.log.startsWith(`INFO : Hatari v${pins.hatari.version},`), result.log);
  assert.match(result.log, /^Refresh rate : 50 Hz$/m);
  // Sync mode register: bit 1 set is 50 Hz. Shifter resolution 0 is 320x200.
  assert.match(result.log, /^ {2}value at \(\$ff820a\)\.b = \$2$/m);
  assert.match(result.log, /^= %0 \(bin\), #0 \(dec\), \$0 \(hex\)$/m);
});

test('ST_TOS_ROM names the TOS image to run with', async () => {
  // EmuTOS for a country with 60 Hz: bit 0 of os_conf, at $1C in the ROM's header, is PAL.
  const { tosRom } = toolchainPaths(toolchainRoot(process.env, homedir()), pins);
  const ntsc = Buffer.from(await readFile(tosRom));
  ntsc.writeUInt16BE(ntsc.readUInt16BE(0x1c) & ~1, 0x1c);
  const own = join(dir, 'own.img');
  await writeFile(own, ntsc);

  const before = process.env['ST_TOS_ROM'];
  const restore = (): void => {
    if (before === undefined) delete process.env['ST_TOS_ROM'];
    else process.env['ST_TOS_ROM'] = before;
  };
  try {
    process.env['ST_TOS_ROM'] = own;
    const result = await bootRom('own');
    assert.match(result.log, /^Refresh rate : 60 Hz$/m);
    const record = JSON.parse(await readFile(join(dir, 'own', 'run.json'), 'utf8'));
    assert.deepEqual(record.tosRomDigest, digestOf(ntsc));

    process.env['ST_TOS_ROM'] = join(dir, 'missing.img');
    await assert.rejects(bootRom('missing'), /No such TOS image/);
  } finally {
    restore();
  }
});

test('a capture is the whole PAL overscan area at one pixel per ST pixel', async () => {
  const png = await onlyScreenshot(await bootRom('size'));
  assert.equal(png.subarray(1, 4).toString('latin1'), 'PNG');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [416, 276]);
});

test('two runs produce the same capture, byte for byte', async () => {
  const [first, second] = await Promise.all([bootRom('same1'), bootRom('same2')]);
  assert.deepEqual(await onlyScreenshot(first), await onlyScreenshot(second));
});

test('a floppy image is inserted into drive A', async () => {
  const image = join(dir, 'blank.st');
  await writeFile(image, Buffer.alloc(80 * 2 * 9 * 512));
  const result = await runHatari(
    { media: { kind: 'floppy', image }, display: 'headless', frames: 200 },
    { outDir: join(dir, 'floppy') },
  );
  assert.ok(result.ok, result.log);
  assert.ok(result.log.includes(`Inserted disk '${image}' to drive A:`), result.log);
});

test('a run records the machine, the invocation, the pins and the checksum of its media', async () => {
  const image = join(dir, 'recorded.st');
  const content = Buffer.alloc(80 * 2 * 9 * 512, 0xe5);
  await writeFile(image, content);
  const outDir = join(dir, 'record');
  const result = await runHatari(
    { media: { kind: 'floppy', image }, display: 'headless', frames: 50 },
    { outDir },
  );
  assert.ok(result.ok, result.log);

  assert.deepEqual(await readFile(join(outDir, 'hatari.cfg')), await readFile(machineProfile));
  assert.equal(await readFile(join(outDir, 'hatari.log'), 'utf8'), result.log);
  const record = JSON.parse(await readFile(join(outDir, 'run.json'), 'utf8')) as {
    readonly spec: unknown;
    readonly mediaDigest: unknown;
    readonly args: readonly string[];
    readonly toolchain: unknown;
    readonly result: { readonly ok: boolean };
  };
  assert.deepEqual(record.spec, {
    media: { kind: 'floppy', image },
    display: 'headless',
    frames: 50,
  });
  assert.deepEqual(record.mediaDigest, digestOf(content));
  assert.deepEqual(record.toolchain, pins);
  assert.ok(record.args.includes(join(outDir, 'hatari.cfg')), record.args.join(' '));
  assert.equal(record.result.ok, true);
});

test('an assembled program runs on the emulated 68000', { skip: noPrograms }, async () => {
  const source = join(dir, 'border.s');
  const program = join(dir, 'prg', 'BORDER.PRG');
  await writeFile(
    source,
    [
      '        text',
      'start:',
      '        clr.l   -(sp)',
      '        move.w  #$20,-(sp)              ; Super()',
      '        trap    #1',
      '        addq.l  #6,sp',
      '        move.w  #$0707,$ffff8240.w      ; colour 0, which is also the border',
      'forever:',
      '        bra.s   forever',
      '',
    ].join('\n'),
  );
  const assembly = await assemble({ source, output: program, kind: 'program', debugSymbols: true });
  assert.ok(assembly.ok, assembly.messages);

  const run = (name: string): Promise<RunResult> =>
    runHatari(
      {
        media: { kind: 'program', path: program },
        display: 'headless',
        frames,
        actions: [
          {
            frame: settledFrame,
            screenshot: 'border.png',
            debuggerCommands: ['e ($ff8240).w', 'symbols prg', 'symbols code'],
          },
        ],
      },
      { outDir: join(dir, name) },
    );
  const [result, desktop] = await Promise.all([run('program'), bootRom('desktop')]);

  assert.ok(result.ok, result.log);
  // The program's write to the palette register is what the Shifter now holds.
  assert.match(result.log, /^ {2}value at \(\$ff8240\)\.w = \$707$/m);
  // Hatari reads the labels the assembler put into the program.
  assert.match(result.log, /^0x[0-9a-f]{8} T start$/m);
  assert.match(result.log, /^0x[0-9a-f]{8} T forever$/m);
  assert.notDeepEqual(await onlyScreenshot(result), await onlyScreenshot(desktop));
});

test('the ROM relocates an assembled program: absolute references reach its data and BSS', { skip: noPrograms }, async () => {
  const source = join(dir, 'reloc.s');
  const program = join(dir, 'reloc', 'RELOC.PRG');
  await writeFile(
    source,
    [
      '        text',
      'start:',
      '        clr.l   -(sp)',
      '        move.w  #$20,-(sp)              ; Super()',
      '        trap    #1',
      '        addq.l  #6,sp',
      '        move.w  colour,$ffff8240.w      ; absolute long into the data section',
      '        lea     marker,a0',
      '        move.l  a0,pointer              ; absolute long into the BSS',
      'forever:',
      '        bra.s   forever',
      '',
      '        data',
      'colour: dc.w    $0353',
      'marker: dc.w    $1234',
      '',
      '        bss',
      // Hatari keeps one name per address, and a section's first label shares
      // its address with the linker's own symbol for the section.
      'first:  ds.l    1',
      'pointer: ds.l   1',
      '',
    ].join('\n'),
  );
  const assembly = await assemble({ source, output: program, kind: 'program', debugSymbols: true });
  assert.ok(assembly.ok, assembly.messages);

  const result = await runHatari(
    {
      media: { kind: 'program', path: program },
      display: 'headless',
      frames,
      actions: [
        {
          frame: settledFrame,
          debuggerCommands: [
            'symbols prg',
            'e ($ff8240).w',
            'e (pointer).l - marker',
            'e (marker).w',
          ],
        },
      ],
    },
    { outDir: join(dir, 'reloc-run') },
  );

  assert.ok(result.ok, result.log);
  // The palette holds the word that was read through a relocated address.
  assert.match(result.log, /^ {2}value at \(\$ff8240\)\.w = \$353$/m);
  // The pointer the program stored is the address the debugger has for the label.
  assert.match(
    result.log,
    /^ {2}value at \(\$[0-9a-f]+\)\.l = \$[0-9a-f]+\n= %0 \(bin\), #0 \(dec\), \$0 \(hex\)$/m,
  );
  assert.match(result.log, /^ {2}value at \(\$[0-9a-f]+\)\.w = \$1234$/m);
});

type Outcome = 'rejected by the assembler' | 'trapped by the CPU' | 'executed' | 'unclear';

/**
 * What becomes of one instruction in a program that owns the illegal-instruction
 * vector: the screen turns blue if the CPU raises the exception, red if the
 * instruction is executed and the program gets past it.
 */
const outcomeOf = async (name: string, instruction: string): Promise<Outcome> => {
  const source = join(dir, `${name}.s`);
  const program = join(dir, name, 'PROBE.PRG');
  await writeFile(
    source,
    [
      '        text',
      'start:',
      '        clr.l   -(sp)',
      '        move.w  #$20,-(sp)              ; Super()',
      '        trap    #1',
      '        addq.l  #6,sp',
      '        lea     trapped(pc),a0',
      '        move.l  a0,$10.w                ; vector 4: illegal instruction',
      '        move.w  #$0070,$ffff8240.w      ; green: about to execute it',
      `        ${instruction}`,
      '        move.w  #$0700,$ffff8240.w      ; red: it was executed',
      'forever:',
      '        bra.s   forever',
      'trapped:',
      '        move.w  #$0007,$ffff8240.w      ; blue: the CPU refused it',
      '        bra.s   forever',
      '',
    ].join('\n'),
  );
  const assembly = await assemble({ source, output: program, kind: 'program' });
  if (!assembly.ok) return 'rejected by the assembler';

  const result = await runHatari(
    {
      media: { kind: 'program', path: program },
      display: 'headless',
      frames,
      actions: [{ frame: settledFrame, debuggerCommands: ['e ($ff8240).w'] }],
    },
    { outDir: join(dir, `${name}-run`) },
  );
  const colour = /^ {2}value at \(\$ff8240\)\.w = \$([0-9a-f]+)$/m.exec(result.log)?.[1];
  return colour === '7' ? 'trapped by the CPU' : colour === '700' ? 'executed' : 'unclear';
};

test('the emulated 68000 traps the later-CPU instructions the assembler lets through', { skip: noPrograms }, async () => {
  const [ordinary, illegal, ...outcomes] = await Promise.all(
    ['nop', 'illegal', ...notYetRejected].map((instruction, index) =>
      outcomeOf(`trap${index}`, instruction),
    ),
  );
  // The probe itself works: an ordinary instruction runs, the ILLEGAL opcode traps.
  assert.deepEqual([ordinary, illegal], ['executed', 'trapped by the CPU']);
  // None of these forms may run as if the 68000 had it.
  assert.deepEqual(
    notYetRejected
      .map((instruction, index) => `${instruction}: ${outcomes[index]}`)
      .filter((line) => line.endsWith('executed') || line.endsWith('unclear')),
    [],
  );
});

test('a missing screenshot fails the run', async () => {
  // The machine is switched off before the frame of the action, so nothing is captured.
  const result = await runHatari(
    {
      media: { kind: 'none' },
      display: 'headless',
      frames: 50,
      actions: [{ frame: 40, debuggerCommands: ['quit'] }, { frame: 45, screenshot: 'late.png' }],
    },
    { outDir: join(dir, 'missing') },
  );
  assert.equal(result.ok, false);
  assert.equal(result.missingScreenshots.length, 1);
});

test('a run that waits for a moment that never comes has failed', async () => {
  // Nothing executes an odd address.
  const result = await runHatari(
    { media: { kind: 'none' }, display: 'headless', frames: 1, after: 'pc = $1' },
    { outDir: join(dir, 'never') },
  );
  assert.equal(result.exitCode, 0);
  assert.equal(result.ok, false);
});
