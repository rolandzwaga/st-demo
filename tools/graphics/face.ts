/**
 * The face in the dark: a flame goes past a demon of stone, until its eyes open. The tables for src/effects/face.s, and a
 * model of it with the same whole numbers, for the tests. The picture never changes, but for the flame and the eyes. Its
 * pixels belong to groups that get bright and dark together, 14 in every line, and what moves the light is that each line
 * gets new colours in every frame. tools/face carves it, and works out the groups. Pure, but for reading assets/face.bin.
 */

import { readFace } from '../face/asset.ts';
import { brightest } from '../face/light.ts';
import { flameAt, seenAt, view } from '../face/way.ts';
import type { Frame } from '../frames/frame.ts';
import { colourInPicture, eyeRows, flameSize, lastStep, stillFrame, stillParts } from './still.ts';
import type { Moment, Still } from './still.ts';

const { width, height } = view;
const light = readFace();

/** The bars of the tune in which it is seen, behind the crosses. */
export const [faceBar, faceBars] = [78, 15] as const;

/** Frames of the tune from there on. */
export const faceTimes = {
  /** All is black and ready by then. The flame begins to burn. */
  burns: 84,
  /** It is where it stops. */
  stops: 560,
  /** The eyes open. */
  opens: 640,
  /** The flame goes up between them, and back. They follow it. */
  looks: 704,
  back: 900,
  /** It goes out, and is gone. */
  dies: 938,
  dark: 970,
  /** Only the eyes are left. They blink, and close. */
  blinks: 1080,
  closes: 1200,
  ends: 1280,
} as const;

/** Colours from black to the brightest. What stands behind each is about how bright it looks, 7 for white. */
const ramp = [
  0x000, 0x100, 0x200, 0x210, 0x310, 0x410, 0x420, 0x421, 0x521, 0x531, 0x532, 0x642, 0x643, 0x743, 0x753, 0x754, 0x764, 0x765,
].map((colour) => ({ colour, light: 0.3 * (colour >> 8) + 0.59 * ((colour >> 4) & 7) + 0.11 * (colour & 7) }));
const mostLight = ramp.at(-1)?.light ?? 0;
const colourOf = (light: number): number =>
  ramp.reduce((best, each) => (Math.abs(each.light - light) < Math.abs(best.light - light) ? each : best)).colour;

/** How bright the flame can be. Odd rows have the next higher one, so that a brightness between two colours is a pattern of both. */
const strengths: readonly number[] = [0, 0, 0.1, 0.18, 0.26, 0.34, 0.42, 0.5, 0.57, 0.64, 0.7, 0.76, 0.81, 0.86, 0.9, 0.94, 0.98, 1.02];
const strongest = strengths.length - 2;
const strengthNear = (wanted: number): number =>
  strengths.reduce((best, each, index) =>
    (index > 0 && index <= strongest && Math.abs(each - wanted) < Math.abs((strengths[best] ?? 0) - wanted) ? index : best), 0);
const shades = strengths.map((strength) =>
  Array.from({ length: brightest + 1 }, (_, level) => colourOf((level / brightest) * strength * mostLight)));

// The flame: a picture of 16 x 16 pixels, all of them in colour 1, which is another one in every line.
const sways = 8;
const flameHeight = 15;
/** The bottom line is the last one, so a small flame has the lower colours. */
export const flameColours = [
  0x710, 0x720, 0x730, 0x741, 0x751, 0x761, 0x762, 0x764, 0x775, 0x776, 0x777, 0x776, 0x764, 0x753, 0x531, 0x310,
] as const;
/** How far it burns, 0 to 1: the 8 of a full flame bend to and fro, 4 are smaller, and one is none. */
const flameShapes = [...Array.from({ length: sways }, (_, sway) => ({ size: 1, sway })), ...[0.8, 0.6, 0.4, 0.2, 0].map((size, sway) => ({ size, sway }))];
const flameLine = ({ size, sway }: { readonly size: number; readonly sway: number }, line: number): number => {
  const tall = flameHeight * (0.3 + 0.7 * size);
  const part = (line - (flameSize - tall)) / tall;
  if (size === 0 || part < 0) return 0;
  const lean = 2.2 * Math.sin((2 * Math.PI * sway) / sways + part * 3) * (1 - part) ** 1.5;
  const wide = 3.9 * Math.sin(Math.PI * Math.min(1, part ** 1.5 * 0.93 + 0.05)) * (0.35 + 0.65 * size) + 0.3;
  return Array.from({ length: flameSize }, (_, x) => x)
    .reduce((bits, x) => (bits << 1) | (Math.abs(x - 7.5 - lean) <= wide ? 1 : 0), 0);
};
const flames = flameShapes.map((shape) => Array.from({ length: flameSize }, (_, line) => flameLine(shape, line)));

