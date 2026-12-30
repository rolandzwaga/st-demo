/**
 * The face in the dark: a flame goes past a demon of stone, until its eyes open. The tables for src/effects/face.s, and a
 * model of it with the same whole numbers, for the tests. The picture never changes, but for the flame and the eyes. Its
 * pixels belong to groups that get bright and dark together, 14 in every line, and what moves the light is that each line
 * gets new colours in every frame. tools/face carves it, and works out the groups. Pure, but for reading assets/face.bin.
 */

import { readFace } from '../face/asset.ts';
import { brightest, busyRow, groups, rowOf, rows } from '../face/light.ts';
import { flameAt, lightPlaces, seenAt, view } from '../face/way.ts';
import type { Frame } from '../frames/frame.ts';
import { allOpen, displayedColumns, displayedLines, toOverscanMemory } from './overscan.ts';
import { encodeTable } from './tables.ts';

const { width, height } = view;
const { picture, levels } = readFace();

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

// The light. Between two places that the disk has the ST puts one more, and each line changes from one place to the next at
// another time than its neighbours: 4 steps for each.
/** So many places. */
export const allPlaces = 2 * lightPlaces - 1;
const phases = 4;
const lastStep = (allPlaces - 1) * phases;
const phaseOf = (row: number): number => [0, 2, 1, 3][row & 3] ?? 0;
/** The place whose brightnesses a row has. */
const placeOfRow = (step: number, row: number): number => (step + phaseOf(row)) >> 2;

const kept = (place: number, row: number, group: number): number => levels[(place * rows + row) * groups + group] ?? 0;
const levelAt = (place: number, row: number, group: number): number =>
  (kept(place >> 1, row, group) + kept((place + 1) >> 1, row, group)) >> 1;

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
const shadeOf = (strength: number, row: number, level: number): number => shades[strength + (row & 1)]?.[level] ?? 0;

// The flame: a picture of 16 x 16 pixels, all of them in colour 1, which is another one in every line.
const flameSize = 16;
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
const eyeRows = { first: 115, count: 21 } as const;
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

