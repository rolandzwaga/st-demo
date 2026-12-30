import assert from 'node:assert/strict';
import { test } from 'node:test';
import { labelAddresses, memoryUse, ramBytes } from '../../tools/build/memory.ts';
import type { ListingLine } from '../../tools/measure/listing.ts';

const loadAddress = 0x10000;

/** 16 bytes of code, a sequence of two effects, one shown twice, and their descriptions. */
const sequenceAt = loadAddress + 16;
const pictureAt = sequenceAt + 3 * 12 + 4;
const boxAt = pictureAt + 20;
const payload = Buffer.alloc(0x1000);
[pictureAt, 100, 0, boxAt, 50, 1, pictureAt, 100, 0, 0].forEach((value, index) =>
  payload.writeUInt32BE(value, 16 + index * 4),
);
payload.writeUInt32BE(64_020, boxAt - loadAddress + 16);
const effectMemory = loadAddress + 0x3000;
const samplesRoom = 0xe0000;
const samplesEnd = loadAddress + 0x80;
payload.writeUInt32BE(effectMemory, 0xbf8);
payload.writeUInt32BE(samplesRoom, 0xbfc);
payload.writeUInt32BE(samplesEnd, boxAt - loadAddress + 8);

const listing: readonly ListingLine[] = [
  { source: 'main:' },
  { address: loadAddress, cycles: 4, source: 'nop' },
  { source: 'sequence:' },
  { address: sequenceAt, source: 'dc.l effect_picture,100,0' },
  { source: 'effect_picture:' },
  { address: pictureAt, source: 'dc.l picture_init' },
  { address: boxAt, source: 'effect_box: dc.l box_init' },
  { address: samplesEnd, source: 'samples_end: rts' },
  { source: 'data_start:' },
  { source: 'colours:' },
  { address: loadAddress + 0x100, source: 'incbin "x"' },
  { source: 'memory_start:' },
  { address: loadAddress + 0xbf8, source: 'dc.l effect_memory,samples_room' },
  { source: 'stack_end:' },
  { address: loadAddress + 0xc00, source: 'ds.b 1024' },
  { source: 'tune_room:' },
];

test('a label on a line of its own has the address of what follows', () => {
  const labels = labelAddresses(listing);
  assert.equal(labels.get('main'), loadAddress);
  assert.equal(labels.get('data_start'), loadAddress + 0x100);
  assert.equal(labels.get('colours'), loadAddress + 0x100);
  assert.equal(labels.get('effect_box'), boxAt);
  assert.equal(labels.has('tune_room'), false, 'nothing follows it');
});

test('the memory in use is the payload and what the most demanding effect needs', () => {
  const peakAddress = effectMemory + 64_020 + 4;
  const freeBytes = samplesRoom - peakAddress;
  assert.deepEqual(memoryUse(listing, payload, loadAddress), {
    codeBytes: 0x100,
    dataBytes: effectMemory - loadAddress - 0x100 - 0x400,
    stackBytes: 0x400,
    effectMemory,
    effects: [
      { name: 'effect_picture', bytes: 0, freeBytes: ramBytes - effectMemory - 4 },
      // It plays samples, and must not write over them.
      { name: 'effect_box', bytes: 64_020, freeBytes },
    ],
    peakAddress,
    freeBytes,
  });
});

test('a loading screen in front of the code counts as data', () => {
  const [code, data] = [memoryUse(listing, payload, loadAddress)].flatMap((use) => [use?.codeBytes, use?.dataBytes]);
  const withScreen: readonly ListingLine[] = [
    { address: loadAddress + 0x10, source: 'loading_start: ds.b 32' },
    { address: loadAddress + 0x30, source: 'loading_end: nop' },
    ...listing,
  ];
  const use = memoryUse(withScreen, payload, loadAddress);
  assert.deepEqual([use?.codeBytes, use?.dataBytes], [(code ?? 0) - 32, (data ?? 0) + 32]);
});

test('a payload without a sequence has no memory report', () => {
  assert.equal(memoryUse(listing.slice(0, 2), payload, loadAddress), undefined);
});
