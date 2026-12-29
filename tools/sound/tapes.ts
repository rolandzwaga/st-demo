/**
 * The sampled sounds of the track: the wobbling bass, a growl, a kick and a snare. Worked out
 * here, one sample for each line of the screen. docs/sound.md has the reasons. Pure.
 *
 * All of it is one long tape. In every frame the ST plays the next 313 samples from the place the
 * tune gives it. A bass note is on it as one whole wobble: 16 states, each exactly one wave of
 * the note long. So a frame can go on in any state, at the place in the wave where the last one
 * ended, and the wave never breaks.
 */

import { toWrites } from './levels.ts';

/** One per line of the screen, 50 Hz. */
export const samplesPerFrame = 313;
/** The CPU's clock over the cycles of a line. */
export const sampleRate = 8_021_248 / 512;

/** The lowest notes of the chords, in semitones above F1. */
export const bassNotes = [0, -4, 3, -2] as const;
export type BassNote = (typeof bassNotes)[number];
export const wobbleStates = 16;

/** The bass has two sounds. */
export type Timbre = 'wobble' | 'growl';
const timbres: readonly Timbre[] = ['wobble', 'growl'];

const f1 = 43.654;
/** Samples of one wave of a note: a whole number, so the pitch is up to 2 cents off. */
export const waveLength = (note: BassNote): number =>
  Math.round(sampleRate / (f1 * 2 ** (note / 12)));

/** The frames a drum has on the tape. Then the bass comes back in. */
export const drumFrames = { kick: 8, snare: 8 } as const;
export type Drum = keyof typeof drumFrames;

const sine = (turns: number): number => Math.sin(2 * Math.PI * turns);

/** Noise that is the same in every build. */
const noise = (length: number): Float64Array => {
  let seed = 0x1234567;
  return Float64Array.from({ length }, () => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return seed / 0x3fffffff - 1;
  });
};

/** A sawtooth without the steps that would alias: rounded over the samples around its jump. */
const saw = (turns: number, perSample: number): number => {
  const at = turns - Math.floor(turns);
  const rounded = at < perSample
    ? -((1 - at / perSample) ** 2)
    : at > 1 - perSample ? (1 - (1 - at) / perSample) ** 2 : 0;
  return 2 * at - 1 - rounded;
};

/** A filter that lets the deep part through, 24 dB per octave, and rings where it begins to cut. */
const ladder = () => {
  const poles = new Float64Array(4);
  return (input: number, cutoff: number, ring: number): number => {
    const step = 1 - Math.exp((-2 * Math.PI * Math.min(cutoff, 6500)) / sampleRate);
    let signal = Math.tanh(input - ring * (poles[3] ?? 0));
    poles.forEach((pole, index) => {
      signal = pole + step * (signal - pole);
      poles[index] = signal;
    });
    return signal;
  };
};

/** A filter that lets one region through: a vowel is two of them. */
const resonance = () => {
  let [low, band] = [0, 0];
  return (input: number, frequency: number, width: number): number => {
    const step = 2 * Math.sin((Math.PI * Math.min(frequency, 2500)) / sampleRate);
    low += step * band;
    band += step * (input - low - width * band);
    return band;
  };
};

/**
 * One whole wobble of a note. The filters have to know what came before, so it goes round twice
 * and the second time is taken.
 */
const bassSound = (note: BassNote, timbre: Timbre): Float64Array => {
  const wave = waveLength(note);
  const round = wave * wobbleStates;
  const [filter, vowel1, vowel2] = [ladder(), resonance(), resonance()];
  const sound = Float64Array.from({ length: 2 * round }, (_, index) => {
    const turns = index / wave;
    // How far the filter is open.
    const open = 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / round);
    // The second sawtooth gains one turn per wobble on the first: they drift apart, and the round closes.
    const drift = (index / round) * 1;
    const sub = 0.5 * sine(turns);
    if (timbre === 'wobble') {
      const saws = 0.5 * saw(turns, 1 / wave) + 0.5 * saw(turns + drift, 1 / wave)
        + 0.35 * saw(2 * turns + drift, 2 / wave);
      const filtered = filter(1.6 * saws, 90 * (4200 / 90) ** open, 2.4);
      return Math.tanh(2.4 * filtered) * (0.55 + 0.45 * open) + sub;
    }
    // A wave bent by another one three times as fast, more so the wider it is open, and a mouth
    // that opens from "o" to "a".
    const bent = sine(turns + (0.15 + 0.7 * open) * sine(3 * turns + drift));
    const rough = Math.tanh(3 * (bent + 0.6 * saw(turns + drift, 1 / wave)));
    const mouth = 1.3 * vowel1(rough, 300 + 550 * open, 0.35) + 0.9 * vowel2(rough, 750 + 1500 * open ** 2, 0.25);
    return Math.tanh(1.5 * mouth) * (0.5 + 0.5 * open) + sub;
  });
  return sound.slice(round);
};

