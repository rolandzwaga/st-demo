/**
 * An original dubstep track for the YM2149: F minor, 140.6 beats a minute, drums in
 * half time, 48 bars, 82 seconds. docs/sound.md says how the sounds are made. Pure.
 */

import type { SoundFrame, Tune } from './tune.ts';
import { envelope, envelopePeriod, mix, shapes, silent } from './voices.ts';
import type { Shared, Voice } from './voices.ts';

// Time. A sixteenth note is 5 1/3 frames, so three bars are 256 whole frames.
const stepFrames = 16 / 3;
const stepsPerBeat = 4;
const stepsPerBar = 16;

export const frameOfBar = (bar: number): number => Math.ceil(bar * stepsPerBar * stepFrames);
const frameOfStep = (step: number): number => Math.ceil(step * stepFrames);

/** Where a frame is in the music. */
type Moment = {
  readonly frame: number;
  readonly bar: number;
  /** In its bar. */
  readonly step: number;
  readonly beat: number;
  /** Frames since the step and since the beat began. */
  readonly sinceStep: number;
  readonly sinceBeat: number;
};

const momentAt = (frame: number): Moment => {
  const steps = Math.floor(frame / stepFrames);
  const beats = Math.floor(steps / stepsPerBeat);
  return {
    frame,
    bar: Math.floor(steps / stepsPerBar),
    step: steps % stepsPerBar,
    beat: beats % 4,
    sinceStep: frame - frameOfStep(steps),
    sinceBeat: frame - frameOfStep(beats * stepsPerBeat),
  };
};

// Pitch, in semitones above F1, the lowest note of the bass.
const f1 = 43.654;
const pitch = (semitones: number): number => f1 * 2 ** (semitones / 12);
const octave = 12;

const chords = {
  f: { root: 0, notes: [0, 3, 7] },
  db: { root: -4, notes: [-4, 0, 3] },
  ab: { root: 3, notes: [3, 7, 10] },
  eb: { root: -2, notes: [-2, 2, 5] },
} as const;
type Chord = keyof typeof chords;

/** One beat of the wobble bass: how often it opens and closes, or a scream, or a rest. */
type Wobble = 1 | 2 | 3 | 4 | 'scream' | 'rest';

type Section = 'intro' | 'build' | 'drop' | 'break';

type Bar = {
  readonly section: Section;
  readonly chord: Chord;
  /** 16 steps: k kick, s snare, h hi-hat, o open hi-hat, r roll, . nothing. */
  readonly drums: string;
  readonly wobble?: readonly [Wobble, Wobble, Wobble, Wobble];
  /** The drop's second time round: noise at the top of every wobble. */
  readonly growl?: boolean;
};

const bar = (section: Section, chord: Chord, drums: string): Bar => ({ section, chord, drums });
const drop = (
  chord: Chord,
  drums: string,
  wobble: readonly [Wobble, Wobble, Wobble, Wobble],
  growl = false,
): Bar => ({ section: 'drop', chord, drums, wobble, growl });

const quiet = '................';
const hats = '....h.......h...';
const sparse = 'k...h.....h.h...';
const steady = 'k.h.h.h.s.h.h.h.';
const busy = 'k.h.h.k.s.h.h.o.';
const pushed = 'k.hhk.h.s.hhk.h.';
const fill = 'k.h.h.k.s.h.s.ss';

const verse: readonly Bar[] = [
  drop('f', steady, [1, 1, 3, 3]),
  drop('f', busy, [2, 2, 4, 'scream']),
  drop('ab', steady, [1, 2, 3, 3]),
  drop('eb', busy, [4, 4, 2, 'rest']),
];
const answer: readonly Bar[] = [
  drop('f', steady, [1, 3, 3, 'scream']),
  drop('f', pushed, [2, 4, 2, 4]),
  drop('db', steady, [1, 1, 3, 4]),
  drop('eb', fill, [3, 'rest', 4, 'scream']),
];
const growling = (bars: readonly Bar[]): readonly Bar[] =>
  bars.map((each) => ({ ...each, growl: true }));

