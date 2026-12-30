/**
 * A solid cross, upside down, that turns and sways: the tables for src/effects/vectors.s, and
 * a model of it that works with the same whole numbers, for the tests. And the text below it. Pure.
 */

import { encodeStrip, stripHeight } from './scroller.ts';
import { encodeTable, sineTable } from './tables.ts';
import { logoPalette } from './uncial.ts';

/** Sixteenths of a pixel, as in the source. */
const [half, side, end, over, under, away, nearest, focus] = [17, 58, 92, -21, -55, 384, 256, 326].map((pixels) => pixels * 16) as
  [number, number, number, number, number, number, number, number];
const middle = { x: 160 * 16 + 8, y: 84 * 16 + 8 } as const;
/** The cross stays above this line, and the text is below it. */
export const vectorsLines = 168;
/** Steps per two pictures, of 1024. Tilt and roll swing: also by how many bits their sine is shifted down. */
const turns = { spin: 11, tilt: 9, roll: 6 } as const;
const far = { tilt: 7, roll: 8 } as const;
const light = [-1800, 2300, 2870] as const;
const one = 16384;
const steps = 1024;

const nearnessAt = (index: number): number => Math.round((one * focus) / (nearest + 4 * index + 2));
const shareOf = (lines: number): number => Math.min(32767, Math.round(32768 / Math.max(1, lines)));

export const vectorsSine = (): Buffer => {
  const turn = sineTable(steps, one);
  return Buffer.concat([turn, turn.subarray(0, turn.length / 4)]);
};
export const vectorsNearness = (): Buffer => encodeTable({ entry: 'word', length: 1024, valueAt: nearnessAt });
export const vectorsShares = (): Buffer => encodeTable({ entry: 'word', length: 256, valueAt: shareOf });

const ramp = [
  0x100, 0x200, 0x200, 0x300, 0x300, 0x400, 0x400, 0x500, 0x510, 0x510, 0x610, 0x610, 0x620, 0x720, 0x721, 0x732,
] as const;

type Vector = readonly [number, number, number];
/** 16384 is 1, rounded down, as `muls`, a shift and `swap` do it. */
export const times = (a: number, b: number): number => Math.floor((a * b) / one);

export const axesAt = (picture: number): readonly [Vector, Vector, Vector] => {
  const sine = (index: number): number => Math.round(one * Math.sin((2 * Math.PI * (index % steps)) / steps));
  const both = (angle: number): readonly [number, number] => [sine(angle + steps), sine(angle + steps + steps / 4)];
  const angleOf = (part: keyof typeof turns): number => Math.floor((picture * turns[part]) / 2);
  const sway = (part: 'tilt' | 'roll'): number => Math.floor(sine(angleOf(part)) / 2 ** far[part]);
  const [[sr, cr], [ss, cs], [st, ct]] = [both(sway('roll')), both(angleOf('spin')), both(sway('tilt'))];
  const [a, b] = [times(st, ss), times(st, cs)];
  return [
    [times(cs, cr) - times(a, sr), times(cs, sr) + times(a, cr), -times(ct, ss)],
    [-times(ct, sr), times(ct, cr), st],
    [times(ss, cr) + times(b, sr), times(ss, sr) - times(b, cr), times(ct, cs)],
  ];
};

type Point = { readonly x: number; readonly y: number };

/** The corner at column 0 to 3, row 0 to 3 from the bottom, back or front. */
const pointsOf = ([right, up, front]: readonly [Vector, Vector, Vector]) =>
  (xi: number, yi: number, zi: number): Point => {
    const place = ([0, 1, 2] as const).map((part) => {
      const [e, u, o, h] = [times(up[part], end), times(up[part], under), times(up[part], over), times(front[part], half)];
      // Two of the ends are the others with the opposite sign.
      const row = [[-(e + h), u - h, o - h, e - h], [-(e - h), u + h, o + h, e + h]][zi]?.[yi] ?? NaN;
      const across = times(right[part], xi === 0 || xi === 3 ? side : half);
      return row + (xi < 2 ? -across : across);
    }) as [number, number, number];
    const nearness = nearnessAt(Math.floor((away - place[2] - nearest) / 4));
    return {
      x: times(place[0], nearness) + middle.x,
      y: Math.floor((middle.y - times(place[1], nearness)) / 16),
    };
  };

