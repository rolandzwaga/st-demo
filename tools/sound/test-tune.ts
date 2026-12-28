/**
 * Two pieces of sound made for testing: one that tries out what the chip can do,
 * and a tune to run the effects to. Both were written for this project. Pure.
 */

import { tonePeriod } from './tune.ts';
import type { SoundFrame, Tune } from './tune.ts';

type Voice = {
  /** Hz; undefined for no tone. */
  readonly tone?: number;
  readonly noise?: boolean;
  /** 0 to 15, or 16 for the envelope. */
  readonly volume: number;
};

const silent: Voice = { volume: 0 };

type Shared = {
  readonly noisePeriod?: number;
  readonly envelopePeriod?: number;
  readonly shape?: number;
};

const mix = (voices: readonly [Voice, Voice, Voice], shared: Shared = {}): SoundFrame => {
  const envelope = shared.envelopePeriod ?? 0;
  const periods = voices.map(({ tone }) => (tone === undefined ? 0 : tonePeriod(tone)));
  // A 0 in the mixer lets a sound through: tones in bits 0 to 2, noise in 3 to 5.
  const mixer = voices.reduce(
    (bits, { tone, noise }, voice) =>
      bits | (tone === undefined ? 1 << voice : 0) | (noise === true ? 0 : 8 << voice),
    0,
  );
  return {
    registers: [
      ...periods.flatMap((period) => [period & 0xff, period >> 8]),
      shared.noisePeriod ?? 0,
      mixer,
      ...voices.map(({ volume }) => volume),
      envelope & 0xff,
      envelope >> 8,
    ],
    ...(shared.shape === undefined ? {} : { shape: shared.shape }),
  };
};

/** The register test: each step sounds this long. */
export const stepFrames = 50;

export const testTones = [1000, 500, 250] as const;

/** One decay of the envelope over the whole step: 256 x period / clock seconds. */
const decayPeriod = Math.round(2_000_000 / 256);

const steps: readonly ((frame: number) => SoundFrame)[] = [
  () => mix([{ tone: testTones[0], volume: 15 }, silent, silent]),
  () => mix([silent, { tone: testTones[1], volume: 15 }, silent]),
  () => mix([silent, silent, { tone: testTones[2], volume: 15 }]),
  () => mix([{ noise: true, volume: 15 }, silent, silent], { noisePeriod: 8 }),
  // Shape 0 falls once and stays silent. Only the first frame may start it.
  (frame) =>
    mix([silent, { tone: testTones[1], volume: 16 }, silent], {
      envelopePeriod: decayPeriod,
      ...(frame === 0 ? { shape: 0 } : {}),
    }),
  () => mix([silent, silent, silent]),
];

export const registerTest: Tune = {
  frames: steps.flatMap((step) => Array.from({ length: stepFrames }, (_, frame) => step(frame))),
  loop: 0,
  beats: [],
};

// The tune: 16 bars in A minor, 125 beats a minute.

export const rowFrames = 6;
export const beatFrames = 4 * rowFrames;
export const barFrames = 4 * beatFrames;

/** Frequency of a note counted in semitones from A4, 440 Hz. */
const note = (semitones: number): number => 440 * 2 ** (semitones / 12);

/** One chord per bar: the root for the bass, and the notes for the arpeggio. */
const chords = {
  am: { root: -24, notes: [0, 3, 7] },
  f: { root: -28, notes: [-4, 0, 3] },
  c: { root: -21, notes: [-5, 3, 7] },
  g: { root: -26, notes: [-2, 2, 5] },
  dm: { root: -31, notes: [-7, 0, 5] },
  e: { root: -29, notes: [-5, -1, 2] },
} as const;

const progression = [
  ...(['am', 'f', 'c', 'g', 'am', 'f', 'dm', 'e'] as const),
  ...(['f', 'g', 'am', 'am', 'f', 'g', 'e', 'am'] as const),
];

/** One entry per eighth note; undefined holds the note before it. */
const melody: readonly (number | undefined)[] = [
  [12, undefined, undefined, 10, 7, undefined, 3, undefined],
  [8, undefined, undefined, 7, 3, undefined, 0, undefined],
  [7, undefined, undefined, 10, 15, undefined, 14, 10],
  [14, undefined, undefined, 10, 5, undefined, undefined, undefined],
  [12, undefined, undefined, 10, 7, undefined, 3, undefined],
  [8, undefined, 12, undefined, 15, undefined, 12, undefined],
  [17, undefined, 15, undefined, 12, undefined, 8, undefined],
  [11, undefined, undefined, undefined, 14, undefined, 11, undefined],
  [15, undefined, 12, undefined, 8, undefined, 12, undefined],
  [14, undefined, 10, undefined, 5, undefined, 10, undefined],
  [12, undefined, undefined, undefined, 7, 10, 12, 15],
  [12, undefined, undefined, undefined, undefined, undefined, 7, undefined],
  [15, undefined, 17, undefined, 15, undefined, 12, undefined],
  [14, undefined, 15, undefined, 14, undefined, 10, undefined],
  [11, undefined, 14, undefined, 17, undefined, 14, undefined],
  [12, undefined, undefined, undefined, undefined, undefined, undefined, undefined],
].flat();

const eighthFrames = 2 * rowFrames;

const leadAt = (frame: number): Voice => {
  const eighth = Math.floor(frame / eighthFrames);
  const start = melody.slice(0, eighth + 1).findLastIndex((pitch) => pitch !== undefined);
  const pitch = melody[start];
  if (pitch === undefined) return silent;
  const age = frame - start * eighthFrames;
  const vibrato = age < 16 ? 0 : 0.15 * Math.sin((age - 16) * 0.7);
  return { tone: note(pitch + vibrato), volume: Math.max(6, 13 - Math.floor(age / 5)) };
};

const chordAt = (frame: number): (typeof chords)[keyof typeof chords] =>
  chords[progression[Math.floor(frame / barFrames)] ?? 'am'];

const arpeggioAt = (frame: number): Voice => {
  const { notes } = chordAt(frame);
  const age = frame % eighthFrames;
  return {
    tone: note(notes[Math.floor(frame / 2) % notes.length] ?? 0),
    volume: Math.max(4, 10 - Math.floor(age / 2)),
  };
};

/** Bass and drums share a voice: a drum takes it over for a few frames. */
const bassAt = (frame: number): Voice => {
  const age = frame % beatFrames;
  const beat = Math.floor((frame % barFrames) / beatFrames);
  const isSnare = beat % 2 === 1;
  if (!isSnare && age < 5) return { tone: 180 - age * 30, volume: 15 };
  if (isSnare && age < 6) return { tone: 200, noise: true, volume: 15 - 2 * age };
  const half = age % eighthFrames;
  const octave = age >= eighthFrames ? 12 : 0;
  return {
    tone: note(chordAt(frame).root + octave),
    volume: Math.max(8, 14 - Math.floor(half / 2)),
  };
};

const tuneFrames = progression.length * barFrames;

export const testTune: Tune = {
  frames: Array.from({ length: tuneFrames }, (_, frame) =>
    mix([leadAt(frame), arpeggioAt(frame), bassAt(frame)], { noisePeriod: 10 }),
  ),
  loop: 0,
  beats: Array.from({ length: tuneFrames / beatFrames }, (_, beat) => beat * beatFrames),
};