const bars: readonly Bar[] = [
  ...(['f', 'db', 'ab', 'eb'] as const).flatMap((chord, index) => [
    bar('intro', chord, index < 1 ? quiet : index < 2 ? hats : sparse),
    bar('intro', chord, index < 1 ? hats : index < 2 ? hats : sparse),
  ]),
  bar('build', 'f', 'r...r...r...r...'),
  bar('build', 'db', 'r...r...r...r...'),
  bar('build', 'ab', 'r.r.r.r.r.r.r.r.'),
  bar('build', 'eb', 'rrrrrrrr........'),
  ...verse,
  ...answer,
  ...growling(verse),
  ...growling(answer),
  bar('break', 'f', sparse),
  bar('break', 'db', hats),
  bar('break', 'ab', sparse),
  bar('break', 'eb', hats),
  bar('break', 'f', sparse),
  bar('break', 'db', sparse),
  bar('build', 'ab', 'r.r.r.r.r.r.r.r.'),
  bar('build', 'eb', 'rrrrrrrr........'),
  ...growling(verse),
  ...answer,
  ...growling(answer),
];

const lastStep = stepsPerBar * bars.length;
const drumAt = (step: number): string =>
  bars[Math.floor(step / stepsPerBar)]?.drums[step % stepsPerBar] ?? '.';

type Sound = { readonly voice: Voice; readonly noisePeriod?: number };

/** Drums as functions of their age in frames; undefined when they have died away. */
const drums: Readonly<Record<string, (age: number) => Sound | undefined>> = {
  k: (age) => {
    const tone = [240, 130, 85, 65, 55, 50, 47, 45][age];
    if (tone === undefined) return undefined;
    return {
      voice: { tone, noise: age === 0, volume: 15 - Math.max(0, age - 4) * 2 },
      noisePeriod: 12,
    };
  },
  s: (age) =>
    age < 11
      ? {
          voice: {
            ...(age < 3 ? { tone: 230 - age * 30 } : {}),
            noise: true,
            volume: 15 - Math.floor(age * 1.2),
          },
          noisePeriod: 5 + Math.floor(age / 2),
        }
      : undefined,
  h: (age) => (age < 2 ? { voice: { noise: true, volume: 9 - age * 4 }, noisePeriod: 1 } : undefined),
  o: (age) => (age < 8 ? { voice: { noise: true, volume: 10 - age }, noisePeriod: 1 } : undefined),
  r: (age) =>
    age < 5
      ? { voice: { tone: 260 - age * 25, noise: true, volume: 13 - age * 2 }, noisePeriod: 7 }
      : undefined,
};

const drumSound = ({ frame }: Moment): Sound | undefined => {
  const now = Math.floor(frame / stepFrames);
  // The longest drum lasts less than three steps.
  const hit = [now, now - 1, now - 2].find((step) => step >= 0 && drumAt(step) !== '.');
  return hit === undefined ? undefined : drums[drumAt(hit)]?.(frame - frameOfStep(hit));
};

const kicksWithin = (frame: number, frames: number): boolean => {
  const now = Math.floor(frame / stepFrames);
  return drumAt(now) === 'k' && frame - frameOfStep(now) < frames;
};

/** Bass: the envelope as a triangle wave. It makes way for the kick. */
const bass = (moment: Moment, semitones: number): { voice: Voice; shared: Shared } => ({
  voice: kicksWithin(moment.frame, 3) ? silent : { volume: envelope },
  shared: { envelopePeriod: envelopePeriod(2 * pitch(semitones)) },
});

/** Overtone the wobble reaches when it is open. */
const openOvertone = 16;

/**
 * The wobble: a square wave that climbs through the overtones of the bass and back,
 * getting louder and softer, where a synthesiser would open and close a filter.
 */
const wobbleVoice = (moment: Moment, semitones: number, wobble: Wobble, growl: boolean): Voice => {
  const beatFrames = stepsPerBeat * stepFrames;
  if (wobble === 'rest') return silent;
  if (wobble === 'scream') {
    const age = moment.sinceBeat / beatFrames;
    return {
      tone: pitch(semitones) * Math.max(6, Math.round(40 * (1 - age))),
      noise: moment.sinceBeat < 3,
      volume: Math.max(0, Math.round(14 - 6 * age)),
    };
  }
  const open = 0.5 - 0.5 * Math.cos((2 * Math.PI * wobble * moment.sinceBeat) / beatFrames);
  return {
    tone: pitch(semitones) * Math.round(1 + (openOvertone - 1) * open),
    noise: growl && open > 0.8,
    volume: Math.round(15 * open),
  };
};

