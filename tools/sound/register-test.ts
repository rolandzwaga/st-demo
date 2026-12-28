/** Sounds that try out what the chip can do, one after the other. Pure. */

import type { SoundFrame, Tune } from './tune.ts';
import { envelope, mix, silent } from './voices.ts';
import type { Voice } from './voices.ts';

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
    mix([silent, { tone: testTones[1], volume: envelope }, silent], {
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
