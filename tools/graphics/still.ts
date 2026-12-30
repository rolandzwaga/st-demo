/**
 * A picture that stands still while light moves over it, as src/effects/face.s shows it: the face in the dark, and the wall. The
 * pixels belong to groups that get bright and dark together, 14 in every line, and each line gets new colours in every frame. Here
 * are the tables for the ST, and a model of what it does, with the same whole numbers, for the tests. Pure.
 */

import { brightest, busyRow, groups, rowOf, rows } from '../face/light.ts';
import type { Grouped } from '../face/light.ts';
import { lightPlaces, view } from '../face/way.ts';
import type { Frame } from '../frames/frame.ts';
import { allOpen, displayedColumns, displayedLines, toOverscanMemory } from './overscan.ts';
import { encodeTable } from './tables.ts';

const { width, height } = view;

/** Pixels in a line of the flame, and its lines. */
export const flameSize = 16;
/** The lines of the picture that src/effects/face.s draws anew in every frame, for the eyes. */
export const eyeRows = { first: 115, count: 21 } as const;
/** Every part has as much room for its script, and as many pictures and strengths, so that one routine can show them all. */
export const [scriptFrames, flameCount, lookCount, strengthCount] = [1280, 13, 16, 18] as const;

export type Moment = {
  /** How far the light is on its way, in quarters of the way from one place to the next. */
  readonly step: number;
  readonly strength: number;
  readonly eyes: number;
  readonly flame: number;
  /** The upper left pixel of the flame's picture. */
  readonly left: number;
  readonly top: number;
};

export type Still = {
  readonly light: Grouped;
  /** What happens in each frame. After the last one the part is over. */
  readonly moments: readonly Moment[];
  /** For each strength the colour of each brightness. Odd rows have those of the next higher strength. */
  readonly shades: readonly (readonly number[])[];
  /** The pictures with the eyes: colour 0 is black, 1 the flame and the eyes, and then come the groups. */
  readonly pictures: readonly Uint8Array[];
  /** Each flame, 16 bits for each of its lines, and what colour 1 is in these. */
  readonly flames: readonly (readonly number[])[];
  readonly flameColours: readonly number[];
  /** Colour 1 of a row, but for the flame. */
  readonly rowColour: (row: number) => number;
};

/** What the pixels are that belong to a group. */
export const colourInPicture = ({ picture }: Grouped, x: number, y: number): number => {
  const group = picture[y * width + x] ?? 0;
  return group === 0 ? 0 : group + 1;
};

// The light. Between two places that the disk has the ST puts one more, and each line changes from one place to the next at
// another time than its neighbours: 4 steps for each.
/** So many places. */
export const allPlaces = 2 * lightPlaces - 1;
const phases = 4;
export const lastStep = (allPlaces - 1) * phases;
const phaseOf = (row: number): number => [0, 2, 1, 3][row & 3] ?? 0;
/** The place whose brightnesses a row has. */
const placeOfRow = (step: number, row: number): number => (step + phaseOf(row)) >> 2;

const kept = (levels: Uint8Array, place: number, row: number, group: number): number => levels[(place * rows + row) * groups + group] ?? 0;
const levelAt = (levels: Uint8Array, place: number, row: number, group: number): number =>
  (kept(levels, place >> 1, row, group) + kept(levels, (place + 1) >> 1, row, group)) >> 1;

// How it is laid out in the ST's memory (docs/borders.md): the first line has 160 bytes, the others 230 and begin 4 pixels before
// the picture does.
export const [firstLine, lineBytes, hidden, groupBytes] = [160, 230, 4, 8] as const;
export const placeInMemory = (x: number, y: number): number => firstLine + (y - 1) * lineBytes + ((x + hidden) >> 4) * groupBytes;

