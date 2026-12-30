import assert from 'node:assert/strict';
import { test } from 'node:test';
import { breaks, solidBegins } from '../../tools/graphics/vectors.ts';
import { faceBar, faceTimes } from '../../tools/graphics/face.ts';
import { dubstep, frameOfBar } from '../../tools/sound/dubstep.ts';
import {
  between,
  crossingsPerSecond,
  loudness,
  soundOfAvi,
  toWav,
} from '../../tools/sound/recording.ts';
import { processionBegins, processionTimes, stepFrames } from '../../tools/procession/times.ts';
import { registerTest } from '../../tools/sound/register-test.ts';
import { levelOf, toWrites, wantedLevel } from '../../tools/sound/levels.ts';
import {
  bassAt, bassNotes, bassStates, drumAt, samplesPerFrame, silenceAt, tape, tapeLength, tapeSound, undone, voiceAt,
  voiceBackAt, voiceFrames, voiceTape, waveLength,
} from '../../tools/sound/tapes.ts';
import type { Timbre } from '../../tools/sound/tapes.ts';
import { encodeTune, framesPerSecond, tonePeriod, tuneTables } from '../../tools/sound/tune.ts';
import type { SoundFrame, Tune } from '../../tools/sound/tune.ts';
import { wallBars, wallTimes } from '../../tools/wall/times.ts';

const registers = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
const frame: SoundFrame = { registers };

