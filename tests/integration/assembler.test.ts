/**
 * Acceptance tests for the pinned assembler, run through the project's own
 * `assemble` so that the fixed options are part of what is tested. They cover
 * the checklist of section 7.1 of atari_stfm_technical_research.md.
 *
 * Needs the installed toolchain: npm run toolchain:install
 */

import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { assemble } from '../../tools/asm/assemble.ts';
import type { AssemblySpec } from '../../tools/asm/plan.ts';
import { notYetRejected } from './later-cpu.ts';

let dir = '';

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'st-demo-asm-'));
});

after(async () => {
  await rm(dir, { recursive: true, force: true });
});

const line = (text: string): string => `        ${text}\n`;

const source = async (name: string, text: string): Promise<string> => {
  const path = join(dir, name);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text);
  return path;
};

type Options = Omit<AssemblySpec, 'source' | 'output' | 'kind'>;

/** Assembles `text` to a raw binary and returns its bytes as hex, or the diagnostics if it failed. */
const raw = async (
  name: string,
  text: string,
  options: Options = {},
): Promise<{ readonly hex?: string; readonly messages: string }> => {
  const output = join(dir, `${name}.bin`);
  const result = await assemble({
    source: await source(`${name}.s`, text),
    output,
    kind: 'raw',
    ...options,
  });
  return result.ok
    ? { hex: (await readFile(output)).toString('hex'), messages: result.messages }
    : { messages: result.messages };
};

const program = async (name: string, text: string, options: Options = {}): Promise<Buffer> => {
  const output = join(dir, `${name}.prg`);
  const result = await assemble({
    source: await source(`${name}.s`, text),
    output,
    kind: 'program',
    ...options,
  });
  assert.ok(result.ok, result.messages);
  return readFile(output);
};

const setBorder =
  line('text') +
  'start:\n' +
  line('clr.l   -(sp)') +
  line('move.w  #$20,-(sp)') +
  line('trap    #1') +
  line('addq.l  #6,sp') +
  line('move.w  #$0707,$ffff8240.w') +
  'forever:\n' +
  line('bra.s   forever');

const setBorderBytes = '42a73f3c00204e415c8f31fc0707824060fe';

test('raw output is the instruction bytes and nothing else', async () => {
  assert.equal((await raw('raw', setBorder)).hex, setBorderBytes);
});

test('program output is a GEMDOS executable around the same bytes', async () => {
  const prg = await program('prg', setBorder);
  assert.equal(prg.readUInt16BE(0), 0x601a);
  assert.equal(prg.readUInt32BE(2), setBorderBytes.length / 2);
  assert.equal(prg.readUInt32BE(6), 0);
  assert.equal(prg.readUInt32BE(10), 0);
  assert.equal(prg.subarray(28, 28 + setBorderBytes.length / 2).toString('hex'), setBorderBytes);
});

test('assembling the same source twice gives the same bytes', async () => {
  const first = await program('same1', setBorder);
  const second = await program('same2', setBorder);
  assert.deepEqual(first, second);
});

test('absolute references get GEMDOS relocation entries', async () => {
  const prg = await program(
    'reloc',
    line('text') +
      'start:\n' +
      line('move.l  #msg,a0') +
      line('lea     msg,a1') +
      line('jmp     start') +
      line('data') +
      'msg:\n' +
      line('dc.l    start,msg') +
      line('dc.b    "hi",0') +
      line('even') +
      line('bss') +
      'buf:\n' +
      line('ds.b    64'),
  );
  const [text = 0, data = 0, bss = 0, symbols = 0] = [2, 6, 10, 14].map((offset) =>
    prg.readUInt32BE(offset),
  );
  assert.deepEqual([text, bss], [18, 64]);
  // msg is at 18, the end of the text section; start is at 0.
  const sections = prg.subarray(28, 28 + text + data).toString('hex');
  assert.ok(
    sections.startsWith(
      '207c00000012' + '43f900000012' + '4ef900000000' + '00000000' + '00000012' + '68690000',
    ),
    sections,
  );
  // First fixup at offset 2, then 6, 6, 4 and 4 bytes further on, then the terminator.
  const fixups = prg.subarray(28 + text + data + symbols).toString('hex');
  assert.equal(fixups, '00000002' + '06060404' + '00');
});

test('position-independent mode refuses absolute references', async () => {
  const absolute = line('text') + 'start:\n' + line('lea     start,a0') + line('rts');
  const relative = line('text') + 'start:\n' + line('lea     start(pc),a0') + line('rts');
  const refused = await raw('pic1', absolute, { positionIndependent: true });
  assert.equal(refused.hex, undefined);
  assert.match(refused.messages, /not allowed in PIC mode/);
  assert.equal((await raw('pic2', relative, { positionIndependent: true })).hex, '41fafffe4e75');
});