const memoryOf = (pixels: Uint8Array): Buffer => toOverscanMemory({ width, height, pixels: [...pixels] }, allOpen);
/** So many words of a line can be seen. */
const columns = Math.ceil((width + hidden) / 16) * (groupBytes / 2);
/** The picture as it packs best: the first line, and of the others the first word of each, then the second word of each, and so on. */
const columnsOf = (memory: Buffer): Buffer => {
  const lines = (memory.length - firstLine) / lineBytes;
  const wordAt = (line: number, column: number): number => memory.readUInt16BE(firstLine + line * lineBytes + column * 2);
  const all = Array.from({ length: lineBytes / 2 }, (_, column) => column);
  const down = Array.from({ length: lines }, (_, line) => line);
  if (all.slice(columns).some((column) => down.some((line) => wordAt(line, column) !== 0))) throw new Error('There is something beside the picture');
  return Buffer.concat([memory.subarray(0, firstLine), words(all.slice(0, columns).flatMap((column) => down.map((line) => wordAt(line, column))))]);
};
/** The 16 pixels in which each eye begins, and how many of these it takes. */
const [leftEye, rightEye] = [{ from: 160 - hidden, many: 2 }, { from: 224 - hidden, many: 3 }] as const;

/** For each picture of the eyes and each of their lines the words of the left one, and then those of the right one. */
const eyeWords = (pictures: readonly Uint8Array[]): Buffer =>
  Buffer.concat(pictures.flatMap((picture) => {
    const memory = memoryOf(picture);
    return Array.from({ length: eyeRows.count }, (_unused, line) => [leftEye, rightEye].map(({ from, many }) => {
      const at = placeInMemory(from, eyeRows.first + 1 + line);
      return memory.subarray(at, at + many * groupBytes);
    })).flat();
  }));

const words = (values: readonly number[]): Buffer =>
  encodeTable({ entry: 'word', length: values.length, valueAt: (index) => ((values[index] ?? 0) << 16) >> 16 });
const longs = (values: readonly number[]): Buffer =>
  encodeTable({ entry: 'long', length: values.length, valueAt: (index) => values[index] ?? 0 });

const rowNumbers = Array.from({ length: rows }, (_, row) => row);
const rowBytes = groups; // a word for two groups
const placeBytes = rows * rowBytes;
/**
 * The colours of any two brightnesses are in a table for each strength, a long each: for each first one all the second ones. The
 * tables of two strengths lie in each other: for each first brightness the row of one of them and then that of the other.
 */
const tableRow = 4 * (brightest + 1);
const tablePair = 2 * tableRow * (brightest + 1);
/** From the table of a strength to that of the next one. */
const nextTable = (strength: number): number => ((strength & 1) === 0 ? tableRow : tablePair - tableRow);

/**
 * For even strengths and for odd ones, for each quarter and row: how much further on than where this one ends the next one's brightnesses are, in bytes, and how much
 * further on its tables, as odd rows have those of the next strength. Behind the last row it comes once more: what is drawn last in
 * the last line has the colours of the next one already.
 */
const strides = (): Buffer =>
  words([0, 1].flatMap((strength) => [0, 1, 2, 3].flatMap((quarter) => rowNumbers.flatMap((row) =>
    row === rows - 1 ? [-rowBytes, 0]
      : [(placeOfRow(quarter, row + 1) - placeOfRow(quarter, row)) * placeBytes, nextTable(strength) * ((row & 1) === 0 ? 1 : -1)]))));

/** 8 bytes for each frame. */
const script = (moments: readonly Moment[]): Buffer =>
  Buffer.concat(moments.map(({ step, strength, eyes, flame, left, top }) => {
    const record = Buffer.from([step >> 2, step & 3, strength, eyes, flame * 16 + ((left + hidden) & 15), top - 1, 0, 0]);
    record.writeUInt16BE(placeInMemory(left, top), 6);
    return record;
  }));

/**
 * The brightnesses that the disk has: two groups to a word, which is where in the table of a strength the long with their two
 * colours is. The bit between them stays free, so that the ST can add two words. Of each row only how it differs from the one above it, the first one of a place from the last one of the place before:
 * light changes little from one row to the next.
 */