test('a tone is 2 MHz divided by 16 times its period', () => {
  assert.equal(tonePeriod(1000), 125);
  assert.equal(tonePeriod(440), 284);
  assert.throws(() => tonePeriod(20), /out of the chip's range/);
});

/** What src/engine/music.s makes of a frame: 14 pairs of a register and its value, and the frames since a beat. */
const played = (tune: Buffer, frame: number): { readonly pairs: readonly (readonly number[])[]; readonly beat: number } => {
  const frames = lengthOf(tune);
  const [sounds = 0, ...groups] = [4, 8, 12, 16, 20].map((at) => tune.readUInt32BE(at));
  const at = sounds + (frame - frames) * 4;
  const word = tune.readUInt16BE(at);
  const sound = sounds + (word & 0x1fff) * 2;
  const bytes = groups.flatMap((group, index) => {
    const size = [4, 4, 8, 8][index] ?? 0;
    const entry = group + (tune[sound + index] ?? 0) * size;
    return [...tune.subarray(entry, entry + size)];
  });
  const all = [0, tune[at + 2] ?? 0, 1, tune[at + 3] ?? 0, ...bytes];
  return { pairs: Array.from({ length: 14 }, (_, pair) => all.slice(pair * 2, pair * 2 + 2)), beat: word >> 13 };
};

const lengthOf = (tune: Buffer): number => (0x10000 - tune.readUInt16BE(0)) / 4;

test('the player gets every register of every frame out of a tune', () => {
  const all: readonly (readonly [string, Tune])[] = [['the test', registerTest], ['the track', dubstep]];
  all.forEach(([name, tune]) => {
    const bytes = encodeTune(tune);
    assert.equal(lengthOf(bytes), tune.frames.length);
    tune.frames.forEach(({ registers: wanted, shape, samples }, index) => {
      const { pairs } = played(bytes, index);
      const chip = new Map(pairs.map(([register = -1, value = -1]) => [register, value]));
      const own = samples === undefined ? wanted : wanted.with(0, samples.from >> 8).with(1, samples.from & 0xff)
        .with(2, samples.isBackwards === true ? 1 : 0).with(3, samples.wobble);
      wanted.forEach((_, register) => {
        const isSampled = samples !== undefined && (register === 8 || register === 9);
        assert.equal(chip.get(register), isSampled ? undefined : own[register], `${name}, frame ${index}, register ${register}`);
      });
      assert.equal(chip.get(13), shape, `${name}, frame ${index}, the envelope`);
      // What samples.s and the effects read, and what music_prepare changes.
      assert.deepEqual([pairs[2]?.[0], pairs[3]?.[0], pairs[7]?.[0], pairs[8]?.[0] === 8], [2, 3, 7, samples === undefined]);
      if (shape !== undefined) assert.deepEqual(pairs.at(-1), [13, shape], 'the envelope starts last');
    });
  });
});

test('what repeats itself in a tune is there once', () => {
  assert.equal(encodeTune({ frames: Array.from({ length: 400 }, () => frame), loop: 0, beats: [] }).length, 24 + 400 * 4 + 4 + 24);
  assert.ok(encodeTune(dubstep).length < 63_000, String(encodeTune(dubstep).length));
});

test('the tables of a tune that are packed as differences are its frames and its sounds', () => {
  const [frames, sounds] = tuneTables(encodeTune({ frames: [frame, { registers, shape: 9 }], loop: 0, beats: [] }));
  assert.deepEqual([frames, sounds], [{ at: 24, length: 8 }, { at: 32, length: 8 }]);
});

test('each frame says how long before it the latest beat was, up to 7 frames, for the frame before it', () => {
  const tune = encodeTune({ frames: Array.from({ length: 40 }, () => frame), loop: 0, beats: [2, 5] });
  const beats = [0, 1, 2, 3, 4, 5, 6, 7, 12, 13, 14, 39].map((index) => played(tune, index).beat);
  assert.deepEqual(beats, [7, 7, 7, 0, 1, 2, 0, 1, 6, 7, 7, 7]);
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
  assert.throws(() => encode(frame, 1), /goes on with frame 0, not 1/);
  assert.throws(() => encodeTune({ frames: [], loop: 0, beats: [] }), /at least one frame/);
  // The player counts them in steps of 4, in a word.
  const of = (length: number): Tune => ({ frames: Array.from({ length }, () => frame), loop: 0, beats: [] });
  assert.equal(lengthOf(encodeTune(of(16_383))), 16_383);
  assert.throws(() => encodeTune(of(16_384)), /16384 frames are too many/);
});

test('the register test can be encoded', () => {
  assert.equal(lengthOf(encodeTune(registerTest)), 300);
});

test('the dubstep track is 123 bars, and three bars are 256 whole frames', () => {
  assert.equal(lengthOf(encodeTune(dubstep)), 123 * (256 / 3));
  assert.deepEqual([0, 3, 12, 60, 75].map(frameOfBar), [0, 256, 1024, 5120, 6400]);
});

test('before each drop there are three beats of silence, in which only the voice speaks', () => {
  [12, 48].forEach((drop) => {
    const silence = dubstep.frames.slice(frameOfBar(drop) - 64, frameOfBar(drop));
    silence.forEach(({ registers }) => assert.deepEqual(registers.slice(8, 11), [0, 0, 0]));
    assert.deepEqual(
      silence.map(({ samples }) => samples?.from),
      Array.from({ length: 64 }, (_, frame) => (frame < voiceFrames ? (drop === 12 ? voiceAt : voiceBackAt)(frame) : undefined)));
    // The second time it speaks backwards.
    assert.ok(silence.every(({ samples }) => samples === undefined || (samples.isBackwards === true) === (drop === 48)));
    const first = dubstep.frames[frameOfBar(drop)];
    assert.equal(first?.samples?.from, drumAt('kick', 0));
  });
});

const isSilent = ({ registers }: SoundFrame): boolean => registers.slice(8, 11).every((volume) => (volume & 31) === 0);

test('behind the last drop there is less and less, then a heart, and then nothing', () => {
  // The bars of the face: tools/graphics/face.ts.
  const face = dubstep.frames.slice(frameOfBar(faceBar), processionBegins);
  assert.equal(face.length, faceTimes.ends);
  assert.ok(face.every(({ samples }) => samples === undefined));
  // The heart beats until the flame is gone, and nothing is heard while only the eyes are left.
  const last = face.findLastIndex((frame) => !isSilent(frame));
  assert.ok(Math.abs(last - faceTimes.dies) < 30 && last < faceTimes.dark, `the last sound is in frame ${last}`);
  // No noise, and one note.
  assert.ok(face.every(({ registers }) => ((registers[7] ?? 0) & 0b111000) === 0b111000));
  assert.ok(dubstep.beats.every((beat) => beat < frameOfBar(faceBar)));
});

test('the drum falls with each step of the monks, and all is silent when they stand', () => {
  const heard = dubstep.frames.slice(processionBegins, wallTimes.hands.begins);
  const { stops, lifts, opens, blinks, last } = processionTimes;
  const volumeOf = (frame: number, voice: number): number => heard[frame]?.registers[8 + voice] ?? NaN;
  Array.from({ length: 14 }, (_, step) => Math.ceil(step * stepFrames)).forEach((step) => {
    assert.equal(volumeOf(step, 1), 15, `frame ${step}`);
    assert.ok(step === 0 || volumeOf(step - 1, 1) === 0, `before frame ${step}`);
  });
  assert.ok(heard.slice(stops + 20, opens).every(isSilent) && lifts > stops + 20);
  assert.ok(!isSilent(heard[blinks - 6] ?? frame) && isSilent(heard[blinks] ?? frame) && !isSilent(heard[blinks + 6] ?? frame));
  assert.ok(heard.slice(last).every(isSilent));
});

test('what presses against the wall is heard, loudest at the end, which is cut off', () => {
  const { hands, scream } = wallTimes;
  const [heard, screamed] = [dubstep.frames.slice(hands.begins, scream.begins), dubstep.frames.slice(scream.begins)];
  assert.ok(heard.slice(0, hands.lights).every(isSilent) && heard.slice(hands.dark).every(isSilent));
  assert.ok(screamed.slice(0, scream.lights).every(isSilent) && screamed.slice(scream.dark).every(isSilent));
  assert.deepEqual([heard[hands.lights], screamed[scream.lights], screamed[scream.dark - 1]].map((each) => isSilent(each ?? frame)), [false, false, false]);
  // Two tones around 1,000 Hz, and noise.
  const { registers: loudest } = screamed[scream.dark - 1] ?? frame;
  assert.ok((loudest[8] ?? 0) >= 13 && ((loudest[7] ?? 0) & 0b001001) === 0);
  const period = (loudest[0] ?? 0) + 256 * (loudest[1] ?? 0);
  assert.ok(period > tonePeriod(2000) && period < tonePeriod(700), String(period));
  assert.equal(frameOfBar(wallBars.ends), dubstep.frames.length);
  assert.deepEqual([hands.begins + hands.lights, scream.begins + scream.lights, scream.begins + scream.dark],
    [wallBars.hands, wallBars.scream, wallBars.cut].map(frameOfBar));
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

test('a frame with samples says where on the tape they are, and how far the bass is open', () => {
  const quiet = registers.with(7, 0b011011);
  const encode = (samples: SoundFrame['samples'], own = quiet) =>
    encodeTune({ frames: [{ registers: own, ...(samples ? { samples } : {}) }], loop: 0, beats: [] });
  const firstPairs = (tune: Buffer) => played(tune, 0).pairs.slice(0, 4);
  assert.deepEqual(firstPairs(encode({ from: 0x1234, wobble: 9 })), [[0, 0x12], [1, 0x34], [2, 0], [3, 9]]);
  assert.deepEqual(firstPairs(encode({ from: 0x1234, wobble: 0, isBackwards: true })), [[0, 0x12], [1, 0x34], [2, 1], [3, 0]]);
  assert.throws(() => encode({ from: 0x10000, wobble: 9 }), /samples from 65536/);
  assert.throws(() => encode({ from: 0, wobble: 16 }), /wobble 16/);
  assert.throws(() => encode({ from: 0, wobble: 0 }, registers), /without tone and noise/);
});

test('the waves of the bass go on where the last frame ended', () => {
  assert.ok(dubstep.frames.every(({ samples }) =>
    samples === undefined || samples.from + (samples.isBackwards === true ? 0 : samplesPerFrame) <= voiceAt(voiceFrames)));
  const wave = waveLength(0);
  const [state, next] = [4, 5];
  const into = 300;
  // The place after a frame, and where the next frame begins in the next state.
  const after = (bassAt('wobble', 0, state, into) + samplesPerFrame - bassAt('wobble', 0, 0, 0)) % wave;
  assert.equal((into + samplesPerFrame) % wave, after);
  const sound = tapeSound();
  const jump = Math.abs(
    (sound[bassAt('wobble', 0, state, into) + samplesPerFrame] ?? 0) - (sound[bassAt('wobble', 0, next, after)] ?? 0));
  assert.ok(jump < 0.2, String(jump));
});

test('any state of the bass can go on in the next one, without a click', () => {
  const sound = tapeSound();
  const jumpsOf = (timbre: Timbre): readonly number[] =>
    bassNotes.flatMap((note) =>
      Array.from({ length: (bassStates - 1) * waveLength(note) }, (_, index) => {
        const [state, into] = [Math.floor(index / waveLength(note)), index % waveLength(note)];
        const [now, next] = [state, state + 1].map((each) => sound[bassAt(timbre, note, each, into)] ?? NaN);
        return (next ?? NaN) - (now ?? NaN);
      }));
  (['wobble', 'growl'] as const).forEach((timbre) => {
    const jumps = jumpsOf(timbre);
    const rms = Math.sqrt(jumps.reduce((sum, jump) => sum + jump ** 2, 0) / jumps.length);
    assert.ok(rms < 0.22, `${timbre} ${rms}`);
  });
});

test('the bass goes on without a click from one frame of the track to the next', () => {
  const sound = tapeSound();
  const isBass = (from: number | undefined): from is number =>
    from !== undefined && from >= bassAt('wobble', 0, 0, 0) && from < tapeLength;
  const jumps = dubstep.frames.flatMap(({ samples }, frame) => {
    const before = dubstep.frames[frame - 1]?.samples?.from;
    return isBass(samples?.from) && isBass(before)
      ? [(sound[before + samplesPerFrame] ?? NaN) - (sound[samples.from] ?? NaN)]
      : [];
  });
  const rms = Math.sqrt(jumps.reduce((sum, jump) => sum + jump ** 2, 0) / jumps.length);
  assert.ok(jumps.length > 1000 && rms < 0.12, String(rms));
});

test('the bass is silent for one frame before every drum of the drops', () => {
  const starts = dubstep.frames.map(({ samples }) => samples?.from);
  const hits = starts.flatMap((from, frame) =>
    (from === drumAt('kick', 0) || from === drumAt('snare', 0)) && starts[frame - 1] !== undefined ? [frame] : []);
  assert.ok(hits.length > 60, String(hits.length));
  // But for a drum that comes while the one before it still sounds.
  const cut = hits.filter((frame) => starts[frame - 1] !== silenceAt);
  assert.ok(cut.every((frame) => (starts[frame - 1] ?? Infinity) < bassAt('wobble', 0, 0, 0)));
});

test('the volumes of two voices come close to the sound, though only one changes per sample', () => {
  const sound = Float64Array.from({ length: 2000 }, (_, index) => 0.8 * Math.sin(index / 25));
  const writes = toWrites(sound);
  const volumes = [0, 0];
  const played = writes.map(({ voice, volume }) => {
    volumes[voice] = volume;
    return levelOf(volumes[0] ?? 0, volumes[1] ?? 0);
  });
  // What an ear hears of the difference: without most of what is above 2 kHz.
  const errors = played.map((level, index) => level - wantedLevel(sound[index] ?? 0));
  const heard = errors.slice(8).map((_, index) => errors.slice(index, index + 8).reduce((sum, error) => sum + error, 0) / 8);
  const rms = Math.sqrt(heard.reduce((sum, error) => sum + error ** 2, 0) / heard.length);
  assert.ok(rms < 0.015, String(rms));
  // Tapes are joined anywhere, so no voice is left alone for long.
  assert.ok(writes.every((_, index) => index < 5 || new Set(writes.slice(index - 5, index + 1).map(({ voice }) => voice)).size === 2));
});

test('the tape is one byte per sample', () => {
  const bytes = tape();
  assert.equal(bytes.length, tapeLength);
  assert.equal(bytes.length % 4, 0);
  assert.ok(bytes.every((byte) => (byte & 0x70) === 0));
  assert.equal(voiceTape().length, 4 + voiceFrames * samplesPerFrame);
  assert.ok(voiceTape().every((byte) => (byte & 0x70) === 0));
  assert.ok(bytes.subarray(0, samplesPerFrame).every((byte) => (byte & 15) === 0), 'it begins with nothing');
});

test('backwards the voice is the same sound from its end to its beginning', () => {
  const levelsOf = (writes: Buffer, first: readonly number[]): readonly number[] => {
    const volumes = [...first];
    return [...writes].map((byte) => {
      volumes[byte >> 7] = byte & 15;
      return levelOf(volumes[0] ?? 0, volumes[1] ?? 0);
    });
  };
  const voice = voiceTape();
  const ahead = levelsOf(voice, [0, 0]);
  // It begins and ends with no output at all, so the volumes are 0 before both.
  assert.equal(ahead.at(-1), 0);
  assert.deepEqual(levelsOf(undone(voice), [0, 0]), ahead.slice(3, -1).toReversed());
  // samples_back looks at 5 samples for the one it needs, not at more.
  assert.ok([...voice].every((_, index) => index < 5 || new Set(voice.subarray(index - 5, index + 1).map((byte) => byte >> 7)).size === 2));
});

test('where the picture of the cross breaks up, noise takes the voice of the melody', () => {
  // The mixer: tone and noise of voice B are bits 1 and 4, and 0 is on.
  const isCrackle = (frame: number): boolean => ((dubstep.frames[frame]?.registers[7] ?? 0) & 0b010010) === 0b000010;
  const broken = breaks.map(({ picture }) => solidBegins + picture);
  assert.ok(broken.every(isCrackle));
  assert.equal(dubstep.frames.filter((_, frame) => isCrackle(frame)).length, broken.length);
  // Loudest where nothing is left of the picture.
  const volumes = (isLost: boolean): readonly number[] =>
    breaks.filter(({ snow }) => (snow !== 0) === isLost)
      .map(({ picture }) => dubstep.frames[solidBegins + picture]?.registers[9] ?? 0);
  assert.ok(volumes(true).every((volume) => volume === 15));
  assert.ok(volumes(false).every((volume) => volume > 0 && volume < 15));
});