test('include, incbin, macros, conditionals and repeats', async () => {
  await source(
    'inc/defs.i',
    'COLOUR  equ     $0707\n' + 'setcol  macro\n' + line('move.w  #\\1,\\2') + line('endm'),
  );
  await writeFile(join(dir, 'inc', 'blob.bin'), Buffer.from([1, 2, 3, 4]));
  const text =
    line('include "defs.i"') +
    line('text') +
    line('setcol  COLOUR,$ffff8240.w') +
    line('ifd     DEBUG') +
    line('nop') +
    line('endc') +
    line('rept    COUNT') +
    line('addq.w  #1,d0') +
    line('endr') +
    line('lea     blob(pc),a0') +
    line('rts') +
    'blob:\n' +
    line('incbin  "blob.bin"') +
    'blobend:\n' +
    line('dc.w    blobend-blob');
  const includeDirs = [join(dir, 'inc')];
  const plain = await raw('mac1', text, { includeDirs, defines: ['COUNT=2'] });
  assert.equal(plain.hex, '31fc07078240' + '5240' + '5240' + '41fa0004' + '4e75' + '01020304' + '0004');
  const debug = await raw('mac2', text, { includeDirs, defines: ['COUNT=3', 'DEBUG'] });
  assert.equal(
    debug.hex,
    '31fc07078240' + '4e71' + '5240' + '5240' + '5240' + '41fa0004' + '4e75' + '01020304' + '0004',
  );
});

test('the instruction that was written is the one emitted', async () => {
  // rg-asm would by default turn these into nop, bsr.s, the short absolute form and moveq.
  const { hex } = await raw(
    'asis',
    line('text') +
      line('bra     next') +
      'next:\n' +
      line('jsr     sub') +
      line('move.w  $ffff8240,d0') +
      line('move.l  #0,d1') +
      'sub:\n' +
      line('rts'),
  );
  assert.equal(hex, '60000002' + '4eb900000016' + '3039ffff8240' + '223c00000000' + '4e75');
});

test('a short branch that cannot reach is an error, not quietly widened', async () => {
  const result = await raw(
    'short',
    line('text') + line('bra.s   far') + line('ds.b    200') + 'far:\n' + line('rts'),
  );
  assert.equal(result.hex, undefined);
  assert.match(result.messages, /out of range/);
});

test('a word branch that cannot reach is an error', async () => {
  const result = await raw(
    'word',
    line('text') + line('bsr.w   far') + line('ds.b    40000') + 'far:\n' + line('rts'),
  );
  assert.equal(result.hex, undefined);
});

test('an undeclared symbol is an error', async () => {
  const result = await raw('undef', line('text') + line('move.w  nosuch,d0') + line('rts'));
  assert.equal(result.hex, undefined);
  assert.match(result.messages, /nosuch/);
});

test('a failed build leaves no output behind, not even an older one', async () => {
  const good = await raw('stale', line('text') + line('rts'));
  assert.equal(good.hex, '4e75');
  const bad = await raw('stale', line('text') + line('bogus'));
  assert.equal(bad.hex, undefined);
  await assert.rejects(readFile(join(dir, 'stale.bin')));
});

const laterCpuOnly = [
  'bfextu  d0{0:8},d1',
  'rtd     #4',
  'movec   d0,vbr',
  'trapcc',
  'pack    d0,d1,#0',
  'cas     d0,d1,(a0)',
  'chk2.w  (a0),d0',
  'cmp2.w  (a0),d0',
  'divs.l  d0,d1',
  'muls.l  d0,d1',
  'mulu.l  d0,d1:d2',
  'bkpt    #0',
  'moves.b d0,(a0)',
  'move16  (a0)+,(a1)+',
  'move.l  (4,a0,d0.w*2),d1',
  'move.l  ([4,a0],d0.w),d1',
  'move.l  (1000,a0,d0.w),d1',
  'tst.w   a0',
  'tst.w   (2,pc)',
  'fnop',
];

/** The instructions of a list that the assembler accepts for the 68000. */
const acceptedOf = async (
  prefix: string,
  instructions: readonly string[],
): Promise<readonly string[]> => {
  const results = await Promise.all(
    instructions.map((instruction, index) =>
      raw(`${prefix}${index}`, line('text') + line(instruction) + line('rts')),
    ),
  );
  return instructions.filter((_, index) => results[index]?.hex !== undefined);
};

test('instructions and addressing modes of later CPUs are rejected', async () => {
  assert.deepEqual(await acceptedOf('later', laterCpuOnly), []);
});

// This test states what the assembler should do; it is expected to fail until
// rg-asm does it. The emulator tests show what the CPU makes of these forms.
test(
  'the remaining 68010/68020 forms are rejected too',
  { todo: 'the pinned rg-asm assembles these four without a diagnostic' },
  async () => {
    assert.deepEqual(await acceptedOf('gap', notYetRejected), []);
  },
);

test('debug symbols put the labels into the program', async () => {
  const withSymbols = await program('sym1', setBorder, { debugSymbols: true });
  const without = await program('sym2', setBorder);
  assert.ok(withSymbols.includes('forever'));
  assert.ok(!without.includes('forever'));
});

test('the listing gives the nominal 68000 cycle count of each instruction', async () => {
  const listing = join(dir, 'out', 'cycles.lst');
  const result = await assemble({
    source: await source(
      'cycles.s',
      line('text') +
        line('nop') +
        line('move.w  d0,d1') +
        line('move.l  #$12345678,d0') +
        line('lea     table(pc),a0') +
        line('move.w  #$0707,$ffff8240.w') +
        line('movem.l d0-d7/a0-a6,-(sp)') +
        line('rts') +
        'table:\n' +
        line('dc.w    0'),
    ),
    output: join(dir, 'out', 'cycles.bin'),
    kind: 'raw',
    listing,
  });
  assert.ok(result.ok, result.messages);
  const cycles = (await readFile(listing, 'utf8'))
    .split('\n')
    .flatMap((row) => /^ {2}[0-9A-F]{8} +(\d+) +(?:—|-\d+) /.exec(row)?.[1] ?? []);
  assert.deepEqual(cycles, ['4', '4', '12', '8', '16', '128', '16']);
});
