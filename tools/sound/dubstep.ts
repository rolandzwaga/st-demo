/**
 * An original dubstep track for the YM2149: F minor, 140.6 beats a minute, drums in
 * half time, 93 bars, 159 seconds. docs/sound.md says how the sounds are made. Pure.
 */

import { breaks, chance, solidBegins } from '../graphics/vectors.ts';
import {
  bassAt, bassStates, drumAt as drumOnTape, drumFrames, samplesPerFrame, silenceAt, tapeSound, voiceAt,
  voiceBackAt, voiceFrames, waveLength,
} from './tapes.ts';
import type { BassNote, Drum, Timbre } from './tapes.ts';
import type { SoundFrame, Tune } from './tune.ts';
import { envelope, envelopeFrequency, envelopePeriod, mix, shapes, silent } from './voices.ts';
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
  f: { root: 0, notes: [0, 3, 7, 10] },
  db: { root: -4, notes: [-4, 0, 3, 7] },
  ab: { root: 3, notes: [3, 7, 10, 14] },
  eb: { root: -2, notes: [-2, 2, 5, 8] },
} as const;
type Chord = keyof typeof chords;

/** One beat of the wobble bass: how often it opens and closes, or a scream, or a rest. */
type Wobble = 1 | 2 | 3 | 4 | 'scream' | 'rest';

type Section = 'intro' | 'build' | 'drop' | 'break' | 'finale' | 'fall' | 'heart';

type Bar = {
  readonly section: Section;
  readonly chord: Chord;
  /** 16 steps: k kick, s snare, h hi-hat, o open hi-hat, r roll, b and d the two sounds of a heart, . nothing. */
  readonly drums: string;
  readonly wobble?: readonly [Wobble, Wobble, Wobble, Wobble];
  /** The drop's second time round: the other sound of the bass. */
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
const heart = 'b..d....b..d....';
const afraid = 'b.d.b.d.b.d.b.d.';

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
  bar('build', 'eb', 'rrrr............'),
  ...verse,
  ...answer,
  ...growling(verse),
  ...growling(answer),
  bar('break', 'f', sparse),
  bar('break', 'db', hats),
  bar('break', 'ab', sparse),
  bar('break', 'eb', hats),
  bar('break', 'f', sparse),
  bar('break', 'db', hats),
  bar('break', 'ab', sparse),
  bar('break', 'eb', hats),
  bar('break', 'f', sparse),
  bar('break', 'db', sparse),
  bar('break', 'ab', sparse),
  bar('break', 'eb', sparse),
  // The cross in the stars has grown, and then it is there, solid, with the drums.
  bar('build', 'ab', 'r.r.r.r.r.r.r.r.'),
  bar('build', 'eb', 'r.r.r.r.rrrrrrrr'),
  bar('break', 'f', steady),
  bar('break', 'db', busy),
  bar('break', 'ab', steady),
  bar('break', 'eb', fill),
  bar('build', 'ab', 'r.r.r.r.r.r.r.r.'),
  bar('build', 'eb', 'rrrr............'),
  ...growling(verse),
  ...answer,
  ...growling(answer),
  // The endless pentagram, and from the finale on the crosses (tools/graphics/legion.ts).
  bar('break', 'f', sparse),
  bar('break', 'db', steady),
  bar('break', 'ab', steady),
  bar('break', 'eb', busy),
  bar('break', 'f', steady),
  bar('break', 'db', fill),
  bar('break', 'ab', hats),
  bar('build', 'eb', 'r.r.r.r.rrrrrrrr'),
  bar('finale', 'f', busy),
  bar('finale', 'db', pushed),
  bar('finale', 'ab', steady),
  bar('finale', 'eb', busy),
  bar('finale', 'f', pushed),
  bar('finale', 'db', busy),
  bar('finale', 'eb', fill),
  // The crosses burn, and less and less is left of the music.
  bar('break', 'f', sparse),
  bar('break', 'db', hats),
  bar('fall', 'f', quiet),
  // The face in the dark (tools/graphics/face.ts): a heart, which beats faster when the eyes are open. Then nothing.
  ...Array.from({ length: 7 }, () => bar('heart', 'f', heart)),
  ...Array.from({ length: 4 }, () => bar('heart', 'f', afraid)),
  ...Array.from({ length: 4 }, () => bar('heart', 'f', quiet)),
];

const lastStep = stepsPerBar * bars.length;
const drumAt = (step: number): string =>
  bars[Math.floor(step / stepsPerBar)]?.drums[step % stepsPerBar] ?? '.';

