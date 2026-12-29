/**
 * The letters of the logo: each is a strip of polished steel, folded flat wherever it turns, as one folds
 * a strip of paper. A fold is square to the line that halves the corner. After it the strip shows
 * its other side and lies on what came before. Its ends are cut to a point. Pure.
 */

import { lowRes } from './planar.ts';

/** The middle line of each strip, "x,y x,y ...", and how wide the letter is. Letters are 66 high. */
type Letter = { readonly width: number; readonly strips: readonly string[] };

const letters: Readonly<Record<string, Letter>> = {
  S: { width: 42, strips: ['43,4 9,8 5,29 37,37 35,58 -3,64'] },
  P: { width: 41, strips: ['3,69 8,7 36,12 37,31 -1,42'] },
  I: { width: 15, strips: ['11,2 4,68'] },
  R: { width: 43, strips: ['2,69 8,7 35,12 36,29 11,38 47,68'] },
  T: { width: 42, strips: ['22,9 18,69', '-3,13 43,5'] },
  O: { width: 48, strips: ['26,11 7,20 4,46 24,64 42,48 42,23 13,2'] },
  F: { width: 38, strips: ['3,63 8,8 41,3', '-3,42 31,35'] },
  D: { width: 46, strips: ['9,60 10,6 41,20 39,46 -4,65'] },
  M: { width: 70, strips: ['0,65 9,6 34,43 60,6 69,65'] },
};

export type FoldedWord = {
  readonly text: string;
  readonly middle: number;
  readonly top: number;
  readonly scale: number;
  /** Between the letters, before scaling. */
  readonly gap: number;
};

type Point = readonly [x: number, y: number];
/** How far a point is inside of a straight edge. */
type Edge = (x: number, y: number) => number;
/** A piece of the strip between two folds. */
type Panel = {
  readonly from: Point;
  readonly along: Point;
  readonly length: number;
  readonly half: number;
  readonly folds: readonly Edge[];
  readonly cuts: readonly Edge[];
  /** How many folds there are before it. */
  readonly index: number;
  readonly box: { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };
};

const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const unit = ([x, y]: Point): Point => [x / Math.hypot(x, y), y / Math.hypot(x, y)];
const edge = (at: Point, inwards: Point): Edge => (x, y) => (x - at[0]) * inwards[0] + (y - at[1]) * inwards[1];

/** How slanted an end is. */
const slant = 1.15;

const panelsOf = (points: readonly Point[], half: number): readonly Panel[] => {
  const ways = points.slice(1).map((to, index) => unit(minus(to, points[index] ?? to)));
  /** The inner side of the fold before this panel. */
  const fold = (index: number): readonly Edge[] => {
    const [before, after, at] = [ways[index - 1], ways[index], points[index]];
    return before && after && at ? [edge(at, unit(minus(after, before)))] : [];
  };
  return ways.map((along, index) => {
    const [from, to]: readonly [Point, Point] = [points[index] ?? [0, 0], points[index + 1] ?? [0, 0]];
    const [dx, dy] = along;
    const reach = half * 2.6;
    return {
      from,
      along,
      length: Math.hypot(...minus(to, from)),
      half,
      folds: [...fold(index), ...fold(index + 1)],
      cuts: [
        ...(index === 0 ? [edge(from, unit([dx + dy * slant, dy - dx * slant]))] : []),
        ...(index === ways.length - 1 ? [edge(to, unit([-dx - dy * slant, -dy + dx * slant]))] : []),
      ],
      index,
      box: {
        left: Math.min(from[0], to[0]) - reach, right: Math.max(from[0], to[0]) + reach,
        top: Math.min(from[1], to[1]) - reach, bottom: Math.max(from[1], to[1]) + reach,
      },
    };
  });
};

const clamp = (value: number): number => Math.min(1, Math.max(0, value));
const bump = (value: number, centre: number, width: number): number => Math.exp(-(((value - centre) / width) ** 2));
/** From 0 to 1 between two places. */
const rise = (value: number, from: number, to: number): number => clamp((value - from) / (to - from));

/** How far a place is inside of a panel, in pixels; and from its folds and its sides alone. */
const within = ({ from, along: [dx, dy], half, folds, cuts }: Panel, x: number, y: number) => {
  const across = (y - from[1]) * dx - (x - from[0]) * dy;
  const fold = Math.min(...folds.map((each) => each(x, y)), Infinity);
  const cut = Math.min(...cuts.map((each) => each(x, y)), Infinity);
  return { across, fold, cut, inside: Math.min(half - Math.abs(across), fold, cut) };
};

/** The light comes from above, a little from the left. */
const light: Point = unit([-0.5, -0.87]);

