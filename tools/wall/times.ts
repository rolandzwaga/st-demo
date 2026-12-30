/** When the two parts of the wall come, and what happens in them, for the pictures and for the music. Pure. */

/** The bars of the tune in which the hands and the face are seen, and the bar in which it is cut off. */
export const wallBars = { hands: 108, away: 113, scream: 114, cut: 121, ends: 123 } as const;

/** Frames of the tune: when each part begins to prepare itself, and what happens so many frames later. */
export const wallTimes = {
  hands: { begins: 9124, lights: 92, from: 104, to: 500, dims: 488, dark: 512, ends: 516 },
  scream: { begins: 9640, lights: 88, from: 100, to: 620, dims: 686, dark: 686, ends: 856 },
} as const;
/** Under the scream the light trembles. */
export const screamTrembles = 360;

/** Frames from one beat of the heart to the next, and to the second sound of a beat. */
export const heartOf = { hands: { beat: 128 / 3, second: 16 }, scream: { beat: 64 / 3, second: 32 / 3 } } as const;