type Sound = { readonly voice: Voice; readonly noisePeriod?: number };

/** One of the two sounds of a heart: no noise, only a tone that falls. */
const thump = (tones: readonly number[], volumes: readonly number[], age: number): Sound | undefined => {
  const [tone, volume] = [tones[age], volumes[age]];
  return tone === undefined || volume === undefined ? undefined : { voice: { tone, volume } };
};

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
  b: (age) => thump([88, 70, 60, 54, 50, 47, 45, 43, 42, 41], [15, 15, 15, 15, 14, 13, 12, 10, 8, 5], age),
  d: (age) => thump([104, 82, 69, 61, 56, 53, 51], [13, 13, 12, 11, 9, 7, 4], age),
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

/** What the bass of the quiet parts does in a bar: 0 its note, + an octave higher, . goes on. */
const bassLines = {
  intro: '0...............',
  break: '0.....0.+..0..+.',
  fill: '0..0..+.0..0+.0.',
} as const;

/**
 * Bass of the quiet parts: the envelope as a triangle wave, which a tone cuts off half of the
 * time. The tone is a little higher, so it cuts another half all the time, and the sound turns
 * slowly from dull to sharp and back, about once per bar. It makes way for the kick, and stops
 * for a frame before each new note.
 */
const bass = (moment: Moment, root: number, line: string): { voice: Voice; shared: Shared } => {
  const before = line.slice(0, moment.step + 1);
  const isHigh = before.lastIndexOf('+') > before.lastIndexOf('0');
  const next = momentAt(moment.frame + 1);
  const ends = next.step !== moment.step && line[next.step] !== '.';
  const period = envelopePeriod(2 * pitch(root + (isHigh ? octave : 0)));
  return {
    voice: ends || kicksWithin(moment.frame, 3)
      ? silent
      : { tone: envelopeFrequency(period) / 2 + 0.6, volume: envelope },
    shared: { envelopePeriod: period },
  };
};

/**
 * Where the demo goes from one part to the next one during the first drop, and nobody plays the
 * samples: from the frame in which the display goes black until the next part is there. The
 * lengths of the parts are in src/demo/main.s. A test of the demo compares the two.
 */
export const withoutSamples = [
  { from: 1656, to: frameOfBar(20) },
  { from: 2352, to: frameOfBar(28) },
] as const;

/** What the tape plays: a place on it for each frame, and how far the bass is open. */
type OnTape = NonNullable<SoundFrame['samples']> & { readonly bass?: BassPlace };
/** A place in the wave of a bass note, in one of its states. */
type BassPlace = {
  readonly timbre: Timbre;
  readonly note: BassNote;
  readonly state: number;
  readonly into: number;
};

const sampledDrums: Readonly<Record<string, Drum>> = { k: 'kick', s: 'snare' };

/** How much of its round the wobble has done, 0 to 1: closed, open in the middle, closed again. */
const roundOf = ({ sinceBeat }: Moment, wobble: Exclude<Wobble, 'rest'>): number => {
  const beat = sinceBeat / (stepsPerBeat * stepFrames);
  // A scream begins wide open and only closes.
  return wobble === 'scream' ? 0.5 + beat / 2 : (wobble * beat) % 1;
};

/** Frames after a drum in which the bass opens again, so that there is room around the hit. */
const recovery = 5;

/** The same side of the round, but nearer to where it is closed: 0 is closed, 1 as it was. */
const held = (round: number, part: number): number =>
  round < 0.5 ? round * part : 1 - (1 - round) * part;

/**
 * Bass and drums of the drops, from the tape. Only one of them at a time: a drum takes the
 * bass away while it sounds, which is what a studio does to make it hit.
 */
const tapeAt = (moment: Moment, now: Bar): OnTape => {
  const { root } = chords[now.chord];
  const wobble = now.wobble?.[moment.beat] ?? 'rest';
  const step = Math.floor(moment.frame / stepFrames);
  const struck = [step, step - 1, step - 2, step - 3].find((each) => sampledDrums[drumAt(each)] !== undefined);
  const drum = struck === undefined ? undefined : sampledDrums[drumAt(struck)];
  const age = struck === undefined ? Infinity : moment.frame - frameOfStep(struck);
  const back = drum === undefined ? 1 : Math.min(1, Math.max(0, age - drumFrames[drum] + 1) / recovery);
  const round = wobble === 'rest' ? 0 : held(roundOf(moment, wobble), back);
  const open = 0.5 - 0.5 * Math.cos(2 * Math.PI * round);
  const level = Math.round(15 * open);
  if (drum !== undefined && age < drumFrames[drum]) return { from: drumOnTape(drum, age), wobble: level };
  // A gap of one frame before each drum: the ear hears the hit after it as harder.
  const nextStep = Math.floor((moment.frame + 1) / stepFrames);
  const isGap = nextStep !== step && sampledDrums[drumAt(nextStep)] !== undefined;
  if (isGap) return { from: silenceAt, wobble: level };
  if (wobble === 'rest' && moment.sinceBeat > 6) return { from: silenceAt, wobble: 0 };
  return onBass({
    timbre: now.growl === true || wobble === 'scream' ? 'growl' : 'wobble',
    note: root,
    state: Math.round(open * (bassStates - 1)),
    into: (moment.frame * samplesPerFrame) % waveLength(root),
  }, level);
};