type Edge = { readonly from: Point; readonly to: Point };

/** The lines of one side of a face, from its highest corner down: where the edge is in each. */
const sideOf = (corners: readonly Point[], lines: number): readonly number[] =>
  corners.slice(1)
    .map((to, index): Edge => ({ from: corners[index] ?? to, to }))
    .filter(({ from, to }) => to.y > from.y)
    .flatMap(({ from, to }) => {
      const step = Math.floor(((to.x - from.x) * shareOf(to.y - from.y)) / 8);
      return Array.from({ length: to.y - from.y }, (_, line) => Math.floor((from.x * 4096 + line * step) / 65536));
    })
    .slice(0, lines);

type Span = { readonly y: number; readonly from: number; readonly to: number };

const spansOf = (ring: readonly Point[]): readonly Span[] => {
  const heights = ring.map(({ y }) => y);
  const [top, bottom] = [Math.min(...heights), Math.max(...heights)];
  // The first of several, but the loop in the source goes backwards, after the first corner.
  const last = heights.lastIndexOf(top);
  const start = heights[0] === top ? 0 : last;
  const from = [...ring.slice(start), ...ring.slice(0, start + 1)];
  const [left, right] = [sideOf(from, bottom - top), sideOf(from.toReversed(), bottom - top)];
  return left.map((x, line) => ({ y: top + line, from: x, to: right[line] ?? x }));
};

type Face = { readonly colour: 1 | 2 | 3; readonly corners: readonly string[] };

const facesFor = ([x, y, z]: Vector): readonly Face[] => {
  const face = (isSeen: boolean, colour: Face['colour'], corners: string): readonly Face[] =>
    isSeen ? [{ colour, corners: corners.split(' ') }] : [];
  // Where a near arm grows out of the beam its upper or lower side hides the wall, to the pixel. If
  // neither can be seen, rounding may leave a gap.
  const isArmOpen = y > over || y < under;
  const rightArm = [
    ...face(y > over, 2, '220 221 321 320'),
    ...face(y < under, 2, '211 210 310 311'),
    ...face(x > side, 1, '321 311 310 320'),
  ];
  const leftArm = [
    ...face(y > over, 2, '020 021 121 120'),
    ...face(y < under, 2, '011 010 110 111'),
    ...face(x < -side, 1, '020 010 011 021'),
  ];
  return [
    ...(x > half ? [] : rightArm),
    ...(x < -half ? [] : leftArm),
    ...face(x > half, 1, '231 221 220 230'),
    ...face(x > half, 1, '211 201 200 210'),
    ...face(x < -half, 1, '130 120 121 131'),
    ...face(x < -half, 1, '110 100 101 111'),
    ...face(x > half && !isArmOpen, 1, '221 211 210 220'),
    ...face(x < -half && !isArmOpen, 1, '120 110 111 121'),
    ...face(y > end, 2, '130 131 231 230'),
    ...face(y < -end, 2, '101 100 200 201'),
    ...(x > half ? rightArm : []),
    ...(x < -half ? leftArm : []),
    ...face(z > half, 3, '131 121 221 231'),
    ...face(z > half, 3, '111 101 201 211'),
    ...face(z > half, 3, '021 011 111 211 311 321 221 121'),
    ...face(z < -half, 3, '230 220 120 130'),
    ...face(z < -half, 3, '210 200 100 110'),
    ...face(z < -half, 3, '320 310 210 110 010 020 120 220'),
  ];
};

export type VectorsPicture = {
  /** 0 to 3 for each pixel of 320 x 200. */
  readonly pixels: Uint8Array;
  readonly colours: Vector;
  /** Lines of all faces together, for estimates. */
  readonly spans: number;
};

