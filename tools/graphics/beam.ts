/**
 * How src/effects/title.s beams the letters of the logo onto its seal, two lines of a letter at a
 * time. A pair of lines is on its way for `flight` frames: a ghost of the lower line sways from side
 * to side, less and less, in one plane only, so that it has the violet and the white of the
 * seal's light. Then both lines are there in their metal. In every frame one more pair
 * sets out, scattered over the letter. Pure.
 */

import { allOpen, lineBytes, visible } from './overscan.ts';
import type { Indexed } from './planar.ts';
import { inTitle, titlePicture } from './title.ts';

/** The frame of the title in which the first pair sets out. BEAM_START in title.s. */
export const beamStart = 25;
/** Frames from setting out to landing. BEAM_FLIGHT in title.s. */
export const flight = 16;
/** Pixels a ghost sways to each side at first. */
const reach = 12;
/** Words a ghost is drawn into. */
const ghostWords = 5;
/** Groups of four planes a line of a letter is in, at most. */
const letterGroups = 4;
const pairLines = 2;

/** What is beamed as one: its columns in the logo, edges included, and its lines. */
type Cell = { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };
const row = (top: number, bottom: number, columns: readonly (readonly [number, number])[]): readonly Cell[] =>
  columns.map(([left, right]) => ({ left, right, top, bottom }));

/**
 * Every letter, in the order in which they come. The M is too wide and comes in halves. Where the tips of
 * two letters pass each other, a tip comes with the letter whose columns it is in.
 */
export const cells: readonly Cell[] = [
  ...row(0, 75, [[10, 63], [64, 111], [112, 133], [134, 183], [184, 199], [200, 255], [256, 307]]),
  ...row(78, 121, [[70, 104], [212, 251]]),
  ...row(122, 199, [[32, 95], [96, 150], [151, 203], [204, 241], [242, 283]]),
];

type Pair = { readonly cell: Cell; readonly line: number };

const divisor = (a: number, b: number): number => (b === 0 ? a : divisor(b, a % b));

const pairsOf = ({ top, bottom }: Cell): number => (bottom - top + 1) / pairLines;
/** From one pair to the next: far away, and so that every one has its turn. */
const stepOf = (cell: Cell): number => {
  const [count, about] = [pairsOf(cell), Math.round(pairsOf(cell) * 0.382)];
  return Array.from({ length: count }, (_, more) => about + more).find((each) => divisor(each, count) === 1) ?? 1;
};

/**
 * The pairs of a letter in the order in which they set out. It is the same for all letters of a
 * word. So nothing else is on its way in the same lines, except further away than it sways.
 */
const scattered = (cell: Cell): readonly Pair[] => {
  const [count, step] = [pairsOf(cell), stepOf(cell)];
  return Array.from({ length: count }, (_, index) => ({ cell, line: cell.top + pairLines * ((index * step) % count) }));
};
export const pairs: readonly Pair[] = cells.flatMap(scattered);

/** The steps of the beam: in step 0 the first pair sets out, and after the last one all is there. */
export const beamSteps = pairs.length + flight + 1;

const at = ({ pixels }: Indexed, x: number, y: number): number =>
  pixels[(y + inTitle.top) * visible.width + x + inTitle.left] ?? 0;
const isMetal = (colour: number): boolean => colour >= 8 && colour < 15;

const letters = titlePicture();
const bare = titlePicture(false);

/** Where the metal of a letter begins. */
const metalLeft = ({ left, right, top, bottom }: Cell): number =>
  Array.from({ length: right - left + 1 }, (_, index) => left + index).find((x) =>
    Array.from({ length: bottom - top + 1 }, (_, index) => top + index).some((y) => isMetal(at(letters, x, y)))) ?? left;
const metal = new Map(cells.map((cell) => [cell, metalLeft(cell)] as const));
const metalOf = (cell: Cell): number => metal.get(cell) ?? cell.left;

/** The word in which the drawing of a ghost begins: a shift to the left is not possible. */
const boxOf = (cell: Cell): number => Math.floor((metalOf(cell) - reach - 1) / 16);
const firstGroup = (cell: Cell): number => Math.floor(cell.left / 16);

const phases = 64;
/** The wave: it is as long as 42 2/3 lines, and goes by in 21 1/3 frames, which is one beat. */
const phaseOf = (line: number): number => Math.floor((line * 3) / 2) % phases;
const phasesPerFrame = 3;

const sway = (age: number, phase: number): number =>
  Math.round(reach * (1 - age / flight) ** 0.8 * Math.sin((2 * Math.PI * phase) / phases));