const onBass = (bass: BassPlace, wobble: number): OnTape => ({
  from: bassAt(bass.timbre, bass.note, bass.state, bass.into),
  wobble,
  bass,
});

/** How many states a frame of the bass may be off, and how bad one of them is against a jump. */
const [mostOff, offCost] = [2, 0.02];

/**
 * In a fast wobble the bass skips several states from one frame to the next. Where the two waves
 * are far apart just there, that clicks. A state nearby may fit much better, and nobody hears
 * that the bass is a little more open or closed.
 */
const joined = (frames: readonly (OnTape | undefined)[]): readonly (OnTape | undefined)[] => {
  const sound = tapeSound();
  return frames.reduce<(OnTape | undefined)[]>((done, now) => {
    const before = done.at(-1);
    const bass = now?.bass;
    if (now === undefined || bass === undefined || before?.bass === undefined) return [...done, now];
    const ended = sound[before.from + samplesPerFrame] ?? 0;
    const [best = now] = Array.from({ length: bassStates }, (_, state) => state)
      .filter((state) => Math.abs(state - bass.state) <= mostOff)
      .map((state) => onBass({ ...bass, state }, now.wobble))
      .map((place) => ({
        place,
        cost: (ended - (sound[place.from] ?? 0)) ** 2 + offCost * ((place.bass?.state ?? 0) - bass.state) ** 2,
      }))
      .toSorted((one, other) => one.cost - other.cost)
      .map(({ place }) => place);
    return [...done, best];
  }, []);
};

/** Above the tape there is one voice left: hats, a crack on the snare, and screams or plucks in between. */
const above = (moment: Moment, now: Bar): Voice => {
  const wobble = now.wobble?.[moment.beat] ?? 'rest';
  if (wobble === 'scream') {
    const age = moment.sinceBeat / (stepsPerBeat * stepFrames);
    return {
      tone: pitch(chords[now.chord].root) * Math.max(6, Math.round(40 * (1 - age))),
      volume: Math.max(0, Math.round(12 - 6 * age)),
    };
  }
  return now.growl === true ? pluck(moment, 9, 0) : silent;
};

/** The echoes come three sixteenths later, which is 16 frames. */
const echoFrames = 3 * stepFrames;

/** A plucked arpeggio in sixteenths, an octave higher in every other group of four. */
const plucked = ({ step, bar: index }: Moment): number => {
  const { notes } = chords[bars[index]?.chord ?? 'f'];
  const high = Math.floor(step / notes.length) % 2 === 1 ? octave : 0;
  return (notes[step % notes.length] ?? 0) + 3 * octave + high;
};

/** These sixteenths are louder: three against the four of the beat. */
const accents = 'x..x..x..x..x.x.';

/** A note, and in the second half of its time the echo of an earlier one. */
const pluck = (moment: Moment, loudest: number, up: number): Voice => {
  const { step, sinceStep, frame } = moment;
  const accent = accents[step] === 'x' ? 0 : 2;
  const echoes = sinceStep >= 3 && frame >= echoFrames;
  return {
    tone: pitch((echoes ? plucked(momentAt(frame - echoFrames)) : plucked(moment)) + up),
    volume: Math.max(0, echoes ? loudest - 3 - sinceStep : loudest - accent - sinceStep * 2),
  };
};

/** A slow melody for the quiet parts: two long notes per bar, each with a short one that leads on. */
const melody: readonly (readonly [number, number])[] = [
  [12, 10], [15, 14], [12, 8], [7, 7], [8, 10], [12, 14], [15, 17], [19, 17],
  [15, 17], [14, 12], [10, 8], [7, 8], [10, 12], [14, 15], [17, 15], [14, 10],
];