export const vectorsPicture = (picture: number): VectorsPicture => {
  const axes = axesAt(picture);
  const eye = axes.map((axis) => times(axis[2], away)) as [number, number, number];
  const point = pointsOf(axes);
  const faces = facesFor(eye).map(({ colour, corners }) => ({
    colour,
    spans: spansOf(corners.map((name) => point(Number(name[0]), Number(name[1]), Number(name[2])))),
  }));
  const pixels = new Uint8Array(320 * 200);
  faces.forEach(({ colour, spans }) =>
    spans.forEach(({ y, from, to }) => {
      if (to > from) pixels.fill(colour, y * 320 + from, y * 320 + to);
    }));
  const shade = (index: number): number => {
    const [x, y, z] = axes[index] ?? [0, 0, 0];
    const straight = Math.floor((x * light[0] + y * light[1] + z * light[2]) / 65536);
    const seen = (eye[index] ?? 0) < 0 ? -straight : straight;
    return ramp[Math.min(15, Math.floor(Math.max(0, seen + 1024) / 128))] ?? 0;
  };
  return { pixels, colours: [shade(0), shade(1), shade(2)], spans: faces.reduce((sum, { spans }) => sum + spans.length, 0) };
};

type Text = { readonly width: number; readonly height: number; readonly pixels: readonly number[] };

/** Words in the letters of the title, in whole groups of 16 pixels, from this column of the text on. */
const written = (words: string, margin: number, width: number): Text => {
  const strip = encodeStrip(words);
  const columnBytes = stripHeight * 4;
  const colourAt = (x: number, y: number): number => {
    const at = Math.floor(x / 8) * columnBytes + y * 4;
    return [0, 1, 2, 3].reduce((colour, plane) => colour | ((((strip[at + plane] ?? 0) >> (7 - (x % 8))) & 1) << plane), 0);
  };
  const lines = Array.from({ length: stripHeight }, (_, line) => line);
  const columns = Array.from({ length: (strip.length / columnBytes) * 8 }, (_, x) => x)
    .filter((x) => lines.some((y) => colourAt(x, y) !== 0));
  const [left, right] = [columns[0] ?? 0, columns.at(-1) ?? 0];
  return {
    width,
    height: textHeight,
    pixels: Array.from({ length: width * textHeight }, (_, index) => {
      const x = (index % width) - margin;
      return x < 0 || x > right - left ? 0 : colourAt(left + x, Math.floor(index / width));
    }),
  };
};

const [textWidth, textHeight, textMargin] = [224, 31, 13];
/** Below the cross: what is there, and what it says for a moment. */
const texts = [written('HAIL SATAN', textMargin, textWidth), written('HAIL TANIS', textMargin, textWidth)] as const;
/** The first group of 16 pixels in which the two differ. */
export const solidOther = 6;
export const solidTexts: readonly Text[] = texts;

const encodeText = ({ width, height, pixels }: Text, from: number): Buffer => {
  const groups = width / 16 - from;
  return encodeTable({
    entry: 'word',
    length: groups * 4 * height,
    valueAt: (index) => {
      const [line, inLine] = [Math.floor(index / (groups * 4)), index % (groups * 4)];
      const [group, plane] = [from + Math.floor(inLine / 4), inLine % 4];
      const start = line * width + group * 16;
      // The 16 bits as a signed number.
      return pixels.slice(start, start + 16).reduce((word, colour) => (word << 1) | ((colour >> plane) & 1), 0) << 16 >> 16;
    },
  });
};
/** The whole text, and then what is different in the other one. */
export const encodeSolidText = (): Buffer => Buffer.concat([encodeText(texts[0], 0), encodeText(texts[1], solidOther)]);

// The cross throws its light on the letters.
const lights = 16;
/** The level at which the letters look as they do on the title. */
const asDrawn = 11;
/** The colours of the letters in the logo's palette. */
const metal = { from: 7, count: 8 } as const;

