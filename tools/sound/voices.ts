/** Describing a frame of sound by its voices instead of by registers. Pure. */

import { chipClock, tonePeriod } from './tune.ts';
import type { SoundFrame } from './tune.ts';

export type Voice = {
  /** Hz; undefined for no tone. */
  readonly tone?: number;
  readonly noise?: boolean;
  /** 0 to 15, or `envelope`. */
  readonly volume: number;
};

export const envelope = 16;
export const silent: Voice = { volume: 0 };

/** What the three voices have in common. */
export type Shared = {
  readonly noisePeriod?: number;
  readonly envelopePeriod?: number;
  readonly shape?: number;
};

/** Repeating envelope shapes, for use as an oscillator. */
export const shapes = { sawDown: 8, triangle: 10, sawUp: 12 } as const;

/** The envelope period that repeats a sawtooth, or half a triangle, this many times a second. */
export const envelopePeriod = (frequency: number): number =>
  Math.max(1, Math.min(0xffff, Math.round(chipClock / (256 * frequency))));

/** And the other way round: a period is a whole number, so this is a little off what was asked for. */
export const envelopeFrequency = (period: number): number => chipClock / (256 * period);

export const mix = (voices: readonly [Voice, Voice, Voice], shared: Shared = {}): SoundFrame => {
  const period = shared.envelopePeriod ?? 0;
  const tones = voices.map(({ tone }) => (tone === undefined ? 0 : tonePeriod(tone)));
  // A 0 in the mixer lets a sound through: tones in bits 0 to 2, noise in 3 to 5.
  const mixer = voices.reduce(
    (bits, { tone, noise }, voice) =>
      bits | (tone === undefined ? 1 << voice : 0) | (noise === true ? 0 : 8 << voice),
    0,
  );
  return {
    registers: [
      ...tones.flatMap((tone) => [tone & 0xff, tone >> 8]),
      shared.noisePeriod ?? 0,
      mixer,
      ...voices.map(({ volume }) => volume),
      period & 0xff,
      period >> 8,
    ],
    ...(shared.shape === undefined ? {} : { shape: shared.shape }),
  };
};
