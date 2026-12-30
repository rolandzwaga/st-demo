/** When what happens in the last part, for the pictures and for the sound: frames since the lake is seen. Pure. */

export const endingTimes = {
  /** The first arms come out of the blood, the last ones so many frames later. */
  rises: 300,
  /** All of them stop, and so does every sound. */
  stops: 900,
  /** They have noticed you, and turn. */
  turns: 984,
  /** A hand takes hold of the picture, and then the other one. */
  grabs: 1128,
  grabsAgain: 1168,
  /** You are below the surface. */
  under: 1560,
  /** The last light is gone. */
  dark: 2330,
  /** 666 appears, and becomes 667. */
  counts: 2500,
  ticks: 2620,
  /** The number bleeds away. */
  runs: 2760,
  /** The logo appears, bleeds, and is empty. */
  logo: 2900,
  bleeds: 3030,
  empty: 3410,
  /** Something wakes up, and from here on nothing happens any more. */
  wakes: 3700,
  ends: 3800,
} as const;

/** The hands pull: each time the surface comes up, and then goes back a little. */
export const tugs = [1240, 1292, 1344, 1396, 1448, 1500] as const;

const every = (from: number, to: number, step: number, loud: number): readonly Beat[] =>
  Array.from({ length: Math.ceil((to - from) / step) }, (_, index) => ({ at: from + index * step, loud }));

/** Beats of your heart, and how loud they are. */
export type Beat = { readonly at: number; readonly loud: number };
export const beats: readonly Beat[] = [
  ...every(60, 890, 72, 0.6),
  ...every(1196, 1380, 38, 1),
  ...every(1386, 1800, 26, 1),
  ...[1806, 1838, 1874, 1916, 1968, 2032, 2110, 2126, 2236].map((at, index) => ({ at, loud: 0.95 - index * 0.07 })),
  { at: endingTimes.wakes, loud: 1 },
];