/** The logo as the beam has it on the screen after a step. */
export const beamed = (step: number): Indexed => {
  if (step >= beamSteps) return letters;
  const pixels = [...bare.pixels];
  const put = (x: number, y: number, change: (colour: number) => number): void => {
    const index = (y + inTitle.top) * visible.width + x + inTitle.left;
    pixels[index] = change(pixels[index] ?? 0);
  };
  pairs.forEach(({ cell, line }, index) => {
    const age = step - index;
    if (age < flight) return;
    for (let y = line; y < line + pairLines; y += 1)
      for (let x = cell.left; x <= cell.right; x += 1) put(x, y, () => at(letters, x, y));
  });
  pairs.forEach(({ cell, line }, index) => {
    const age = step - index;
    if (age < 0 || age >= flight) return;
    const away = sway(age, (phaseOf(line + 1) + step * phasesPerFrame) % phases);
    const end = (boxOf(cell) + ghostWords) * 16;
    for (let x = metalOf(cell); x <= cell.right; x += 1)
      if (isMetal(at(letters, x, line + 1)) && x + away < end) put(x + away, line + 1, (colour) => colour | 4);
  });
  return { ...letters, pixels };
};

const words = (values: readonly number[]): Buffer => {
  const buffer = Buffer.alloc(values.length * 2);
  values.forEach((value, index) => buffer.writeUInt16BE(value & 0xffff, index * 2));
  return buffer;
};
const range = (count: number): readonly number[] => Array.from({ length: count }, (_, index) => index);
const bits = (count: number, isSet: (bit: number) => boolean): number =>
  range(count).reduce((word, bit) => (word << 1) | (isSet(bit) ? 1 : 0), 0);

const groupsOf = (cell: Cell): number => Math.floor(cell.right / 16) - firstGroup(cell) + 1;
const isInside = ({ left, right }: Cell, x: number): boolean => x >= left && x <= right;

/**
 * What the letters hide, as title_init reads it: letter by letter, line by line, for each group of
 * 16 pixels planes 0 to 2. Where the letter changes nothing the bits are 0.
 */
const hidden: readonly number[] = cells.flatMap((cell) =>
  range(cell.bottom - cell.top + 1).flatMap((down) => range(groupsOf(cell)).flatMap((group) =>
    range(3).map((plane) => bits(16, (bit) => {
      const [x, y] = [(firstGroup(cell) + group) * 16 + bit, cell.top + down];
      const colour = at(bare, x, y);
      return isInside(cell, x) && at(letters, x, y) !== colour && ((colour >> plane) & 1) === 1;
    })))));

/** Those words that are not 0, */
export const hiddenWords = (): Buffer => words(hidden.filter((word) => word !== 0));
/** and a bit for every word there is: whether it is one of them. */
export const hiddenBits = (): Buffer =>
  words(range(Math.ceil(hidden.length / 16)).map((index) => bits(16, (bit) => (hidden[index * 16 + bit] ?? 0) !== 0)));

/** Places in the title's memory count from here, so that a signed word reaches all of the logo. */
const placeMiddle = 0x8000;
/** In the copy of plane 2 a line is this long. */
const copyBytes = 40;

/** The letters as title_init needs them: BEAM_CELL_* in title.s says what is what. */
export const beamCells = (): Buffer =>
  words(cells.flatMap((cell) => {
    const [group, box, metalAt] = [firstGroup(cell), boxOf(cell), metalOf(cell)];
    return [
      groupsOf(cell) - 1,
      pairsOf(cell),
      stepOf(cell),
      160 + (inTitle.top - 1 + cell.top) * lineBytes(allOpen) + 24 + group * 8 - placeMiddle,
      // From the first group of a pair to plane 2 of the ghost in the line below.
      lineBytes(allOpen) + (box - group) * 8 + 4,
      cell.top * copyBytes + group * 2,
      copyBytes + (box - group) * 2,
      cell.top,
      metalAt - box * 16 - 1,
      metalAt - group * 16,
      ...range(letterGroups).map((index) => bits(16, (bit) => isInside(cell, (group + index) * 16 + bit))),
    ];
  }));

/** How far a ghost sways: for every age all places in the wave, and these twice. The oldest is first. */
export const beamSway = (): Buffer =>
  Buffer.from(range(flight).flatMap((younger) =>
    range(2 * phases).map((phase) => sway(flight - 1 - younger, phase % phases) & 0xff)));