const levelWords = ({ levels }: Grouped): Buffer => {
  const all = Array.from({ length: lightPlaces }, (_, place) => rowNumbers.flatMap((row) =>
    Array.from({ length: groups / 2 }, (_unused, pair) =>
      (kept(levels, place, row, 2 * pair) << 8) | (kept(levels, place, row, 2 * pair + 1) << 2)))).flat();
  return words(all.map((word, index) => word - (all[index - groups / 2] ?? 0)));
};

/** A table with nothing behind what is known. */
const filled = (data: Buffer, bytes: number): Buffer => {
  if (data.length > bytes) throw new Error(`${data.length} bytes are more than ${bytes}`);
  return Buffer.concat([data, Buffer.alloc(bytes - data.length)]);
};
const eyeBytes = eyeRows.count * (leftEye.many + rightEye.many) * groupBytes;

/** What face_init unpacks, in the order in which face.s expects it. As long for one part as for another. */
export const stillParts = ({ light, moments, shades, pictures, flames, flameColours, rowColour }: Still) => {
  if (shades.length !== strengthCount) throw new Error(`${shades.length} strengths, not ${strengthCount}`);
  const [first = new Uint8Array(), last] = [pictures[0], moments.at(-1)];
  return {
    FACE_PICTURE: columnsOf(memoryOf(first)),
    FACE_EYES: filled(eyeWords(pictures), lookCount * eyeBytes),
    FACE_FLAMES: filled(words(flames.flat()), flameCount * flameSize * 2),
    FACE_BURNS: filled(longs(flameColours), flameSize * 4),
    FACE_ROWS: longs(rowNumbers.map(rowColour)),
    FACE_STRIDES: strides(),
    FACE_SHADES: words(shades.flat()),
    FACE_SCRIPT: script(Array.from({ length: scriptFrames }, (_, frame) => moments[frame] ?? last).filter((each) => each !== undefined)),
    FACE_LEVELS: levelWords(light),
  };
};

export type StillParts = ReturnType<typeof stillParts>;

/** Numbers for face.s. */
export const stillSizes: Readonly<Record<string, number>> = {
  FACE_FRAMES: scriptFrames,
  FACE_SCREEN: memoryOf(new Uint8Array(width * height)).length,
  FACE_COLUMNS: columns,
  FACE_LIGHTS: lightPlaces,
  FACE_STRENGTHS: strengthCount,
  FACE_LEVEL: brightest + 1,
  FACE_LOOKS: lookCount,
  FACE_EYE_PLACE: placeInMemory(leftEye.from, eyeRows.first + 1),
  FACE_EYE_APART: placeInMemory(rightEye.from, 1) - placeInMemory(leftEye.from, 1),
  FACE_EYE_LINES: eyeRows.count,
  FACE_SHAPES: flameCount,
};

/** What the ST shows at a moment, as a capture of the whole monitor sees it. */
export const stillFrame = ({ light, shades, pictures, flames, flameColours, rowColour }: Still, moment: Moment): Frame => {
  const { step, strength, eyes, flame, left, top } = moment;
  const pixels = pictures[eyes] ?? light.picture;
  const shape = flames[flame] ?? [];
  const palettes = rowNumbers.map((row) => [
    0, flameColours[row - (top - 1)] ?? rowColour(row),
    ...Array.from({ length: groups }, (_, group) => shades[strength + (row & 1)]?.[levelAt(light.levels, placeOfRow(step, row), row, group)] ?? 0),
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
      const colour = palettes[Math.min(rows - 1, rowOf(y) + early - (rowOf(y) === busyRow && index >= 8 ? 1 : 0))]?.[index] ?? 0;
      rgb.set([(colour >> 8) * 0x22, ((colour >> 4) & 7) * 0x22, (colour & 7) * 0x22], (y * width + x) * 3);
    }
  }
  return { width, height, rgb };
};
