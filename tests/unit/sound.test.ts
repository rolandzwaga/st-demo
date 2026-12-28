import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dubstep, frameOfBar } from '../../tools/sound/dubstep.ts';
import {
  between,
  crossingsPerSecond,
  loudness,
  soundOfAvi,
  toWav,
} from '../../tools/sound/recording.ts';
import { registerTest } from '../../tools/sound/register-test.ts';
import { encodeTune, framesPerSecond, tonePeriod, tuneBytes } from '../../tools/sound/tune.ts';
import type { SoundFrame } from '../../tools/sound/tune.ts';

const registers = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
const frame: SoundFrame = { registers };

test('a tone is 2 MHz divided by 16 times its period', () => {
  assert.equal(tonePeriod(1000), 125);
  assert.equal(tonePeriod(440), 284);
  assert.throws(() => tonePeriod(20), /out of the chip's range/);
});

test('a tune is its length, its loop, and a record of 16 bytes per frame', () => {
  const bytes = encodeTune({ frames: [frame, { registers, shape: 9 }], loop: 1, beats: [1] });
  assert.deepEqual(
    [...bytes],
    [
      ...[0, 0, 0, 2, 0, 0, 0, 1],
      // Without a new envelope, register 12 is written a second time.
      ...[...registers, 12, 13, 255],
      ...[...registers, 13, 9, 0],
    ],
  );
  assert.equal(bytes.length, tuneBytes(2));
});

test('the frames since the latest beat are counted, up to 255', () => {
  const frames = Array.from({ length: 400 }, () => frame);
  const bytes = encodeTune({ frames, loop: 0, beats: [2, 5] });
  const count = (index: number): number | undefined => bytes[8 + index * 16 + 15];
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 259, 260, 261, 399].map(count), [
    255, 255, 0, 1, 2, 0, 1, 254, 255, 255, 255,
  ]);
});

test('values that a register cannot hold are refused', () => {
  const withRegister = (index: number, value: number): SoundFrame => ({
    registers: registers.with(index, value),
  });
  const encode = (wrong: SoundFrame, loop = 0) => encodeTune({ frames: [wrong], loop, beats: [] });
  assert.throws(() => encode(withRegister(1, 16)), /frame 0: 16 in register 1/);
  assert.throws(() => encode(withRegister(7, 0x40)), /register 7/);
  assert.throws(() => encode(withRegister(8, 1.5)), /register 8/);
  assert.throws(() => encode({ registers, shape: 16 }), /shape 16/);
  assert.throws(() => encode({ registers: [1] }), /1 registers, not 13/);
  assert.throws(() => encode(frame, 1), /cannot go on with frame 1 of 1/);
  assert.throws(() => encodeTune({ frames: [], loop: 0, beats: [] }), /at least one frame/);
});

test('the register test can be encoded', () => {
  assert.equal(encodeTune(registerTest).length, tuneBytes(300));
});

test('the dubstep track is 48 bars, and three bars are 256 whole frames', () => {
  assert.equal(encodeTune(dubstep).length, tuneBytes(48 * (256 / 3)));
  assert.deepEqual([0, 3, 12, 48].map(frameOfBar), [0, 256, 1024, 4096]);
});

test('before each drop there is half a bar of silence', () => {
  [12, 36].forEach((drop) => {
    const silence = dubstep.frames.slice(frameOfBar(drop) - 42, frameOfBar(drop));
    silence.forEach(({ registers }) => assert.deepEqual(registers.slice(8, 11), [0, 0, 0]));
    const first = dubstep.frames[frameOfBar(drop)];
    assert.ok(first?.registers.slice(8, 11).some((volume) => volume > 0));
  });
});

test('the envelope is started only where it was not in use', () => {
  const inUse = dubstep.frames.map(({ registers }) => registers.slice(8, 11).includes(16));
  dubstep.frames.forEach(({ shape }, frame) => {
    assert.equal(shape !== undefined, inUse[frame] === true && inUse[frame - 1] !== true);
  });
});

test('the beats that effects flash on come no more than three times a second', () => {
  const gaps = dubstep.beats.slice(1).map((beat, index) => beat - (dubstep.beats[index] ?? 0));
  assert.ok(dubstep.beats.length > 60);
  assert.ok(Math.min(...gaps) > framesPerSecond / 3, String(Math.min(...gaps)));
});

const rate = 8000;
const sine = (frequency: number, amplitude: number, seconds: number): Int16Array =>
  Int16Array.from({ length: rate * seconds }, (_, index) =>
    Math.round(amplitude * Math.sin(0.1 + (2 * Math.PI * frequency * index) / rate)),
  );

const chunk = (id: string, content: Buffer, length = content.length): Buffer => {
  const header = Buffer.alloc(8);
  header.write(id, 0, 'latin1');
  header.writeUInt32LE(length, 4);
  return Buffer.concat([header, content]);
};

test('the sound is found in a recording that was not finished', () => {
  const samples = sine(100, 1000, 1);
  const stereo = Buffer.alloc(samples.length * 4);
  samples.forEach((value, index) => {
    stereo.writeInt16LE(value, index * 4);
    stereo.writeInt16LE(value, index * 4 + 2);
  });
  const format = Buffer.alloc(16);
  format.writeUInt16LE(1, 0);
  format.writeUInt16LE(2, 2);
  format.writeUInt32LE(rate, 4);
  format.writeUInt16LE(16, 14);
  const list = (type: string, chunks: readonly Buffer[], length?: number): Buffer =>
    chunk('LIST', Buffer.concat([Buffer.from(type), ...chunks]), length);
  const avi = chunk(
    'RIFF',
    Buffer.concat([
      Buffer.from('AVI '),
      list('hdrl', [chunk('strf', Buffer.alloc(40)), chunk('strf', format)]),
      list(
        'movi',
        [
          chunk('00dc', Buffer.alloc(3)), // an odd length, not padded
          chunk('01wb', stereo.subarray(0, 4000)),
          chunk('00dc', Buffer.alloc(6)),
          chunk('01wb', stereo.subarray(4000)),
        ],
        0,
      ),
    ]),
    0,
  );
  const recording = soundOfAvi(avi);
  assert.equal(recording.rate, rate);
  assert.deepEqual(recording.samples, samples);
  assert.throws(() => soundOfAvi(chunk('RIFF', Buffer.from('AVI '))), /no sound/);
});

test('pitch and loudness are measured around the average', () => {
  const recording = { rate, samples: sine(100, 1000, 1).map((value) => value + 500) };
  assert.equal(crossingsPerSecond(recording), 100);
  assert.ok(Math.abs(loudness(recording) - 1000 / Math.SQRT2) < 1);
  assert.equal(between(recording, 0.25, 0.5).samples.length, rate / 4);
});

test('a WAV file has the samples after its 44-byte header', () => {
  const wav = toWav({ rate, samples: Int16Array.of(1, -2) });
  assert.equal(wav.length, 48);
  assert.equal(wav.readUInt32LE(24), rate);
  assert.deepEqual([wav.readInt16LE(44), wav.readInt16LE(46)], [1, -2]);
});
