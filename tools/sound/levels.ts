/**
 * How loud the sound chip is, and turning a sound into volumes for two of its voices. A voice
 * with neither tone nor noise puts out its volume itself, so whoever writes the volumes fast
 * enough plays samples. Pure.
 */

/**
 * The 16 volumes of one voice, measured by gwEm on a Mega ST:
 * https://alive.atari.org/alive9/ymvolum.php
 */
const alone = [
  0, 0.005, 0.008, 0.012, 0.018, 0.024, 0.036, 0.048, 0.069, 0.095, 0.139, 0.191, 0.287, 0.407, 0.648, 1,
] as const;

/**
 * Two voices are less than their sum: each pulls the same output up through a resistance. How
 * much a voice at full volume pulls was fitted to the table of all combinations that Hatari
 * has, which was measured on an STF. It is 0.75% of the range off on average.
 */
const share = 0.26;
const pull = alone.map((level) => (level * share) / (1 - level * share));
const together = (a: number, b: number): number => {
  const both = (pull[a] ?? 0) + (pull[b] ?? 0);
  return both / (1 + both);
};
const loudest = together(15, 15);

/** What two voices at these volumes put out, 0 to 1. */
export const levelOf = (a: number, b: number): number => together(a, b) / loudest;

const levels = Float64Array.from({ length: 256 }, (_, pair) => levelOf(pair >> 4, pair & 15));

/**
 * Where silence is, and how far a sound of 1 goes from there. The steps are finest at the bottom,
 * but there is only room for a quiet sound.
 */
export const middle = 0.42;
const reach = 0.48;

/** The sample that has no output at all: both volumes at 0. */
export const bottom = -middle / reach;

/** The output for a sample from -1 to 1. */
export const wantedLevel = (sample: number): number =>
  Math.min(1, Math.max(0, middle + reach * sample));

/** One sample: which of the two voices gets a new volume, 0 or 1, and which volume. */
export type Write = { readonly voice: 0 | 1; readonly volume: number };

/** After so many samples at the latest each voice is written again: tapes are joined anywhere. */
const longestWait = 4;
/** What an error does to the next two samples: pushes the noise up, where the ear hears less. */
const [push1, push2] = [1.4, -0.5];
/** How many ways to go on are kept in mind. */
const width = 24;

type Way = {
  readonly a: number;
  readonly b: number;
  readonly error1: number;
  readonly error2: number;
  readonly waitA: number;
  readonly waitB: number;
  readonly cost: number;
  readonly write?: Write;
  readonly before?: Way;
};

const limited = (error: number): number => Math.max(-0.4, Math.min(0.4, error));

/** The volumes around the one that comes closest. */
const near = (levelAt: (volume: number) => number, wanted: number): readonly number[] => {
  let below = 0;
  while (below < 15 && levelAt(below + 1) <= wanted) below += 1;
  return [below - 1, below, below + 1, below + 2].filter((volume) => volume >= 0 && volume < 16);
};

/**
 * A sound as one write per sample. Only one voice can be written each time, so what is best now
 * may be bad for the next sample. This follows the best ways to go on, all at once, and takes
 * the one with the smallest errors in the end.
 */
export const toWrites = (sound: Float64Array): readonly Write[] => {
  let ways: readonly Way[] = [
    { a: 0, b: 0, error1: 0, error2: 0, waitA: 0, waitB: 0, cost: 0 },
  ];
  for (const sample of sound) {
    const next = new Map<number, Way>();
    for (const way of ways) {
      const wanted = wantedLevel(sample) - push1 * way.error1 - push2 * way.error2;
      const go = (voice: 0 | 1, volume: number): void => {
        const [a, b] = voice === 0 ? [volume, way.b] : [way.a, volume];
        const error = (levels[a * 16 + b] ?? 0) - wanted;
        const cost = way.cost + error * error;
        const [waitA, waitB] = voice === 0 ? [0, way.waitB + 1] : [way.waitA + 1, 0];
        const state = a + 16 * (b + 16 * (waitA + 8 * waitB));
        if (cost < (next.get(state)?.cost ?? Infinity)) {
          next.set(state, {
            a, b, waitA, waitB, cost,
            error1: limited(error), error2: way.error1,
            write: { voice, volume }, before: way,
          });
        }
      };
      if (way.waitB < longestWait) {
        near((volume) => levels[volume * 16 + way.b] ?? 0, wanted).forEach((volume) => go(0, volume));
      }
      if (way.waitA < longestWait) {
        near((volume) => levels[way.a * 16 + volume] ?? 0, wanted).forEach((volume) => go(1, volume));
      }
    }
    ways = [...next.values()].sort((one, other) => one.cost - other.cost).slice(0, width);
  }
  const writes: Write[] = [];
  for (let way = ways[0]; way?.write !== undefined; way = way.before) writes.push(way.write);
  return writes.reverse();
};
