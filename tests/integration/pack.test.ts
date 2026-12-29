/**
 * The unpacker on the emulated ST: what tools/pack/pack.ts packs, src/engine/unpack.s
 * unpacks to the same, and the demo is in memory as it was assembled.
 *
 * Needs the installed toolchain: npm run toolchain:install
 */

import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { build, defaultLoadAddress } from '../../tools/build/build.ts';
import { labelAddresses } from '../../tools/build/memory.ts';
import { sectorBytes } from '../../tools/disk/format.ts';
import { sealPayload } from '../../tools/disk/payload.ts';
import { debuggerValues } from '../../tools/hatari/log.ts';
import { runHatari } from '../../tools/hatari/run.ts';
import { parseListing } from '../../tools/measure/listing.ts';
import { pack, toDifferences } from '../../tools/pack/pack.ts';

let dir = '';

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'st-demo-pack-'));
});

after(async () => {
  await rm(dir, { recursive: true, force: true });
});

const hex = (value: number): string => `$${value.toString(16)}`;

/** Boots an image and returns a part of the memory as it is at a frame, and some values. */
const memoryAt = async (
  name: string,
  image: string,
  frame: number,
  area: { readonly from: number; readonly bytes: number },
  commands: readonly string[] = [],
) => {
  const outDir = join(dir, name);
  const result = await runHatari(
    {
      media: { kind: 'floppy', image },
      display: 'headless',
      frames: frame + 5,
      actions: [{ frame, debuggerCommands: [`savebin memory.bin ${hex(area.from)} ${hex(area.bytes)}`, ...commands] }],
    },
    { outDir },
  );
  assert.ok(result.ok, result.log);
  return { memory: await readFile(join(outDir, 'memory.bin')), values: debuggerValues(result.log) };
};

const fromWords = (words: readonly number[]): Buffer => {
  const buffer = Buffer.alloc(words.length * 2);
  words.forEach((word, index) => buffer.writeUInt16BE(word, index * 2));
  return buffer;
};

/** Words without a pattern, always the same ones. */
const noise = (length: number, seed: number): readonly number[] =>
  Array.from({ length }, (_, index) => (Math.imul(index + seed, 0x9e3779b1) >>> 13) & 0xffff);

test('the unpacker makes copies of every kind, and adds up differences', async () => {
  const block = noise(700, 1);
  const table = fromWords(Array.from({ length: 1000 }, (_, index) => (index * index) & 0xffff));
  const differences = toDifferences(table, 8);
  const rest = fromWords([
    // Of every length up to 100, from near and from far.
    ...Array.from({ length: 100 }, (_, length) => [...block.slice(0, length + 1), 0x8000 + length]).flat(),
    // As near and as far as there are.
    ...Array<number>(5000).fill(0xffff),
    ...noise(256, 900),
    ...noise(256, 900),
    ...noise(257, 2000),
    ...noise(257, 2000),
    ...block,
    ...Array<number>(0xffff - 700).fill(7),
    ...block,
  ]);
  const packed = pack(Buffer.concat([differences.data, rest]));
  await Promise.all([
    writeFile(join(dir, 'test.wrd'), packed.words),
    writeFile(join(dir, 'test.byt'), packed.bytes),
  ]);
  const room = 0x40000;
  const source = join(dir, 'unpack-test.s');
  await writeFile(
    source,
    [
      '        include "atari.i"',
      '        org     LOAD_ADDRESS',
      '        bra.w   main',
      '        include "crash_record.s"',
      'main:   bsr.w   exceptions_install',
      '        lea     words,a0',
      `        lea     ${hex(room)},a1`,
      '        lea     bytes,a2',
      '        bsr.w   unpack',
      '        move.l  a1,result',
      '        lea     sums(pc),a0',
      '        bsr.w   unpack_sums',
      'stay:   bra.s   stay',
      '        include "exceptions.s"',
      '        include "palette.s"',
      '        include "unpack.s"',
      '        even',
      `sums:   dc.l    ${hex(room + (differences.from - 8) * 2)}`,
      `        dc.w    ${differences.count},16`,
      '        dc.l    0',
      'result: dc.l    0',
      `words:  incbin  "${join(dir, 'test.wrd')}"`,
      `bytes:  incbin  "${join(dir, 'test.byt')}"`,
      '        even',
      '',
    ].join('\n'),
  );
  const outDir = join(dir, 'unpack-test');
  const { image } = await build({ outDir, payload: source });
  const labels = labelAddresses(parseListing(await readFile(join(outDir, 'payload.lst'), 'utf8')));
  const wanted = Buffer.concat([table, rest]);
  const { memory, values } = await memoryAt('unpack-run', image, 900, { from: room, bytes: wanted.length }, [
    'e ($10004).w',
    `e (${hex(labels.get('result') ?? 0)}).l`,
  ]);
  assert.deepEqual(values, [0, room + wanted.length], 'it does not crash, and stops where it should');
  assert.ok(memory.equals(wanted));
});

test('the demo is in memory as it was assembled, and needs less than half of it on the disk', async () => {
  const outDir = join(dir, 'demo');
  const { image, manifest } = await build({ outDir });
  const code = await readFile(join(outDir, 'payload.bin'));
  const labels = labelAddresses(parseListing(await readFile(join(outDir, 'payload.lst'), 'utf8')));
  // The code has the demo's variables between its routines, so it is not looked at. If it
  // were not right, nothing would run.
  const [from, end] = [labels.get('data_start') ?? 0, labels.get('stack_end') ?? 0];
  const { memory } = await memoryAt('demo-run', image, 1000, { from, bytes: end - from });
  assert.ok(memory.equals(code.subarray(from - defaultLoadAddress, end - defaultLoadAddress)));
  const { payload } = JSON.parse(await readFile(manifest, 'utf8')) as {
    readonly payload: { readonly assembledBytes: number; readonly storedBytes: number };
  };
  assert.ok(payload.storedBytes < payload.assembledBytes / 2, JSON.stringify(payload));
});

test('without the room to unpack it stops with the colour for that', async () => {
  const { image, manifest } = await build({ outDir: join(dir, 'room') });
  const good = await readFile(image);
  const { payload } = JSON.parse(await readFile(manifest, 'utf8')) as {
    readonly payload: { readonly firstSector: number; readonly sectorCount: number };
  };
  const [from, end] = [payload.firstSector * sectorBytes, (payload.firstSector + payload.sectorCount) * sectorBytes];
  // cmpi.l #end of what it needs,_memtop.w: ask for more than there is.
  const at = good.indexOf(Buffer.from([0x0c, 0xb8]), from + 0x7e00);
  assert.equal(good.readUInt16BE(at + 6), 0x0436, 'that is the instruction');
  const body = Buffer.from(good.subarray(from, end - 4));
  body.writeUInt32BE(0x100000, at - from + 2);
  const path = join(dir, 'no-room.st');
  await writeFile(path, Buffer.concat([good.subarray(0, from), sealPayload(body), good.subarray(end)]));
  const { values } = await memoryAt('room-run', path, 900, { from: defaultLoadAddress, bytes: 2 }, [
    'e ($ff8240).w',
    'e ($ff825e).w',
  ]);
  assert.deepEqual(values, [0x077, 0x077]);
});
