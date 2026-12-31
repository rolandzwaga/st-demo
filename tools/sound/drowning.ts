/**
 * What is heard at the lake, and until the end: every sound at the frame at which it is seen (tools/ending/times.ts).
 *
 * The first voice is the one whose tone may be another one in every frame (tune.ts): it moans, creaks, and later it is your
 * air, and what drips. The second one is your heart, and what strikes. The third one is the lake, and below it the deep. Pure.
 */

import { chance, clamp, smooth } from '../ending/shapes.ts';
import { beats, endingTimes, tugs } from '../ending/times.ts';
import { bubbles } from '../graphics/deep.ts';
import { heartSounds } from './rites.ts';
import type { Tune } from './tune.ts';
import { mix, silent } from './voices.ts';
import type { Voice } from './voices.ts';

const loud = (volume: number): number => clamp(Math.round(volume), 0, 15);
const pitch = (semitones: number): number => 43.654 * 2 ** (semitones / 12);
const { stops, turns, grabs, grabsAgain, under, dark, ticks, runs, logo, bleeds, empty, ends } = endingTimes;

/* The second voice. */

/** Your heart. The second sound of a beat comes sooner when it beats faster. It skips one, once. */
const skipped = 2110;
const heart = (frame: number): Voice | undefined => {
  const beat = beats.findLast(({ at }) => at <= frame);
  if (beat === undefined) return undefined;
  const next = beats.find(({ at }) => at > frame)?.at ?? Number.POSITIVE_INFINITY;
  const age = frame - beat.at;
  const between = Math.min(16, Math.floor((next - beat.at) * 0.38));
  const sound = (age >= between && beat.at !== skipped ? heartSounds[1](age - between) : undefined) ?? heartSounds[0](age);
  return sound === undefined ? undefined : { ...sound.voice, volume: loud(sound.voice.volume - (1 - beat.loud) * 9) };
};
/** A hand comes down on the picture. */
const hit = (frame: number): Voice | undefined => {
  const age = frame - ([grabsAgain, grabs].find((at) => at <= frame) ?? Number.POSITIVE_INFINITY);
  return age >= 0 && age < 18 ? { tone: 38 + 150 * Math.exp(-age / 2.2), noise: age < 4, volume: loud(15 - age * 0.75) } : undefined;
};
/** There is one more. */
const knell = (frame: number): Voice | undefined => {
  const age = frame - ticks;
  return age >= 0 && age <= 40 ? { tone: 33 + 60 * Math.exp(-age / 2), noise: age < 2, volume: loud(15 - age * 0.37) } : undefined;
};

/* The first voice. */

/** Two pictures after a bubble begins its first line is seen. */
const airAt = bubbles.map(({ begins, radius }) => ({ at: 2 * begins + 4, radius }));
const air = (frame: number): Voice => {
  const bubble = airAt.findLast(({ at }) => at <= frame);
  const age = bubble === undefined ? 9 : frame - bubble.at;
  return bubble === undefined || age >= 9 ? silent
    : { tone: (170 + 800 / bubble.radius) * (1 + age * 0.13), volume: loud(10 - age * 0.9) };
};
const dripFrames = 11;
const drip = (frame: number): Voice => {
  const [number, age] = [Math.floor((frame - bleeds) / dripFrames), (frame - bleeds) % dripFrames];
  const often = frame > empty ? 0.35 : 0.75;
  return chance(number * 7.3) >= often || age >= 5 ? silent
    : { tone: (700 + 900 * chance(number * 3.1)) * (1 + age * 0.13), volume: loud(9 - age * 1.9 - 3 * chance(number)) };
};
const moan = (frame: number): Voice => {
  const creaks = 26;
  if (frame < 420) return silent;
  // The arms.
  if (frame < stops) {
    return {
      tone: pitch(12 + 0.35 * Math.sin(frame / 23)) * (1 + 0.1 * smooth((frame - 700) / 200)), volume: loud(3 + 8 * smooth((frame - 420) / 440)),
    };
  }
  if (frame < turns) return silent;
  // Bones creak: they turn.
  if (frame < turns + creaks) {
    const age = frame - turns;
    return { tone: 520 + 160 * Math.sin(age * 2.1) - age * 9, volume: loud(9 - age * 0.33) };
  }
  if (frame < grabs) return { tone: pitch(1), volume: loud(8 * smooth((frame - turns - creaks) / 90)) };
  // They pull.
  if (frame < under) {
    const part = (frame - grabs) / (under - grabs);
    return { tone: pitch(12 + 13 * part + 0.6 * Math.sin(frame * (0.5 + part * 0.5))), volume: loud(8 + 6 * part) };
  }
  if (frame < dark) return air(frame);
  if (frame >= bleeds && frame < empty + 90) return drip(frame);
  return silent;
};

/* The third one, and how high the noise is. */

type Water = { readonly voice: Voice; readonly noisePeriod: number };
const lowest = 31;
const noise = (volume: number, noisePeriod: number = lowest): Water => ({ voice: { noise: true, volume: loud(volume) }, noisePeriod });
const water = (frame: number): Water => {
  if (frame < stops) return noise((3.2 + 1.7 * Math.sin(frame / 37) + 1.1 * Math.sin(frame / 13.7)) * smooth(frame / 100));
  if (frame < grabs) return noise(2 - (frame - stops) / 20);
  // Each pull is a wave.
  if (frame < under + 14) {
    const pull = tugs.findLast((at) => at <= frame);
    const age = frame - (pull ?? grabs);
    return noise(3 + (5 * (frame - grabs)) / (under - grabs) + (pull === undefined ? 0 : 7 * Math.exp(-age / 13)),
      Math.round(lowest - 16 * Math.exp(-age / 9)));
  }
  // A tone that sinks as you do. It has another one only now and then.
  if (frame < dark) {
    const at = frame - (frame % 8);
    const part = (at - under) / (dark - under);
    return { voice: { tone: pitch(1 - 3 * part) + 0.4 * Math.sin(at / 31), volume: loud(11 - 10 * part) }, noisePeriod: lowest };
  }
  // What rings on after the knell: a tone that is none of its overtones.
  if (frame >= ticks && frame < runs) return { voice: { tone: 33 * 8.4, volume: loud(8 - (frame - ticks) / 12) }, noisePeriod: lowest };
  if (frame >= runs && frame < logo) return noise(3 - (frame - runs) / 28);
  return { voice: silent, noisePeriod: lowest };
};

export const drowning: Tune = {
  frames: Array.from({ length: ends }, (_, frame) => {
    const { voice, noisePeriod } = water(frame);
    return mix([moan(frame), hit(frame) ?? knell(frame) ?? heart(frame) ?? silent, voice], { noisePeriod });
  }),
  loop: 0,
  beats: beats.map(({ at }) => at),
};