const drumSound = (drum: Drum): Float64Array => {
  const length = drumFrames[drum] * samplesPerFrame;
  const hiss = noise(length);
  return Float64Array.from({ length }, (_, index) => {
    const time = index / sampleRate;
    // Down to nothing in the last frame, where the bass takes over.
    const end = Math.min(1, (length - index) / samplesPerFrame);
    const now = hiss[index] ?? 0;
    if (drum === 'kick') {
      const body = sine(46 * time + (190 / 32) * (1 - Math.exp(-32 * time)));
      return end * (1.5 * body * Math.exp(-9 * time) + (time < 0.004 ? 0.6 * now : 0));
    }
    const sharp = now - (hiss[index - 1] ?? 0);
    return end * (
      0.75 * sharp * Math.exp(-14 * time)
      + 0.85 * (sine(188 * time) + 0.6 * sine(330 * time)) * Math.exp(-20 * time)
    );
  });
};

/** Louder, and rounded where it would leave the range. */
const finished = (sound: Float64Array, gain: number): Float64Array =>
  sound.map((sample) => Math.tanh(gain * sample));

type Piece = { readonly name: string; readonly sound: Float64Array };

/** As low as the output goes: both volumes at 0, as they are where no samples are played. */
const lowest = -2;

const bassPiece = (note: BassNote, timbre: Timbre): Piece => {
  const sound = finished(bassSound(note, timbre), 1.35);
  // A frame that begins in the last wave goes on in the first ones.
  return {
    name: `${timbre} ${note}`,
    sound: Float64Array.from([...sound, ...sound.subarray(0, samplesPerFrame)]),
  };
};

const pieces: readonly Piece[] = [
  // The first one: samples.s plays it when the tune has no samples.
  { name: 'nothing', sound: new Float64Array(samplesPerFrame).fill(lowest) },
  { name: 'silence', sound: new Float64Array(samplesPerFrame) },
  { name: 'kick', sound: finished(drumSound('kick'), 1.5) },
  { name: 'snare', sound: finished(drumSound('snare'), 1.5) },
  ...timbres.flatMap((timbre) => bassNotes.map((note) => bassPiece(note, timbre))),
];

const starts: ReadonlyMap<string, number> = new Map(
  pieces.map(({ name }, index) => [
    name,
    pieces.slice(0, index).reduce((sum, { sound }) => sum + sound.length, 0),
  ]),
);
const startOf = (name: string): number => {
  const start = starts.get(name);
  if (start === undefined) throw new Error(`nothing called ${name} is on the tape`);
  return start;
};

/** Samples on the tape. samples_expand takes four at a time. */
export const tapeLength = Math.ceil(pieces.reduce((sum, { sound }) => sum + sound.length, 0) / 4) * 4;

/** Where a frame begins on the tape. Silence between sounds is not as low as the output goes. */
export const silenceAt = startOf('silence');
export const drumAt = (drum: Drum, frame: number): number => startOf(drum) + frame * samplesPerFrame;
export const bassAt = (timbre: Timbre, note: BassNote, state: number, intoWave: number): number =>
  startOf(`${timbre} ${note}`) + state * waveLength(note) + intoWave;

/** The whole tape as it was meant, -1 to 1, but for the first frame: for tests and for listening. */
export const tapeSound = (): Float64Array =>
  Float64Array.from(pieces.flatMap(({ sound }) => [...sound]));

/** For the payload: a byte per sample, the voice in bit 7 and the volume in bits 0 to 3. */
export const tape = (): Buffer =>
  Buffer.concat(
    pieces.map(({ sound }) =>
      Buffer.from(toWrites(sound).map(({ voice, volume }) => (voice << 7) | volume))),
    tapeLength,
  );