const litColour = (colour: number, level: number): number => {
  const part = 0.4 + 0.6 * Math.min(1, level / asDrawn);
  const heat = Math.max(0, level - asDrawn) / (lights - 1 - asDrawn);
  const lit = (component: number, more: number): number => Math.min(7, Math.round(component * part + heat * more));
  return (lit(colour >> 8, 2) << 8) | (lit((colour >> 4) & 7, 1) << 4) | lit(colour & 7, 1.5);
};
const litText = (level: number): readonly number[] =>
  logoPalette.slice(metal.from, metal.from + metal.count).map((colour) => litColour(colour, level));

/** 16 levels of 8 words. */
export const solidLights = (): Buffer =>
  encodeTable({
    entry: 'word',
    length: lights * metal.count,
    valueAt: (index) => litText(Math.floor(index / metal.count))[index % metal.count] ?? 0,
  });

/** What the walls of the cross that face to the side catch, or those to the front. The top's light goes up. */
const wantedLight = (picture: number): number => {
  const axes = axesAt(picture);
  const caught = [axes[0], axes[2]].map((axis) => {
    const straight = Math.floor((axis[0] * light[0] + axis[1] * light[1] + axis[2] * light[2]) / 65536);
    return times(axis[2], away) < 0 ? -straight : straight;
  });
  return Math.min(lights - 1, Math.max(0, Math.floor(Math.max(...caught) / 64)));
};
/** Never more than a level from one picture to the next. */
const lightOf = (picture: number): number =>
  Array.from({ length: picture }, (_, index) => index + 1).reduce(
    (level, now) => level + Math.sign(wantedLight(now) - level),
    wantedLight(0),
  );

/** The frame of the tune in which the letters are struck: a snare. */
export const twistFrame = 3798;
/** The frame of the tune in which picture 0 is seen. A test sees to it that this is so. */
export const solidBegins = 3573;
/** For each picture from then on: which lines have the other text, the first one in the highest bit. */
const torn = [0xf0f00ff0, 0x0ff0f00f, 0xccf333cc] as const;
export const twist: readonly number[] = [...torn, ...Array<number>(12).fill(0xffffffff), ...torn.toReversed()];

// Bad reception.
type Band = { readonly top: number; readonly lines: number };
export type Break = {
  readonly picture: number;
  /** Not 0: there is nothing but noise, from this page of 256 bytes on. */
  readonly snow: number;
  /** The page from which the bands have their noise. */
  readonly noise: number;
  readonly bands: readonly [Band, Band];
};

/** From which picture on, how many, and which of these are only noise. Half of them are on a beat. */
const bursts: readonly { readonly from: number; readonly count: number; readonly snow?: readonly [number, number] }[] = [
  { from: 38, count: 4 },
  { from: 54, count: 3 },
  { from: 76, count: 3 },
  { from: 94, count: 9, snow: [97, 100] },
  { from: 139, count: 4 },
  { from: 163, count: 3 },
  { from: 182, count: 5 },
  { from: 222, count: 8 },
  { from: 239, count: 5 },
  { from: 264, count: 9, snow: [267, 270] },
  { from: 293, count: 3 },
  { from: 310, count: 5 },
  { from: 331, count: 5 },
  { from: 353, count: 3 },
  { from: 374, count: 10, snow: [378, 381] },
  { from: 403, count: 4 },
];
/** 0 to `range` - 1, by chance, but the same in every build. */
export const chance = (picture: number, which: number, range: number): number => {
  const mixed = Math.imul(picture * 8 + which + 1, 0x9e3779b1);
  return ((Math.imul(mixed ^ (mixed >>> 15), 0x85ebca6b) >>> 16) * range) >>> 16;
};

