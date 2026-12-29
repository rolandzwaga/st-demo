import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  biosParameters,
  firstPayloadSector,
  imageBytes,
  maxPayloadSectors,
  payloadSectors,
  totalSectors,
  wordSum,
} from '../../tools/disk/format.ts';
import { buildImage, imageProblems, partsProblems, payloadOf } from '../../tools/disk/image.ts';
import type { ImageParts } from '../../tools/disk/image.ts';
import { payloadSum, payloadSumTarget, sealParts, sealPayload } from '../../tools/disk/payload.ts';

/** A header as src/boot/bootsector.s lays it out, and two instructions' worth of code. */
const bootSector = Buffer.concat([
  Buffer.from([0x60, 0x38]),
  Buffer.from('Loader', 'latin1'),
  Buffer.alloc(0x3a - 8),
  Buffer.from([0x4e, 0x71, 0x60, 0xfe]),
]);
/** No two sectors alike. */
const code = Buffer.from(Array.from({ length: 3000 }, (_, index) => (index * index + (index >> 8)) & 0xff));
const parts: ImageParts = { bootSector, payload: sealPayload(code), loadAddress: 0x10000 };
const image = buildImage(parts);

const patched = (offset: number, bytes: readonly number[]): Buffer =>
  Buffer.concat([
    image.subarray(0, offset),
    Buffer.from(bytes),
    image.subarray(offset + bytes.length),
  ]);

test('the image is 720 KiB with the standard 80-track double-sided BIOS parameters', () => {
  assert.equal(image.length, 737_280);
  assert.equal(imageBytes, 737_280);
  // Atari ST Internals, page 179, in the order of the boot sector and in Intel byte order.
  assert.equal(
    image.subarray(0x0b, 0x1e).toString('hex'),
    '0002' + '02' + '0100' + '02' + '7000' + 'a005' + 'f9' + '0500' + '0900' + '0200' + '0000',
  );
  assert.equal(biosParameters.length, 0x1e - 0x0b);
});

test('the boot sector adds up to $1234 and keeps its code', () => {
  assert.equal(wordSum(image.subarray(0, 512)), 0x1234);
  assert.equal(image.toString('latin1', 2, 8), 'Loader');
  assert.equal(image.subarray(0x3a, 0x3e).toString('hex'), '4e7160fe');
});

test('the loader fields say what to load and where, in 68000 byte order', () => {
  assert.equal(image.readUInt16BE(0x20), 1);
  assert.equal(image.readUInt16BE(0x22), 19);
  assert.equal(image.readUInt16BE(0x24), 6);
  assert.equal(image.readUInt32BE(0x26), 0x10000);
  assert.equal(image.readUInt16BE(0x2e), 0, 'and that there is no first part');
});

test('a payload in two parts has a sum for the first one too, and the boot sector knows its length', () => {
  const twoParts = Buffer.concat([code.subarray(0, 1020), Buffer.alloc(4), code.subarray(1024)]);
  const payload = sealParts(twoParts, 1024);
  assert.equal(payloadSum(payload), payloadSumTarget);
  assert.equal(payloadSum(payload.subarray(0, 1024)), payloadSumTarget);
  assert.deepEqual(payload.subarray(1024, code.length), code.subarray(1024));
  const whole = buildImage({ ...parts, payload, firstPart: 2 });
  assert.equal(whole.readUInt16BE(0x2e), 2);
  assert.deepEqual(imageProblems(whole), []);
  assert.throws(() => sealParts(code, 1024), /free long word/);
  assert.throws(() => buildImage({ ...parts, firstPart: 2 }), /first part of the payload has not been sealed/);
});

test('the payload is stored from the start of the data area on, but never in the first sector of a side', () => {
  assert.deepEqual(payloadSectors(19, 10), [19, 20, 21, 22, 23, 24, 25, 26, 28, 29]);
  assert.deepEqual(payloadSectors(18, 2), [19, 20], 'the first one of a side is skipped');
  assert.deepEqual(payloadSectors(25, 3), [25, 26, 28]);
  assert.equal(payloadSectors(firstPayloadSector, maxPayloadSectors).at(-1), totalSectors - 1);

  const long = Buffer.from(Array.from({ length: 9000 }, (_, index) => (index * index + (index >> 8)) & 0xff));
  const payload = sealPayload(long);
  const disk = buildImage({ ...parts, payload });
  const side = (first: number, last: number): Buffer => disk.subarray(first * 512, (last + 1) * 512);
  assert.deepEqual(side(18, 18), Buffer.alloc(512));
  assert.deepEqual(side(19, 26), payload.subarray(0, 8 * 512));
  assert.deepEqual(side(27, 27), Buffer.alloc(512));
  assert.deepEqual(side(28, 35), payload.subarray(8 * 512, 16 * 512));
  assert.deepEqual(payloadOf(disk), payload);
  assert.deepEqual(imageProblems(disk), []);
});

