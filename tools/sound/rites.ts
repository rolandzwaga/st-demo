/**
 * What is heard while the procession comes, and at the wall: drums, a chant, a heart and a scream, each at the frame at
 * which it is seen. The player has room for only so many different values (tune.ts), but not for the tone of the first voice.
 * So that is the one that shakes, and the third voice has few tones, and is as loud as the first one is, or silent. Pure.
 */

import { processionBegins, processionTimes, stepFrames, walkedSteps } from '../procession/times.ts';
import { handTimes } from '../wall/skin.ts';
import { heartOf, wallTimes } from '../wall/times.ts';
import { silent } from './voices.ts';
import type { Shared, Voice } from './voices.ts';

export type Sound = { readonly voice: Voice; readonly noisePeriod?: number };
type Rite = { readonly voices: readonly [Voice, Voice, Voice]; readonly shared: Shared };

const f1 = 43.654;
const pitch = (semitones: number): number => f1 * 2 ** (semitones / 12);

/** A tone that falls, without noise. */
const thump = (tones: readonly number[], volumes: readonly number[]) => (age: number): Sound | undefined => {
  const [tone, volume] = [tones[age], volumes[age]];
  return tone === undefined || volume === undefined ? undefined : { voice: { tone, volume } };
};
/** The two sounds of a heart. */
export const heartSounds = [
  thump([88, 70, 60, 54, 50, 47, 45, 43, 42, 41], [15, 15, 15, 15, 14, 13, 12, 10, 8, 5]),
  thump([104, 82, 69, 61, 56, 53, 51], [13, 13, 12, 11, 9, 7, 4]),
] as const;

const hush: Rite = { voices: [silent, silent, silent], shared: { noisePeriod: 3 } };

/** A large drum: hundreds of feet that come down at once. */
const drum = (age: number): Sound | undefined => age >= 20 ? undefined : {
  voice: { tone: 41 + 95 * Math.exp(-age / 2.6), noise: age < 3, volume: age < 6 ? 15 : Math.max(0, 15 - Math.ceil((age - 5) * 0.95)) },
  noisePeriod: 28,
};

/** Dies irae, and what comes after it. A note for each step, in fifths, as monks sing it. */
const chant = [3, 2, 3, 0, 2, -2, 0, 0] as const;
/** They begin to sing at this step. */
const sings = 3;
/** How loud they sing. */
const breathOf = (age: number): number => (age < 3 ? 8 : age < stepFrames - 5 ? 11 : 9);

const march = (frame: number): Rite => {
  const step = Math.floor(frame / stepFrames);
  const age = frame - Math.ceil(step * stepFrames);
  const beat = drum(age);
  const isSung = step >= sings && step < walkedSteps;
  const note = 24 + (chant[(step - sings) % chant.length] ?? 0);
  const shake = age < 14 ? 0 : 0.14 * Math.sin((age - 14) * 0.55);
  const volume = breathOf(age);
  return {
    voices: [
      isSung ? { tone: pitch(note + shake), volume } : silent, step <= walkedSteps ? beat?.voice ?? silent : silent,
      isSung ? { tone: pitch(note + 7), volume } : silent,
    ],
    shared: { noisePeriod: beat?.noisePeriod ?? 3 },
  };
};

/** While they look: two low tones that are nearly the same. They stop when all eyes blink, and get quieter as these go out. */
const gaze = (frame: number): Rite => {
  const { opens, blinks, out, last } = processionTimes;
  if (frame >= last || Math.abs(frame - blinks) < 4) return hush;
  const comes = Math.min(1, (frame - opens) / 140);
  const goes = Math.min(1, Math.max(0, (last - frame) / (last - out + 60)));
  const volume = Math.round(11 * comes * goes);
  return {
    voices: [
      { tone: pitch(0), volume }, { tone: pitch(0) + 0.35, volume: Math.max(0, volume - 1) },
      // A tritone above, which comes later.
      { tone: pitch(18), volume: Math.max(0, volume - 5) },
    ],
    shared: { noisePeriod: 3 },
  };
};

const heartAt = (sinceFirst: number, { beat, second }: { readonly beat: number; readonly second: number }): Sound | undefined => {
  if (sinceFirst < 0) return undefined;
  const age = sinceFirst - Math.ceil(Math.floor(sinceFirst / beat) * beat);
  return age >= Math.ceil(second) ? heartSounds[1](age - Math.ceil(second)) : heartSounds[0](age);
};

/** A hand that hits the skin from behind: a dull blow, and then the skin gives way. */
const blow = (age: number): Voice | undefined => age < 0 || age >= 24 ? undefined
  : age < 5 ? { tone: 74 - age * 7, noise: true, volume: 14 - age } : { noise: true, volume: 7 - Math.floor((age - 5) / 3) };

const hands = (frame: number): Rite => {
  const { lights, from, to, dark } = wallTimes.hands;
  if (frame < lights || frame >= dark) return hush;
  const heart = heartAt(frame - lights, heartOf.hands);
  const hit = handTimes.map((time) => blow(frame - Math.round(from + (time + 0.03) * (to - from)))).findLast((each) => each !== undefined);
  // What it costs the skin: a tone that gets higher with each of them.
  const strain = Math.max(0, (frame - from) / (to - from) - 0.2);
  return {
    voices: [
      hit ?? { tone: pitch(12 + 11 * strain) + 0.4 * Math.sin(frame * 0.4), volume: Math.min(9, Math.round(strain * 14)) },
      heart?.voice ?? silent, silent,
    ],
    shared: { noisePeriod: hit === undefined ? 3 : 28 },
  };
};

const scream = (frame: number): Rite => {
  const { lights, from, to, dark } = wallTimes.scream;
  if (frame < lights || frame >= dark) return hush;
  const heart = heartAt(frame - lights, heartOf.scream);
  // How far the mouth is open, as in tools/wall/skin.ts.
  const at = (frame - from) / (to - from);
  const part = (a: number, b: number): number => Math.min(1, Math.max(0, (at - a) / (b - a)));
  const open = part(0.5, 0.66) - 0.35 * part(0.72, 0.78) + 0.35 * part(0.8, 0.88);
  // It comes closer: breath.
  if (open === 0) {
    return {
      voices: [{ noise: true, volume: Math.round(8 * Math.max(0, Math.sin((frame - lights) / 24))) }, heart?.voice ?? silent, silent],
      shared: { noisePeriod: 16 },
    };
  }
  // Two high voices that rub against each other, and shake. The heart takes one of them away when it beats.
  const shake = Math.sin(frame * 1.9) * 0.5 + Math.sin(frame * 0.37) * 0.8;
  const tone = pitch(47 + 7 * open + 3 * part(0.86, 1.1) + shake);
  const volume = Math.round(5 + 9 * open);
  return {
    voices: [{ tone, noise: true, volume }, heart?.voice ?? { tone: tone * 1.062, volume: volume - 1 }, silent],
    shared: { noisePeriod: 4 },
  };
};

/** What the three voices do in a frame of the tune. */
export const riteAt = (frame: number): Rite => {
  const since = frame - processionBegins;
  if (frame >= wallTimes.scream.begins) return scream(frame - wallTimes.scream.begins);
  if (frame >= wallTimes.hands.begins) return hands(frame - wallTimes.hands.begins);
  return since < processionTimes.opens ? march(since) : gaze(since);
};