/** A plucked arpeggio in sixteenths, an octave higher in every other group of three. */
const pluck = ({ step, sinceStep }: Moment, chord: Chord, loudest: number, up: number): Voice => {
  const { notes } = chords[chord];
  const note = notes[step % notes.length] ?? 0;
  const high = Math.floor(step / notes.length) % 2 === 1 ? octave : 0;
  return {
    tone: pitch(note + 3 * octave + high + up),
    volume: Math.max(0, loudest - sinceStep * 2),
  };
};

/** A slow melody for the quiet parts, two notes per bar. */
const melody: readonly number[] = [12, 15, 12, 7, 8, 12, 15, 19, 15, 14, 10, 7, 10, 14, 17, 14];

const melodyVoice = ({ bar: index, step, frame }: Moment): Voice => {
  const half = Math.floor(step / 8);
  const note = melody[(index * 2 + half) % melody.length] ?? 0;
  const age = frame - frameOfStep(index * stepsPerBar + half * 8);
  const vibrato = age < 12 ? 0 : 0.2 * Math.sin((age - 12) * 0.6);
  return {
    tone: pitch(note + 3 * octave + vibrato),
    volume: Math.max(5, 12 - Math.floor(age / 6)),
  };
};

type Layers = { readonly voices: readonly [Voice, Voice, Voice]; readonly shared: Shared };

const layersAt = (moment: Moment, now: Bar): Layers => {
  const { root } = chords[now.chord];
  const drum = drumSound(moment);
  const sub = bass(moment, root);
  const third = (otherwise: Voice): Voice => drum?.voice ?? otherwise;
  const shared: Shared = { ...sub.shared, noisePeriod: drum?.noisePeriod ?? 3 };
  switch (now.section) {
    case 'intro':
      return {
        voices: [
          moment.bar < 4 ? silent : sub.voice,
          moment.bar < 2 ? pluck(moment, now.chord, 12, 0) : melodyVoice(moment),
          third(moment.bar < 2 ? silent : pluck(moment, now.chord, 9, 0)),
        ],
        shared,
      };
    case 'break':
      return {
        voices: [sub.voice, melodyVoice(moment), third(pluck(moment, now.chord, 9, 0))],
        shared,
      };
    case 'build': {
      // The last half bar before a drop is silent.
      const isLast = bars[moment.bar + 1]?.section === 'drop';
      if (isLast && moment.step >= 8) return { voices: [silent, silent, silent], shared };
      const firstBar = bars.findLastIndex(
        ({ section }, index) => index < moment.bar && section !== 'build',
      );
      const rise = moment.frame - frameOfBar(firstBar + 1);
      return {
        voices: [
          { tone: pitch(2 * octave + rise / 12), volume: Math.min(12, 6 + Math.floor(rise / 40)) },
          pluck(moment, now.chord, 12, isLast ? octave : 0),
          third(silent),
        ],
        shared,
      };
    }
    case 'drop': {
      const wobble = now.wobble?.[moment.beat] ?? 'rest';
      return {
        voices: [
          wobble === 'rest' && moment.sinceBeat > 6 ? silent : sub.voice,
          wobbleVoice(moment, root, wobble, now.growl === true),
          third(silent),
        ],
        shared,
      };
    }
  }
};

const usesEnvelope = ({ voices }: Layers): boolean =>
  voices.some(({ volume }) => volume === envelope);

const soundFrames = (): readonly SoundFrame[] => {
  const layers = Array.from({ length: frameOfBar(bars.length) }, (_, frame) => {
    const moment = momentAt(frame);
    const now = bars[moment.bar];
    if (now === undefined) throw new Error(`no bar ${moment.bar}`);
    return layersAt(moment, now);
  });
  // Starting the envelope clicks, so it is done only where it was not in use.
  return layers.map((now, frame) => {
    const before = layers[frame - 1];
    const starts = usesEnvelope(now) && (before === undefined || !usesEnvelope(before));
    return mix(now.voices, { ...now.shared, ...(starts ? { shape: shapes.triangle } : {}) });
  });
};

export const dubstep: Tune = {
  frames: soundFrames(),
  loop: 0,
  // Kicks and snares on the beat, not the rolls: effects may flash on these, and
  // must not do so more than three times a second.
  beats: Array.from({ length: lastStep / stepsPerBeat }, (_, beat) => beat * stepsPerBeat)
    .filter((step) => 'ks'.includes(drumAt(step)))
    .map(frameOfStep),
};