test('the payload is one file whose clusters are chained in both FATs', () => {
  const entry = image.subarray(11 * 512, 11 * 512 + 32);
  assert.equal(entry.toString('latin1', 0, 11), 'DEMO    BIN');
  assert.equal(entry.readUInt16LE(26), 2);
  assert.equal(entry.readUInt32LE(28), 3584, 'with the empty sector in front');
  // Media byte and end mark, then 2 -> 3 -> 4 -> 5 -> end: four clusters of 1 KiB.
  const fat = 'f9ffff' + '034000' + '05f0ff';
  assert.equal(image.subarray(512, 521).toString('hex'), fat);
  assert.equal(image.subarray(6 * 512, 6 * 512 + 9).toString('hex'), fat);
});

test('sealing gives whole sectors with the expected sum, whatever the length', () => {
  for (const length of [1, 4, 507, 508, 509, 512, 5000]) {
    const sealed = sealPayload(Buffer.alloc(length, 0xa5));
    assert.equal(sealed.length % 512, 0, `length ${length}`);
    assert.equal(payloadSum(sealed), payloadSumTarget, `length ${length}`);
    assert.ok(sealed.subarray(0, length).every((byte) => byte === 0xa5));
  }
});

test('the payload sum notices exchanged sectors and memory that was never loaded', () => {
  const { payload } = parts;
  const exchanged = Buffer.concat([
    payload.subarray(512, 1024),
    payload.subarray(0, 512),
    payload.subarray(1024),
  ]);
  assert.notEqual(payloadSum(exchanged), payloadSumTarget);
  assert.notEqual(payloadSum(Buffer.alloc(3072)), payloadSumTarget);

  // Mostly zeros: the case in which weaker sums miss it.
  const sparse = (at: number, value: number): Buffer => Buffer.alloc(512).fill(value, at, at + 1);
  const [a, b] = [sparse(3, 1), sparse(259, 2)];
  assert.notEqual(payloadSum(Buffer.concat([a, b])), payloadSum(Buffer.concat([b, a])));
});

test('a good image has no problems; a damaged one is described', () => {
  assert.deepEqual(imageProblems(image), []);
  assert.match(imageProblems(image.subarray(1)).join(), /bytes, not 737280/);
  assert.match(imageProblems(patched(0x100, [1])).join(), /checksum is wrong/);
  assert.match(imageProblems(patched(0x18, [10])).join(), /BIOS parameters/);
  assert.match(imageProblems(patched(6 * 512 + 3, [0])).join(), /two FATs differ/);
  assert.match(imageProblems(patched(19 * 512, [1])).join(), /payload is damaged/);
  assert.match(imageProblems(patched(0x22, [0, 1])).join(), /not all in the data area/);
});

test('parts that would not make a working disk are refused', () => {
  const problem = (change: Partial<ImageParts>): string => partsProblems({ ...parts, ...change }).join();
  assert.equal(problem({}), '');
  assert.match(problem({ bootSector: Buffer.concat([bootSector, Buffer.alloc(500)]) }), /last two/);
  assert.match(problem({ bootSector: bootSector.subarray(0, 0x3a) }), /must reach past/);
  assert.match(problem({ bootSector: Buffer.from(bootSector).fill(0, 0, 2) }), /bra\.s/);
  assert.match(problem({ bootSector: Buffer.from(bootSector).fill(0, 2, 8) }), /"Loader"/);
  assert.match(problem({ bootSector: Buffer.from(bootSector).fill(1, 0x20, 0x22) }), /already has/);
  assert.match(problem({ payload: code }), /whole sectors/);
  assert.match(problem({ payload: Buffer.alloc(0) }), /whole sectors/);
  assert.match(problem({ payload: Buffer.alloc(1024) }), /not been sealed/);
  assert.match(problem({ payload: sealPayload(Buffer.alloc(maxPayloadSectors * 512)) }), /disk holds/);
  assert.match(problem({ loadAddress: 0x10001 }), /even/);
  assert.match(problem({ loadAddress: 0xffe00 }), /1 MiB/);
  assert.throws(() => buildImage({ ...parts, loadAddress: 1 }), /Cannot build the image/);
});
