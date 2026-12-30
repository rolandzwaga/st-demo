/**
 * The sampled sounds of the track: the wobbling bass, a growl, a kick and a snare. Worked out
 * here, one sample for each line of the screen. docs/sound.md has the reasons. Pure.
 *
 * All of it is one long tape. In every frame the ST plays the next 313 samples from the place the
 * tune gives it. A bass note is on it in 11 states, from closed to open, each exactly one wave of
 * the note long. So a frame can go on in any state, at the place in the wave where the last one
 * ended, and the wave never breaks.
 *
 * The voice before the drops is at the end, on its own: see samples_vbl in src/engine/samples.s.
 */

import { bottom, toWrites } from './levels.ts';
import { speech } from './speech.ts';

/** One per line of the screen, 50 Hz. */
export const samplesPerFrame = 313;
/** The CPU's clock over the cycles of a line. */
export const sampleRate = 8_021_248 / 512;

/** The lowest notes of the chords, in semitones above F1. */
export const bassNotes = [0, -4, 3, -2] as const;
export type BassNote = (typeof bassNotes)[number];
/** From closed to open. The way back is the same. */
export const bassStates = 11;

/** The bass has two sounds. */
export type Timbre = 'wobble' | 'growl';
const timbres: readonly Timbre[] = ['wobble', 'growl'];

const f1 = 43.654;
/** Samples of one wave of a note: a whole number, so the pitch is up to 2 cents off. */
export const waveLength = (note: BassNote): number =>
  Math.round(sampleRate / (f1 * 2 ** (note / 12)));

/** The frames a drum has on the tape. Then the bass comes back in. */
export const drumFrames = { kick: 9, snare: 12 } as const;
export type Drum = keyof typeof drumFrames;

export const voiceFrames = 60;

const sine = (turns: number): number => Math.sin(2 * Math.PI * turns);

/** Noise that is the same in every build. */
const noise = (length: number): Float64Array => {
  let seed = 0x1234567;
  return Float64Array.from({ length }, () => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return seed / 0x3fffffff - 1;
  });
};

/**
 * How much a filter lets through of a frequency: 24 dB per octave less above `cutoff`, and more
 * than all of it right there, the wider `ring` is.
 */
const lowPass = (frequency: number, cutoff: number, ring: number): number => {
  const ratio = frequency / cutoff;
  return 1 / ((1 - ratio ** 2) ** 2 + (ratio / ring) ** 2);
};

/** How much of a frequency a mouth lets through that is open for the ones around `centre`. */
const formant = (frequency: number, centre: number, width: number): number =>
  1 / (1 + ((frequency - centre) / width) ** 2);

/** How loud the overtones of a bass are, by frequency, when it is this far open: 0 to 1. */
const overtones: Readonly<Record<Timbre, (open: number) => (frequency: number, number: number) => number>> = {
  // A sawtooth through a filter that opens.
  wobble: (open) => (frequency, number) =>
    (1.15 / number ** 0.5) * lowPass(frequency, 95 * (2200 / 95) ** open, 1.7),
  // A harder wave through a mouth that goes from "o" to "a".
  growl: (open) => (frequency, number) =>
    (3.4 / number ** 0.5) * (
      0.8 * formant(frequency, 260 + 560 * open, 110)
      + (0.15 + 0.6 * open) * formant(frequency, 700 + 1500 * open, 220)
    ),
};

/** The overtones above this would only be noise. The first one is not from here: see `deep`. */
const highest = 5000;

/**
 * All states of a note, as sums of sines. Their phases never change, only how loud they
 * are. So any two states that are not too far apart fit together, wherever in the wave. A filter
 * would shift the phases as it opens, and every jump from one state to the next would click.
 */
