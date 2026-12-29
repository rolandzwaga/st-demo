/**
 * The two lights of src/effects/title.s: one that runs down over the scarlet metal of the
 * letters, and one that wanders up over the violet seal. Every line of the monitor has colours
 * of its own from them. Pure.
 */

import { toColourWords } from './planar.ts';

/** Lines after which a light is as it was. */
export const lightCycle = 256;
/** Lines per frame; positive is downwards. */
export const lightSpeed = { seal: -2, metal: 3 } as const;
const degrees = 32;
/** The degree at which everything has about the colours of the logo. */
const plain = 10;

type Colour = readonly [red: number, green: number, blue: number];
const colourOf = (word: number): Colour => [word >> 8, (word >> 4) & 7, word & 7];

/** From black to white, by way of the colours that are the logo's. */
const ramps = {
  seal: [0x000, 0x001, 0x002, 0x103, 0x114, 0x215, 0x226, 0x337, 0x447, 0x557, 0x667, 0x777].map(colourOf),
  metal: [0x000, 0x100, 0x200, 0x300, 0x400, 0x500, 0x610, 0x711, 0x722, 0x733, 0x744, 0x765, 0x776, 0x777].map(colourOf),
} as const;

const on = (ramp: readonly Colour[], place: number): number => {
  const at = Math.min(ramp.length - 1.001, Math.max(0, place));
  const [from, to] = [ramp[Math.floor(at)] ?? [0, 0, 0], ramp[Math.floor(at) + 1] ?? [0, 0, 0]];
  const [red = 0, green = 0, blue = 0] = from.map((part, index) =>
    Math.round(part + ((to[index] ?? 0) - part) * (at - Math.floor(at))));
  return (red << 8) | (green << 4) | blue;
};

/** Where colours 1 to 6 and 8 to 14 are on their ramps when the light is plain. */
const places = { seal: [1.6, 2.6, 3.6, 4.7, 6, 7.5], metal: [1.8, 2.8, 3.8, 4.8, 6, 7.6, 9.8] } as const;

/** The more light, the further on: brighter colours gain more than dark ones. */
const litTo = (place: number, degree: number, most: number): number => {
  const light = (degree - plain) / (degree < plain ? plain : degrees - 1 - plain);
  return place * (1 + light * (light < 0 ? 0.62 : most));
};

/** Colours 0 to 7 in the light of the seal. 0 is the border, and 7 the edges of the letters. */
export const sealShade = (degree: number): readonly number[] => [
  0, ...places.seal.map((place) => on(ramps.seal, litTo(place, degree, 0.42))), 0x776,
];

/** Colours 8 to 15 in the light of the letters. 15 is only for the goat's eyes, which glow by themselves. */
export const metalShade = (degree: number): readonly number[] => [
  ...places.metal.map((place) => on(ramps.metal, litTo(place, degree, 0.75))), 0x700,
];

const bump = (line: number, middle: number, width: number): number => {
  const away = Math.abs(((line - middle + lightCycle * 1.5) % lightCycle) - lightCycle / 2);
  return Math.exp(-((away / width) ** 2));
};
const turn = (line: number, times: number): number => Math.sin((2 * Math.PI * line * times) / lightCycle);

const degreeOf = (light: number): number => Math.min(degrees - 1, Math.max(0, Math.round(light * (degrees - 1))));

/** The degree of light at each line of a cycle. */
export const lights = {
  seal: Array.from({ length: lightCycle }, (_, line) =>
    degreeOf(0.42 + 0.34 * turn(line, 2) + 0.2 * turn(line + 20, 3))),
  metal: Array.from({ length: lightCycle }, (_, line) =>
    degreeOf(0.2 + 0.1 * turn(line, 3) + 0.78 * bump(line, 70, 11) + 0.42 * bump(line, 100, 9) + 0.45 * bump(line, 200, 26))),
} as const;

/** All 32 degrees of the seal's colours, those of the metal's, and which degree each line has. */
export const lightShades = (): Buffer => {
  const all = Array.from({ length: degrees }, (_, degree) => degree);
  return Buffer.concat([toColourWords(all.flatMap(sealShade)), toColourWords(all.flatMap(metalShade))]);
};
export const lightDegrees = (): Buffer => Buffer.from([...lights.seal, ...lights.metal]);

/** The 16 colours of a line of the monitor, `frame` frames after the beginning. */
export const litPalette = (line: number, frame: number): readonly number[] => {
  const at = (speed: number): number => (((line - speed * frame) % lightCycle) + lightCycle) % lightCycle;
  return [...sealShade(lights.seal[at(lightSpeed.seal)] ?? 0), ...metalShade(lights.metal[at(lightSpeed.metal)] ?? 0)];
};