/** A broad band that goes down the picture, as interference does, and a narrow one anywhere. */
export const breaks: readonly Break[] = bursts.flatMap(({ from, count, snow }) =>
  Array.from({ length: count }, (_, index): Break => {
    const picture = from + index;
    const isSnow = snow !== undefined && picture >= snow[0] && picture < snow[1];
    const broad = 8 + chance(picture, 0, 25);
    const narrow = 2 + chance(picture, 1, 9);
    const top = (chance(from, 2, vectorsLines) + index * (7 + chance(from, 3, 12))) % (vectorsLines - broad);
    return {
      picture,
      snow: isSnow ? 1 + ((chance(from, 4, 15) + 4 * index) % 15) : 0,
      noise: chance(picture, 5, 16),
      bands: isSnow
        ? [{ top: 0, lines: 0 }, { top: 0, lines: 0 }]
        : [{ top, lines: broad }, { top: chance(picture, 6, vectorsLines - narrow), lines: narrow }],
    };
  }));

/** For the ST: 8 bytes each, and the number of a picture that never comes. */
export const solidBreaks = (): Buffer =>
  Buffer.concat([
    ...breaks.map(({ picture, snow, noise, bands }) =>
      Buffer.from([picture >> 8, picture & 255, snow, noise, ...bands.flatMap(({ top, lines }) => [top, lines])])),
    Buffer.from([0xff, 0xff]),
  ]);

/** The groups of 16 pixels, two bits each: 0, or colour 5 or 6. The same numbers as solid_noise. */
const noiseColours: Uint8Array = ((): Uint8Array => {
  const colours = new Uint8Array(1024 * 16);
  let [one, other] = [0x5afec0de, 0x13579bdf];
  for (let group = 0; group < 1024; group += 1) {
    one = (((one << 5) | (one >>> 27)) + other) | 0;
    other ^= one;
    for (let x = 0; x < 16; x += 1) {
      const isLit = ((one >> (15 - x)) & 1) === 1;
      colours[group * 16 + x] = isLit ? 6 - ((one >>> (31 - x)) & 1) : 0;
    }
  }
  return colours;
})();
const noiseAt = (page: number, x: number, line: number): number =>
  noiseColours[(page * 512 + line * 320 + x) % noiseColours.length] ?? 0;
/** Colours 4 to 6. */
const whites = [0x666, 0x777, 0x444] as const;

/** The picture as it arrives. */
const received = (pixels: Uint8Array, picture: number): Uint8Array => {
  const found = breaks.find((one) => one.picture === picture);
  if (found === undefined) return pixels;
  const { snow, noise, bands: [broad, narrow] } = found;
  if (snow !== 0) return pixels.map((_, index) => noiseAt(snow, index % 320, Math.floor(index / 320)));
  const all = Uint8Array.from(pixels);
  [{ ...broad, before: 0 }, { ...narrow, before: broad.lines }].forEach(({ top, lines, before }) => {
    for (let index = 0; index < lines * 320; index += 1) {
      const isLit = noiseAt(noise, index % 320, before + Math.floor(index / 320)) !== 0;
      all[top * 320 + index] = (pixels[top * 320 + index] ?? 0) + (isLit ? 4 : 0);
    }
  });
  return all;
};

export type SolidPicture = { readonly pixels: Uint8Array; readonly palette: readonly number[] };

/** What src/effects/solid.s shows: the cross, the text, and the noise over both. `struck`: the picture with which the twist begins. */
export const solidPicture = (picture: number, struck = Infinity): SolidPicture => {
  const { pixels, colours } = vectorsPicture(picture);
  const lines = twist[picture - struck];
  const letters = litText(lines !== undefined && lines !== 0xffffffff ? lights - 1 : lightOf(picture));
  const all = Uint8Array.from(pixels);
  Array.from({ length: textHeight }, (_, line) => line).forEach((line) => {
    const { pixels: text } = texts[((lines ?? 0) >>> (31 - line)) & 1] ?? texts[0];
    all.set(text.slice(line * textWidth, (line + 1) * textWidth), (vectorsLines + line) * 320 + (320 - textWidth) / 2);
  });
  return {
    pixels: received(all, picture),
    palette: Array.from({ length: 16 }, (_, index) =>
      colours[index - 1] ?? whites[index - 4] ?? letters[index - metal.from] ?? 0),
  };
};