const melodyVoice = ({ bar: index, step, frame }: Moment): Voice => {
  const half = Math.floor(step / 8);
  const [long, short] = melody[(index * 2 + half) % melody.length] ?? [0, 0];
  const leads = step % 8 >= 6;
  const age = frame - frameOfStep(index * stepsPerBar + half * 8 + (leads ? 6 : 0));
  const vibrato = age < 12 ? 0 : Math.min(0.3, (age - 12) * 0.02) * Math.sin((age - 12) * 0.6);
  // It begins an octave higher, for one frame: that is what makes it start.
  return {
    tone: pitch((leads ? short : long) + 3 * octave + vibrato + (age === 0 ? octave : 0)),
    volume: Math.max(6, (leads ? 10 : 13) - Math.floor(age / 5)),
  };
};

/** The arpeggio below the melody. Between its notes the melody comes back, quietly. */
const answered = (moment: Moment, loudest: number): Voice => {
  const { sinceStep, frame } = moment;
  if (sinceStep < 3) return pluck(moment, loudest, 0);
  const echo = melodyVoice(momentAt(frame - echoFrames));
  return { ...echo, volume: Math.max(0, echo.volume - 5) };
};

/** Noise that gets higher and louder all through a build-up. */
const riser = (done: number): Sound => ({
  voice: { noise: true, volume: 2 + Math.round(8 * done) },
  noisePeriod: Math.max(1, Math.round(31 * (1 - done))),
});

/** How long the low tone of the heart takes to come, and how much of it is left while the heart beats. */
const [droneFrames, droneVolume] = [96, 9] as const;
const heartBegins = bars.findIndex(({ section }) => section === 'heart');
const heartStops = bars.findLastIndex(({ drums: played }) => played.includes('b')) + 1;

const firstDrop = bars.findIndex(({ section }) => section === 'drop');

const spoken = (frame: number, isBackwards: boolean): NonNullable<SoundFrame['samples']> => ({
  from: isBackwards ? voiceBackAt(frame) : voiceAt(frame),
  wobble: 0,
  ...(isBackwards ? { isBackwards } : {}),
});

type Layers = {
  readonly voices: readonly [Voice, Voice, Voice];
  readonly shared: Shared;
  readonly samples?: OnTape;
};

const layersAt = (moment: Moment, now: Bar): Layers => {
  const { root } = chords[now.chord];
  const drum = drumSound(moment);
  const third = (otherwise: Voice): Voice => drum?.voice ?? otherwise;
  const quietBass = (line: string) => {
    const { voice, shared } = bass(moment, root, line);
    return { voice, shared: { ...shared, noisePeriod: drum?.noisePeriod ?? 3 } };
  };
  switch (now.section) {
    case 'intro': {
      const { voice, shared } = quietBass(bassLines.intro);
      const later = momentAt(moment.frame - echoFrames);
      return moment.bar < 2
        ? {
            voices: [
              silent,
              pluck(moment, 12, 0),
              // The same once more, later, quieter and a little out of tune.
              third(moment.frame < echoFrames ? silent : pluck(later, 8, 0.12)),
            ],
            shared,
          }
        : {
            voices: [moment.bar < 4 ? silent : voice, melodyVoice(moment), third(answered(moment, 9))],
            shared,
          };
    }
    case 'break': {
      const { voice, shared } = quietBass(bassLines.break);
      return { voices: [voice, melodyVoice(moment), third(answered(moment, 9))], shared };
    }
    // The bass of the fills, the melody, and the arpeggio on top.
    case 'finale': {
      const { voice, shared } = quietBass(bassLines.fill);
      return { voices: [voice, melodyVoice(moment), third(pluck(moment, 13, 0))], shared };
    }
    // The arpeggio alone, which dies away.
    case 'fall': {
      const done = moment.step / stepsPerBar;
      const loudest = Math.round(12 * (1 - done));
      return {
        voices: [silent, pluck(moment, loudest, 0), pluck(momentAt(moment.frame - echoFrames), loudest - 4, 0.12)],
        shared: { noisePeriod: 3 },
      };
    }
    // Two tones that are nearly the same, so that the sound of both moves slowly.
    case 'heart': {
      if (moment.bar >= heartStops) return { voices: [silent, silent, silent], shared: { noisePeriod: 3 } };
      const comes = Math.min(1, (moment.frame - frameOfBar(heartBegins)) / droneFrames);
      const volume = Math.max(0, Math.round(droneVolume * comes) - (drum === undefined ? 0 : 3));
      return {
        voices: [{ tone: pitch(0), volume }, { tone: pitch(0) + 0.35, volume: Math.max(0, volume - 1) }, third(silent)],
        shared: { noisePeriod: 3 },
      };
    }
    case 'build': {
      const shared: Shared = { noisePeriod: drum?.noisePeriod ?? 3 };
      // The last three beats before a drop are silent, but for a voice. The second time it speaks backwards.
      const isLast = bars[moment.bar + 1]?.section === 'drop';
      if (isLast && moment.step >= stepsPerBeat) {
        const said = moment.frame - frameOfStep(moment.bar * stepsPerBar + stepsPerBeat);
        return {
          voices: [silent, silent, silent],
          shared,
          ...(said < voiceFrames ? { samples: spoken(said, moment.bar > firstDrop) } : {}),
        };
      }
      const first = 1 + bars.findLastIndex(
        ({ section }, index) => index < moment.bar && section !== 'build',
      );
      const length = bars.slice(first).findIndex(({ section }) => section !== 'build');
      const rise = moment.frame - frameOfBar(first);
      const noise = riser(rise / (frameOfBar(first + length) - frameOfBar(first)));
      return {
        voices: [
          { tone: pitch(2 * octave + rise / 12), volume: Math.min(12, 6 + Math.floor(rise / 40)) },
          pluck(moment, 12, isLast ? octave : 0),
          third(noise.voice),
        ],
        shared: { noisePeriod: drum?.noisePeriod ?? noise.noisePeriod ?? 3 },
      };
    }
    case 'drop': {
      if (withoutSamples.some(({ from, to }) => moment.frame >= from && moment.frame < to)) {
        const { voice, shared } = quietBass(bassLines.fill);
        return { voices: [voice, pluck(moment, 13, octave), third(silent)], shared };
      }
      // What is too high for the tape: the crack of a kick and of a snare.
      const crack: Voice | undefined = kicksWithin(moment.frame, 2)
        ? { noise: true, volume: kicksWithin(moment.frame, 1) ? 14 : 10 }
        : drum?.voice.noise === true ? { noise: true, volume: drum.voice.volume } : undefined;
      return {
        voices: [silent, silent, crack ?? above(moment, now)],
        shared: { noisePeriod: drum?.noisePeriod ?? 3 },
        samples: tapeAt(moment, now),
      };
    }
  }
};