// The eyes, in colour 1 as well, with black slits. Where they are shut there is the picture.
const [eyeApart, eyeMiddle, eyeWide, eyeHigh] = [38, 126, 13, 5.2] as const;
/** Their colours, from the upper line to the lower one. */
export const eyeColours = [
  0x200, 0x300, 0x400, 0x500, 0x600, 0x700, 0x710, 0x720, 0x730, 0x740, 0x751, 0x740, 0x730, 0x720, 0x710, 0x700, 0x600, 0x500, 0x400, 0x300, 0x200,
] as const;
const [openings, sideways] = [6, 4] as const;
/** Shut, 6 more and more open that look ahead, and 9 that are open and look from the left to the right. */
const eyeShapes = [
  ...Array.from({ length: openings + 1 }, (_, index) => ({ open: index / (openings + 1), gaze: 0 })),
  ...Array.from({ length: 2 * sideways + 1 }, (_, index) => ({ open: 1, gaze: index - sideways })),
];
/** 0 black, 1 for colour 1, or nothing where the picture is seen. */
const eyePixel = ({ open, gaze }: { readonly open: number; readonly gaze: number }, x: number, y: number): 0 | 1 | undefined => {
  const side = x < width / 2 ? -1 : 1;
  const across = x - (width / 2 + side * eyeApart);
  if (open === 0 || Math.abs(across) > eyeWide) return undefined;
  const down = y - (eyeMiddle - across * side * 0.36);
  if (Math.abs(down) > eyeHigh * open * (1 - (across / 13.5) ** 2) ** 0.8) return undefined;
  const [slitX, slitY] = [across - gaze, y - eyeMiddle];
  return Math.abs(slitX) < 1.7 * Math.sqrt(Math.max(0, 1 - (slitY / 6.5) ** 2)) ? 0 : 1;
};

const pictureWithEyes = (shape: number): Uint8Array =>
  Uint8Array.from({ length: width * height }, (_, index) => {
    const [x, y] = [index % width, Math.floor(index / width)];
    const isNear = y > eyeRows.first && y <= eyeRows.first + eyeRows.count;
    return (isNear ? eyePixel(eyeShapes[shape] ?? { open: 0, gaze: 0 }, x, y) : undefined) ?? colourInPicture(light, x, y);
  });

// What happens in each frame.
const smooth = (value: number): number => {
  const part = Math.min(1, Math.max(0, value));
  return part * part * (3 - 2 * part);
};
const between = (frame: number, from: number, to: number): number => Math.min(1, Math.max(0, (frame - from) / (to - from)));
const chance = (index: number): number => {
  const value = Math.sin(index * 127.1) * 43758.5453;
  return value - Math.floor(value);
};
const wave = (at: number): number => {
  const index = Math.floor(at);
  return chance(index) + (chance(index + 1) - chance(index)) * smooth(at - index);
};

/** Of the way: how far it goes back, up between the eyes. */
const lookedBack = 0.235;
/** Eyes that look ahead, open. */
const ahead = openings + 1 + sideways;

export const momentAt = (frame: number): Moment => {
  const { burns, stops, opens, looks, back, dies, dark, blinks, closes } = faceTimes;
  const gone = between(frame, burns, stops);
  const part = frame < looks || frame >= back
    ? (gone + smooth(gone)) / 2
    : 1 - lookedBack * Math.sin(Math.PI * smooth(between(frame, looks, back)));
  const step = Math.round(part * lastStep);
  const life = frame < burns || frame >= dark
    ? 0
    : frame < dies ? between(frame, burns - 1, burns + 28) : (1 - between(frame, dies, dark)) * (0.6 + 0.4 * wave(frame / 2));
  const flicker = 0.9 + 0.11 * wave(frame / 5) - 0.14 * (Math.max(0, wave(frame / 23 + 40) - 0.7) / 0.3);
  // It moves in every frame, though the light has fewer places.
  const { x, y } = seenAt(flameAt(part));
  const left = Math.min(width - 24, Math.max(0, Math.round(x) - 8));
  const top = Math.min(height - 20, Math.max(1, Math.round(y) - 9));

  const blink = Math.abs(frame - blinks);
  const open = frame < opens || frame >= closes + 16
    ? 0
    : Math.min(smooth(between(frame, opens, opens + 45)), blink < 10 ? blink / 10 : 1, 1 - between(frame, closes, closes + 16));
  const gaze = frame >= dies ? 0 : Math.max(-sideways, Math.min(sideways, Math.round((x - width / 2) / 14)));
  const isOpen = open >= 1 - 0.5 / (openings + 1);
  return {
    step,
    strength: life === 0 ? 0 : strengthNear(flicker * life),
    eyes: isOpen ? ahead + gaze : Math.min(openings, Math.round(open * (openings + 1))),
    flame: life === 0 ? flameShapes.length - 1
      : life > 0.9 ? Math.floor(frame / 5) % sways : sways + Math.min(3, Math.floor((1 - life) * 4.4)),
    left, top,
  };
};
const moments = Array.from({ length: faceTimes.ends }, (_, frame) => momentAt(frame));

const eyeRowColour = (row: number): number => eyeColours[row - eyeRows.first] ?? 0;

const face: Still = {
  light, moments, shades, flames, flameColours, rowColour: eyeRowColour,
  pictures: eyeShapes.map((_, shape) => pictureWithEyes(shape)),
};
export const faceParts = () => stillParts(face);
/** The first frame of the tune that belongs to it. */
export const faceBegins = faceBar * (256 / 3);

/** What the effect shows in a frame of its part, as a capture of the whole monitor sees it. */
export const faceFrame = (frame: number): Frame => stillFrame(face, moments[frame] ?? momentAt(frame));