const bassSound = (note: BassNote, timbre: Timbre): Float64Array => {
  const wave = waveLength(note);
  const sines = Float64Array.from({ length: wave }, (_, index) => sine(index / wave));
  const numbers = Array.from({ length: Math.floor((highest * wave) / sampleRate) }, (_, index) => index + 1)
    .slice(1);
  return Float64Array.from({ length: wave * bassStates }, (_, index) => {
    // How far it is open.
    const open = Math.floor(index / wave) / (bassStates - 1);
    const loudness = overtones[timbre](open);
    const above = numbers.reduce(
      (sum, number) => sum + loudness((number * sampleRate) / wave, number) * (sines[(index * number) % wave] ?? 0),
      0,
    );
    // The deep part always stays. Small loudspeakers have only its overtone.
    const deep = 0.46 * (sines[index % wave] ?? 0) + 0.12 * (sines[(2 * index) % wave] ?? 0);
    return (0.4 + 0.35 * open) * Math.tanh(above) + deep;
  });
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
      // A blow that falls into the body, and stays at full height for half of its time.
      const body = sine(48 * time + (300 / 42) * (1 - Math.exp(-42 * time)));
      const click = time < 0.006 ? 0.8 * now * (1 - time / 0.006) : 0;
      return end * (3.2 * body * Math.exp(-11 * time) + click);
    }
    const sharp = now - 0.6 * (hiss[index - 1] ?? 0);
    // The skin falls a little in pitch, too.
    const skin = sine(185 * time + 1.6 * (1 - Math.exp(-60 * time)));
    return end * (
      1.5 * skin * Math.exp(-17 * time)
      + 1.5 * sharp * (0.35 * Math.exp(-45 * time) + 0.65 * Math.exp(-10 * time))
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
  const sound = finished(bassSound(note, timbre), 1.12);
  // A frame that begins in the last wave goes on in the same one.
  const last = (bassStates - 1) * waveLength(note);
  return {
    name: `${timbre} ${note}`,
    sound: Float64Array.from([...sound, ...sound.subarray(last, last + samplesPerFrame)]),
  };
};

const pieces: readonly Piece[] = [
  // The first one: samples.s plays it when the tune has no samples.
  { name: 'nothing', sound: new Float64Array(samplesPerFrame).fill(lowest) },
  { name: 'silence', sound: new Float64Array(samplesPerFrame) },
  { name: 'kick', sound: finished(drumSound('kick'), 1.6) },
  { name: 'snare', sound: finished(drumSound('snare'), 3.2) },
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

/** In front of the voice both volumes are 0: that is what `undone` finds there in the end. */
const beforeVoice = Buffer.from([0x80, 0, 0x80, 0]);

/** The voice comes behind all that, out of reach of the effects. */
export const voiceAt = (frame: number): number => tapeLength + beforeVoice.length + frame * samplesPerFrame;
/** The same from its end to its beginning: the place behind the first sample to be undone. */
export const voiceBackAt = (frame: number): number => voiceAt(voiceFrames - frame);

/** It begins and ends where the output is when nobody plays samples, so that it does not click. */
const voiceSound = (): Float64Array => {
  const length = voiceFrames * samplesPerFrame;
  const ramp = 200;
  return speech(sampleRate, length, noise(length)).map((sample, index) => {
    const part = Math.min(1, index / ramp, (length - 1 - index) / ramp);
    return Math.tanh(2.5 * sample) * part + (1 - part) * bottom;
  });
};

/** The whole tape as it was meant, -1 to 1, but for the first frame: for tests and for listening. */
export const tapeSound = (): Float64Array =>
  Float64Array.from(pieces.flatMap(({ sound }) => [...sound]));

/** For the payload: a byte per sample, the voice in bit 7 and the volume in bits 0 to 3. */
const bytesOf = (sound: Float64Array): Buffer =>
  Buffer.from(toWrites(sound).map(({ voice, volume }) => (voice << 7) | volume));

export const tape = (): Buffer => Buffer.concat(pieces.map(({ sound }) => bytesOf(sound)), tapeLength);
export const voiceTape = (): Buffer => Buffer.concat([beforeVoice, bytesOf(voiceSound())]);

/**
 * The same sound backwards, byte by byte as samples_back in src/engine/samples.s writes it, from the
 * last sample to the first one of the voice. Each sample sets only one of the two volumes, so in the
 * other order they do not add up to the sound. Instead each is undone: its volume becomes what it was before.
 */
export const undone = (voice: Buffer): Buffer =>
  Buffer.from(
    Array.from({ length: voice.length - beforeVoice.length }, (_, index) => {
      const at = voice.length - 1 - index;
      const which = (voice[at] ?? 0) >> 7;
      return voice.subarray(0, at).findLast((byte) => byte >> 7 === which) ?? 0;
    }),
  );