const brokenAt = new Map(breaks.map((each) => [solidBegins + each.picture, each]));
/** For the noise: from a hiss to a rumble. */
const crackles = [1, 2, 4, 9, 16, 31] as const;

/**
 * Where the picture of the cross breaks up, the sound does so too: noise takes the voice of the melody.
 * The more noise is in the picture, the louder it is, with holes in it. Bass and drums go on.
 */
const received = (layers: Layers, frame: number): Layers => {
  const broken = brokenAt.get(frame);
  if (broken === undefined) return layers;
  const { picture, snow, bands } = broken;
  const lines = bands.reduce((sum, band) => sum + band.lines, 0);
  const hole = chance(picture, 7, 3) === 0 ? 4 : 0;
  const [low, , high] = layers.voices;
  return {
    ...layers,
    voices: [low, { noise: true, volume: snow === 0 ? 11 + Math.floor(lines / 12) - hole : 15 }, high],
    shared: {
      ...layers.shared,
      // There is one noise for all voices. A drum that begins just then keeps its own for that frame.
      ...(brokenAt.has(frame - 1) ? { noisePeriod: crackles[chance(picture, 8, crackles.length)] ?? 1 } : {}),
    },
  };
};

const usesEnvelope = ({ voices }: Layers): boolean =>
  voices.some(({ volume }) => volume === envelope);

const soundFrames = (): readonly SoundFrame[] => {
  const layers = Array.from({ length: frameOfBar(bars.length) }, (_, frame) => {
    const moment = momentAt(frame);
    const now = bars[moment.bar];
    if (now === undefined) throw new Error(`no bar ${moment.bar}`);
    return received(layersAt(moment, now), frame);
  });
  const samples = joined(layers.map((each) => each.samples));
  // Starting the envelope clicks, so it is done only where it was not in use.
  return layers.map((now, frame) => {
    const before = layers[frame - 1];
    const played = samples[frame];
    const starts = usesEnvelope(now) && (before === undefined || !usesEnvelope(before));
    return {
      ...mix(now.voices, { ...now.shared, ...(starts ? { shape: shapes.triangle } : {}) }),
      ...(played === undefined ? {} : {
        samples: { from: played.from, wobble: played.wobble, ...(played.isBackwards === true ? { isBackwards: true } : {}) },
      }),
    };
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
