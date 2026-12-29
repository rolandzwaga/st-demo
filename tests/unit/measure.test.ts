import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseListing } from '../../tools/measure/listing.ts';
import {
  harnessAddresses,
  harnessProblems,
  harnessSource,
  measurementFrom,
  report,
} from '../../tools/measure/plan.ts';
import type { HarnessSpec } from '../../tools/measure/plan.ts';
import { parseProfile } from '../../tools/measure/profile.ts';

const spec: HarnessSpec = {
  routine: 'fill',
  sources: ['/src/fill.s'],
  setup: ['moveq #0,d0'],
  calls: 10,
  handler: false,
  startFrame: 1120,
};

const listed = (address: string, cycles: string, source: string): string =>
  `  ${address.padEnd(8)}${cycles.padStart(5)}`.padEnd(50) + source;

const listing = parseListing(
  [
    '; rg-asm listing — cycles for 68000',
    '',
    '  addr      cyc  pair  opcodes                    source',
    '  ──────────────────────────────────────────────────────',
    listed('00010000', '10', 'bra.w measure_main'),
    listed('00010004', '', 'measure_done: dc.w 0'),
    listed('', '', 'measure_harness_end:'),
    listed('', '', 'fill:'),
    listed('00010010', '10', '.next: dbra d0,.next'),
    listed('00010014', '16', 'rts'),
  ].join('\n'),
);

const profile = parseProfile(
  [
    '00010000 6000 004e       bra.w $00010050 5.26% (1, 12, 0, 0)',
    '00010010 51c8 fffe       dbf .w d0,#$fffe == $00010010 (F) 5.26% (20, 240, 0, 0)',
    '00010014 4e75            rts  == $00010002 5.26% (10, 160, 0, 0)',
    '[...]',
  ].join('\n'),
);

test('the source is in the column that the heading of the listing says', () => {
  const narrow = [
    '  addr      cyc  pair  opcodes  source',
    '  ────────────────────────────────────',
    '  00010000    4     —  4E 71    nop',
    '  00010002   16     —  4E 75    leave: rts',
  ].join('\n');
  assert.deepEqual(parseListing(narrow), [
    { address: 0x10000, cycles: 4, source: 'nop' },
    { address: 0x10002, cycles: 16, source: 'leave: rts' },
  ]);
  assert.throws(() => parseListing('nothing'), /no heading/);
});

test('the profile is set against the listing, without the harness', () => {
  assert.deepEqual(harnessAddresses(listing), { done: 0x10004, end: 0x10010 });
  const measurement = measurementFrom(profile, listing, { start: 0x10000, end: 0x10010 }, 10);
  assert.equal(measurement.cyclesPerCall, 40);
  assert.equal(measurement.nominalPerCall, 36);
  assert.deepEqual(measurement.lines[0], {
    address: 0x10010,
    source: '.next: dbra d0,.next',
    timesPerCall: 2,
    cycles: 12,
    nominal: 10,
  });
});

test('code outside the listing counts, and leaves no nominal total', () => {
  const inRom = [...profile, { address: 0xfc0100, count: 10, cycles: 80 }];
  const measurement = measurementFrom(inRom, listing, { start: 0x10000, end: 0x10010 }, 10);
  assert.equal(measurement.cyclesPerCall, 48);
  assert.equal(measurement.nominalPerCall, undefined);
  assert.match(report('fill', measurement).join('\n'), /at \$fc0100/);
});

test('the report names the emulator as the source of the figures', () => {
  const measurement = measurementFrom(profile, listing, { start: 0x10000, end: 0x10010 }, 10);
  assert.match(report('fill', measurement).join('\n'), /Measured in Hatari/);
});

test('a source the harness needs itself is included only once', () => {
  const source = harnessSource({ ...spec, sources: ['/src/fill.s', '/src/exceptions.s'] }, ['/src/exceptions.s']);
  assert.equal(source.split('include "/src/exceptions.s"').length, 2);
});

test('a handler is entered with an exception frame', () => {
  const source = harnessSource({ ...spec, handler: true }, []);
  assert.match(source, /pea +measure_return\n +move\.w +sr,-\(sp\)\n +jmp +fill/);
});

test('what cannot be measured is refused', () => {
  assert.deepEqual(harnessProblems(spec), []);
  assert.equal(harnessProblems({ ...spec, routine: '.local' }).length, 1);
  assert.equal(harnessProblems({ ...spec, calls: 0 }).length, 1);
  assert.equal(harnessProblems({ ...spec, calls: Number.NaN }).length, 1);
  assert.equal(harnessProblems({ ...spec, setup: ['nop\n nop'] }).length, 1);
});