/** Colour 0 is black, 1 the flame and the eyes, and then come the groups. */
const colourInPicture = (x: number, y: number): number => {
  const group = picture[y * width + x] ?? 0;
  return group === 0 ? 0 : group + 1;
};
const pictureWithEyes = (shape: number): Uint8Array =>
  Uint8Array.from({ length: width * height }, (_, index) => {
    const [x, y] = [index % width, Math.floor(index / width)];
    const isNear = y > eyeRows.first && y <= eyeRows.first + eyeRows.count;
    return (isNear ? eyePixel(eyeShapes[shape] ?? { open: 0, gaze: 0 }, x, y) : undefined) ?? colourInPicture(x, y);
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

export type Moment = {
  /** How far the flame is on its way, in quarters of the way from one place to the next. */
  readonly step: number;
  readonly strength: number;
  readonly eyes: number;
  readonly flame: number;
  /** The upper left pixel of the flame's picture. */
  readonly left: number;
  readonly top: number;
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

// How it is laid out in the ST's memory (docs/borders.md): the first line has 160 bytes, the others 230 and begin 4 pixels before
// the picture does.
const [firstLine, lineBytes, hidden, groupBytes] = [160, 230, 4, 8] as const;
const placeInMemory = (x: number, y: number): number => firstLine + (y - 1) * lineBytes + ((x + hidden) >> 4) * groupBytes;

const memoryOf = (pixels: Uint8Array): Buffer => toOverscanMemory({ width, height, pixels: [...pixels] }, allOpen);
/** The 16 pixels in which each eye begins, and how many of these it takes. */
const [leftEye, rightEye] = [{ from: 160 - hidden, many: 2 }, { from: 224 - hidden, many: 3 }] as const;

/** For each picture of the eyes and each of their lines the words of the left one, and then those of the right one. */
const eyeWords = (): Buffer =>
  Buffer.concat(eyeShapes.flatMap((_, shape) => {
    const memory = memoryOf(pictureWithEyes(shape));
    return Array.from({ length: eyeRows.count }, (_unused, line) => [leftEye, rightEye].map(({ from, many }) => {
      const at = placeInMemory(from, eyeRows.first + 1 + line);
      return memory.subarray(at, at + many * groupBytes);
    })).flat();
  }));

const words = (values: readonly number[]): Buffer =>
  encodeTable({ entry: 'word', length: values.length, valueAt: (index) => values[index] ?? 0 });
const longs = (values: readonly number[]): Buffer =>
  encodeTable({ entry: 'long', length: values.length, valueAt: (index) => values[index] ?? 0 });

/** Colours 0 and 1 of each row, but for the flame. */
const eyeRowColour = (row: number): number => eyeColours[row - eyeRows.first] ?? 0;

const rowNumbers = Array.from({ length: rows }, (_, row) => row);
const rowBytes = groups; // a word for two groups
const placeBytes = rows * rowBytes;

/** For each quarter and row: how much further on than where this one ends the next one's brightnesses are, in bytes. */
const strides = (): Buffer =>
  words([0, 1, 2, 3].flatMap((quarter) => rowNumbers.map((row) =>
    (placeOfRow(quarter, row + 1) - placeOfRow(quarter, row)) * placeBytes)));

/** 8 bytes for each frame. */
const script = (): Buffer =>
  Buffer.concat(moments.map(({ step, strength, eyes, flame, left, top }) => {
    const record = Buffer.from([step >> 2, step & 3, strength, eyes, flame * 16 + ((left + hidden) & 15), top - 1, 0, 0]);
    record.writeUInt16BE(placeInMemory(left, top), 6);
    return record;
  }));

/**
 * The brightnesses that the disk has: two groups to a word, which is where in the table of a strength the long with their two
 * colours is. Odd rows find it in the next table.
 */
const levelWords = (): Buffer =>
  words(Array.from({ length: lightPlaces }, (_, place) => rowNumbers.flatMap((row) =>
    Array.from({ length: groups / 2 }, (_unused, pair) =>
      ((row & 1) << 12) | (kept(place, row, 2 * pair) << 7) | (kept(place, row, 2 * pair + 1) << 2)))).flat());

/** What face_init unpacks, in the order in which face.s expects it. */
export const faceParts = () => ({
  FACE_SCREEN: memoryOf(pictureWithEyes(0)),
  FACE_EYES: eyeWords(),
  FACE_FLAMES: words(flames.flat()),
  FACE_BURNS: longs(flameColours.map((colour) => colour)),
  FACE_ROWS: longs(rowNumbers.map(eyeRowColour)),
  FACE_STRIDES: strides(),
  FACE_SHADES: words(shades.flat()),
  FACE_SCRIPT: script(),
  FACE_LEVELS: levelWords(),
});

/** Numbers for face.s. */
export const faceSizes: Readonly<Record<string, number>> = {
  FACE_BEGINS: faceBar * (256 / 3),
  FACE_FRAMES: faceTimes.ends,
  FACE_LIGHTS: lightPlaces,
  FACE_STRENGTHS: strengths.length,
  FACE_LEVEL: brightest + 1,
  FACE_LOOKS: eyeShapes.length,
  FACE_EYE_PLACE: placeInMemory(leftEye.from, eyeRows.first + 1),
  FACE_EYE_APART: placeInMemory(rightEye.from, 1) - placeInMemory(leftEye.from, 1),
  FACE_EYE_LINES: eyeRows.count,
  FACE_SHAPES: flameShapes.length,
};

const withEyes = eyeShapes.map((_, shape) => shape).map((shape) => pictureWithEyes(shape));

/** What the effect shows in a frame of its part, as a capture of the whole monitor sees it. */
export const faceFrame = (frame: number): Frame => {
  const { step, strength, eyes, flame, left, top } = moments[frame] ?? momentAt(frame);
  const pixels = withEyes[eyes] ?? picture;
  const shape = flames[flame] ?? [];
  const palettes = rowNumbers.map((row) => [
    0, flameColours[row - (top - 1)] ?? eyeRowColour(row),
    ...Array.from({ length: groups }, (_, group) => shadeOf(strength, row, levelAt(placeOfRow(step, row), row, group))),
  ]);
  const rgb = Buffer.alloc(width * height * 3);
  for (let y = 0; y < displayedLines(allOpen).end; y += 1) {
    const { start, end } = displayedColumns(allOpen, y);
    for (let x = start; x < end; x += 1) {
      const isFlame = (((shape[y - top] ?? 0) >> (15 - (x - left))) & 1) === 1 && x >= left && x < left + flameSize;
      const index = isFlame ? 1 : pixels[y * width + x] ?? 0;
      if (index === 0) continue;
      // Colours 1 to 7 of the next line come in while the end of this one is drawn, and before the line at which the bottom
      // border is opened there is no time for colours 8 to 15.
      const early = y > 0 && index < 8 && x >= 373 + 4 * index ? 1 : 0;
      const colour = palettes[rowOf(y) + early - (rowOf(y) === busyRow && index >= 8 ? 1 : 0)]?.[index] ?? 0;
      rgb.set([(colour >> 8) * 0x22, ((colour >> 4) & 7) * 0x22, (colour & 7) * 0x22], (y * width + x) * 3);
    }
  }
  return { width, height, rgb };
};