/** What the steel mirrors, 0 to 1. */
const shine = (panel: Panel, x: number, y: number, scale: number): number => {
  const { from, along: [dx, dy], length, half, index } = panel;
  const { across, fold, cut, inside } = within(panel, x, y);
  const [far, side] = [((x - from[0]) * dx + (y - from[1]) * dy) / length, across / half];
  const isFront = index % 2 === 0;
  // The rim: bright where it is turned to the light, dark elsewhere.
  const rim = Math.max(0.9, 1.15 * scale);
  if (inside < rim) {
    const isSide = half - Math.abs(across) <= Math.min(fold, cut);
    const facing = isSide ? Math.sign(across) * (-dy * light[0] + dx * light[1]) : fold < cut ? 0.55 : 0.2;
    return facing > 0.12 ? 0.74 + 0.3 * facing * (0.6 + 0.4 * Math.sin(far * 5 + index)) : 0.1;
  }
  // The front is turned to the light, the more so the steeper it goes; the back away from it.
  const facing = isFront ? 0.52 + 0.24 * Math.abs(dy) - 0.1 * dx : 0.3 + 0.22 * Math.abs(dx) + 0.08 * dy;
  // Two sharp streaks of glare run over it at an angle, each with a hard edge and a soft one.
  const place = far * (length / (30 * scale)) + side * 0.34 * (isFront ? 1 : -1) + index * 0.37;
  const turn = place - Math.floor(place);
  const glare = rise(turn, 0.02, 0.5) * (turn < 0.5 ? 1 : 0) + 0.8 * (turn > 0.57 && turn < 0.66 ? 1 : 0);
  // It is never quite flat: from one end to the other it turns to the light or away from it.
  const bent = 0.17 * Math.cos(far * Math.PI) * (index % 4 < 2 ? 1 : -1);
  // Behind the soft edge it mirrors the dark.
  const dark = 0.34 * bump(turn, 0.02, 0.13) + 0.34 * bump(turn, 1.02, 0.13) + 0.2 * bump(turn, 0.535, 0.03);
  const body = 0.1 + 0.46 * facing + bent + (0.12 + 0.6 * facing) * glare ** 1.7 - dark;
  // Next to a fold the steel is still round.
  const round = 0.5 * bump(fold / scale, 2.6, 1.7) - 0.28 * bump(fold / scale, 7, 2.6);
  // No black of its own: that is for the lines around it.
  return Math.max(0.03, clamp(body + round));
};

/** Pixels are looked at in this many places each way. */
const fine = 4;

export type Steel = {
  /** The colours of the metal from dark to light. */
  readonly ramp: readonly number[];
  readonly outline: number;
};

/** Every pixel's colour, or -1 where there is no steel. */
export const steel = (
  { text, middle, top, scale, gap }: FoldedWord,
  { ramp, outline }: Steel,
  { width, height }: { readonly width: number; readonly height: number } = lowRes,
): Int8Array => {
  const picture = new Int8Array(width * height).fill(-1);
  const widths = [...text].map((character) => (letters[character]?.width ?? 20) + gap);
  const total = widths.reduce((sum, each) => sum + each, -gap);
  const shade = (value: number, x: number, y: number): number => {
    const place = clamp(value) * (ramp.length - 1);
    const rest = place - Math.floor(place);
    const isUp = rest > 0.72 || (rest > 0.36 && (x + y) % 2 === 0);
    return ramp[Math.floor(place) + (isUp ? 1 : 0)] ?? outline;
  };
  const drawPanel = (panel: Panel): void => {
    const { left, right, top: above, bottom } = panel.box;
    const lines = Array.from({ length: Math.ceil(bottom - above) }, (_, index) => Math.floor(above) + index)
      .filter((y) => y >= 0 && y < height);
    const columns = Array.from({ length: Math.ceil(right - left) }, (_, index) => Math.floor(left) + index)
      .filter((x) => x >= 0 && x < width);
    const cells = lines.flatMap((y) => columns.map((x) => {
      const places = Array.from({ length: fine * fine }, (_, index) =>
        [x + ((index % fine) + 0.5) / fine, y + (Math.floor(index / fine) + 0.5) / fine] as const);
      const inside = places.filter(([px, py]) => within(panel, px, py).inside >= 0);
      const isSteel = inside.length * 2 >= places.length;
      return {
        at: y * width + x, x, y, isSteel,
        near: isSteel ? 0 : -within(panel, x + 0.5, y + 0.5).inside,
        /** Its shadow falls down and to the right. */
        shadow: within(panel, x + 0.5 - 2.6 * scale, y + 0.5 - 3.2 * scale).inside >= 0,
        value: isSteel ? inside.reduce((sum, [px, py]) => sum + shine(panel, px, py, scale), 0) / inside.length : 0,
      };
    }));
    // What lies under it: a dark line around the panel, and the shadow.
    cells.filter(({ isSteel }) => !isSteel).forEach(({ at, near, shadow, x, y }) => {
      const under = picture[at] ?? -1;
      if (near < 1.1) picture[at] = outline;
      else if (shadow && under >= 0 && under !== outline) {
        const place = ramp.indexOf(under);
        picture[at] = shade((place / (ramp.length - 1)) * 0.3, x, y);
      }
    });
    cells.filter(({ isSteel }) => isSteel).forEach(({ at, value, x, y }) => {
      picture[at] = shade(value, x, y);
    });
  };
  [...text].forEach((character, index) => {
    const left = middle + (widths.slice(0, index).reduce((sum, each) => sum + each, 0) - total / 2) * scale;
    (letters[character]?.strips ?? []).forEach((strip) => {
      const points = strip.split(' ').map((point): Point => {
        const [x = NaN, y = NaN] = point.split(',').map(Number);
        return [left + x * scale, top + y * scale];
      });
      panelsOf(points, 6.6 * scale).forEach(drawPanel);
    });
  });
  return picture;
};
