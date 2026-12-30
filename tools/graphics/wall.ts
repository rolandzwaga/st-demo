/**
 * The wall that isn't a wall: hands press through from behind, and then a face that screams. Two parts for src/effects/face.s,
 * which shows them as it shows the face in the dark: the picture stands still, and only the colours of its groups move
 * (still.ts). While the wall is dark, the other picture comes in. tools/wall has the skin. Pure, but for reading assets/wall.bin.
 */

import { brightest } from '../face/light.ts';
import type { Frame } from '../frames/frame.ts';
import { readWall } from '../wall/asset.ts';
import type { Act } from '../wall/skin.ts';
import { heartOf, screamTrembles, wallTimes } from '../wall/times.ts';
import { colourInPicture, flameCount, lastStep, stillFrame, stillParts, strengthCount } from './still.ts';
import type { Moment, Still } from './still.ts';
import { view } from '../face/way.ts';

/** Colours from black to the brightest. */
const ramp = [
  0x000, 0x000, 0x100, 0x100, 0x200, 0x200, 0x300, 0x400, 0x410, 0x411, 0x421, 0x521, 0x522, 0x532, 0x632, 0x643, 0x644, 0x743, 0x754, 0x765, 0x776,
] as const;
/** How bright the light can be. Two tables for each: odd rows round up where even ones round down. */
const brightnesses = [0, 0.2, 0.4, 0.58, 0.72, 0.82, 0.9, 0.97, 1.05] as const;
const shades = brightnesses.flatMap((bright) => [0.25, 0.75].map((rounding) =>
  Array.from({ length: brightest + 1 }, (_, level) =>
    ramp[Math.min(ramp.length - 1, Math.floor((level / brightest) ** 1.12 * bright * (ramp.length - 1) + rounding))] ?? 0)));
if (shades.length !== strengthCount) throw new Error('That is not as many strengths as face.s has');
const strengthNear = (wanted: number): number =>
  2 * brightnesses.reduce<number>((best, each, index) => (Math.abs(each - wanted) < Math.abs((brightnesses[best] ?? 0) - wanted) ? index : best), 0);

const between = (frame: number, from: number, to: number): number => Math.min(1, Math.max(0, (frame - from) / (to - from)));
/** The light follows the heart, whose beats have two sounds. */
const pulse = (frame: number, act: Act): number => {
  const { beat, second } = heartOf[act];
  const since = frame % beat;
  return Math.exp(-since / 6) + (since >= second ? 0.6 * Math.exp(-(since - second) / 6) : 0);
};

const momentsOf = (act: Act): readonly Moment[] => {
  const { begins, lights, from, to, dims, dark, ends } = wallTimes[act];
  return Array.from({ length: ends }, (_, frame) => {
    const life = frame < lights || frame >= dark ? 0 : between(frame, lights, lights + 40) * (act === 'hands' ? 1 - between(frame, dims, dark) : 1);
    const tremble = act === 'scream' && frame >= screamTrembles ? 0.05 * Math.sin(frame * 1.9) * Math.sin(frame * 0.37) : 0;
    return {
      step: Math.round(between(frame, from, to) * lastStep),
      strength: strengthNear(life * (0.9 + 0.1 * pulse(begins + frame, act) + tremble)),
      eyes: 0, flame: flameCount - 1, left: 0, top: 1,
    };
  });
};

const light = readWall();
const stillOf = (act: Act): Still => ({
  light: light[act],
  moments: momentsOf(act),
  shades,
  pictures: [Uint8Array.from({ length: view.width * view.height }, (_, pixel) =>
    colourInPicture(light[act], pixel % view.width, Math.floor(pixel / view.width)))],
  flames: [], flameColours: [], rowColour: () => 0,
});
const stills = { hands: stillOf('hands'), scream: stillOf('scream') } as const;

export const wallParts = (act: Act) => stillParts(stills[act]);
export const wallMoments = (act: Act): readonly Moment[] => stills[act].moments;

/** What the ST shows in a frame of one of the two parts. */
export const wallFrame = (act: Act, frame: number): Frame => {
  const { moments } = stills[act];
  const moment = moments[frame] ?? moments[0];
  if (moment === undefined) throw new Error(`no frame ${frame}`);
  return stillFrame(stills[act], moment);
};
