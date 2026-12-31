/**
 * The cross in the stars of src/effects/stars.s. It is never drawn. It grows from the middle,
 * upside down, and what shows it is the stars: those behind it are gone, and at its edge
 * they are thrown off to all sides. Pure.
 *
 * The effect has the stars of 16 pictures in lists. In every frame a few of those of the
 * picture that is drawn next are changed: `crossProgram` says which.
 */

import { allOpen, lineBytes } from './overscan.ts';
import { middle, pictures, starsAt } from './stars.ts';
import type { Star } from './stars.ts';
import { encodeTable } from './tables.ts';

/** In frames of the effect: when it begins to grow, for how long, and the last one with changes. */
export const crossTimes = { start: 874, growing: 210, end: 1096 } as const;
/** Changes in a frame: stars that go, and stars that get another place. */
export const changesPerFrame = { gone: 64, moved: 40 } as const;
const starsPerTurn = 60;

/** Its size in the end, in pixels from the middle of the screen. */
const size = { up: 112, down: 62, side: 60, half: 15 } as const;

/** Whether a place, from the middle of the screen, is behind a cross of this scale. */
const isBehind = (x: number, y: number, scale: number): boolean =>
  (Math.abs(x) < size.half * scale && y > -size.up * scale && y < size.down * scale) ||
  (Math.abs(x) < size.side * scale && Math.abs(y) < size.half * scale);

const fromMiddle = ({ x, y }: Star): readonly [number, number] => [x + 0.5 - middle.x, y + 0.5 - middle.y];
export const isBehindCross = (star: Star, scale: number): boolean => isBehind(...fromMiddle(star), scale);

/** How large it is in a frame, 0 to 1: evenly. */
export const crossScale = (frame: number): number =>
  Math.min(1, Math.max(0, (frame - crossTimes.start + 1) / crossTimes.growing));

type Point = readonly [x: number, y: number];
const outline: readonly Point[] = [
  [size.half, -size.up], [size.half, -size.half], [size.side, -size.half], [size.side, size.half], [size.half, size.half], [size.half, size.down],
  [-size.half, size.down], [-size.half, size.half], [-size.side, size.half], [-size.side, -size.half], [-size.half, -size.half], [-size.half, -size.up],
];

/** Sparks: stars that fly off the edge at one place of it, over and over, each for `life` frames. */
const life = 32;
const sources = 150;
/** A spark flies off the edge as it will be so many frames later, and so does not have to be moved again so soon. */
const lead = 64;
type Source = { readonly at: Point; readonly out: Point; readonly start: number; readonly reach: number; readonly aside: number };

const fraction = (value: number): number => value - Math.floor(value);
const scatter = (index: number): number => fraction(Math.sin(index * 91.7 + 47.3) * 24634.6345);

/** Any first few of them are spread evenly over the outline. */
const allSources: readonly Source[] = (() => {
  const sides = outline.map((from, index) => {
    const to = outline[(index + 1) % outline.length] ?? from;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    // The four ends are the shortest sides, and need them most.
    return { from, to, length, share: length === 2 * size.half ? 2 * length : length };
  });
  const total = sides.reduce((sum, { share }) => sum + share, 0);
  return Array.from({ length: sources }, (_, index) => {
    const along = fraction((index + 0.5) * 0.618034) * total;
    const { side, rest } = sides.reduce<{ side: (typeof sides)[number] | undefined; rest: number }>(
      (found, each) =>
        found.side !== undefined ? found : found.rest < each.share ? { side: each, rest: (found.rest * each.length) / each.share } : { side: undefined, rest: found.rest - each.share },
      { side: undefined, rest: along },
    );
    const { from, to, length } = side ?? { from: outline[0] ?? [0, 0], to: outline[1] ?? [0, 0], length: 1 };
    const [dx, dy] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    return {
      at: [from[0] + dx * rest, from[1] + dy * rest] as const,
      out: [dy, -dx] as const,
      start: Math.floor(scatter(index) * pictures),
      reach: 8 + 14 * scatter(index + 500),
      aside: 22 * (scatter(index + 900) - 0.5),
    };
  });
})();

/** Where a spark is at an age, off a cross of this scale. */
const sparkAt = ({ at, out, reach, aside }: Source, age: number, scale: number): Star => {
  const flown = age / life;
  const away = 1 + reach * (1 - (1 - flown) ** 2);
  const place = (turn: number): Point => [
    at[0] * scale + out[0] * away - out[1] * aside * flown * turn,
    at[1] * scale + out[1] * away + out[0] * aside * flown * turn,
  ];
  // Not into the other beam.
  const [x, y] = isBehind(...place(1), scale) ? place(-1) : place(1);
  return { x: Math.floor(x + middle.x), y: Math.floor(y + middle.y), isBright: flown < 0.7 };
};

/** At what scale the cross reaches a star. */
const reachedAt = (star: Star): number => {
  const [x, y] = fromMiddle(star);
  return Math.min(
    Math.max(Math.abs(x) / size.half, y < 0 ? -y / size.up : y / size.down),
    Math.max(Math.abs(x) / size.side, Math.abs(y) / size.half),
  );
};

/**
 * For each turn of a picture, one in 16 frames, its stars that go. Never too many: those that
 * would be go a turn earlier.
 */
const goingFrom = (picture: number): readonly (readonly number[])[] => {
  const turns = Array.from({ length: Math.ceil((crossTimes.end - crossTimes.start) / pictures) }, (_, turn) =>
    crossScale(crossTimes.start + ((picture - crossTimes.start) & (pictures - 1)) + turn * pictures));
  const reached = starsAt(picture).map((star, index) => ({ index, scale: reachedAt(star) })).filter(({ scale }) => scale < 1)
    .toSorted((a, b) => a.scale - b.scale);
  const until = (turn: number): number => reached.filter(({ scale }) => scale < (turns[turn] ?? 0)).length;
  const ends = turns.reduceRight<readonly number[]>((later, _, turn) => {
    const next = later[0];
    return [Math.max(until(turn), next === undefined ? 0 : next - starsPerTurn), ...later];
  }, []);
  return ends.map((end, turn) => reached.slice(turn === 0 ? 0 : ends[turn - 1], end).map(({ index }) => index));
};

export type Change = {
  /** Stars, by their place in the list, that are not drawn any more. */
  readonly gone: readonly number[];
  readonly moved: readonly { readonly star: number; readonly to: Star }[];
};

/** For each frame from the start, what changes in the lists of that frame's picture. */
export const crossProgram = (): readonly Change[] => {
  type Spark = { readonly star: number; readonly to: Star; readonly scale: number };
  type Picture = { readonly free: readonly number[]; readonly sparks: ReadonlyMap<number, Spark> };
  const all: Picture[] = Array.from({ length: pictures }, () => ({ free: [], sparks: new Map() }));
  const going = Array.from({ length: pictures }, (_, picture) => goingFrom(picture));
  return Array.from({ length: crossTimes.end - crossTimes.start }, (_, index) => {
    const frame = crossTimes.start + index;
    const { free, sparks } = all[frame % pictures] ?? { free: [], sparks: new Map<number, Spark>() };
    const [scale, later] = [crossScale(frame), crossScale(frame + lead)];
    const lost = [...sparks].filter(([, { to }]) => isBehindCross(to, scale));
    const covered = going[frame % pictures]?.[Math.floor(index / pictures)] ?? [];
    const wanted = Array.from({ length: Math.round(sources * later) * (life / pictures) }, (_, key) => key)
      .map((key) => ({ key, old: sparks.get(key) }))
      .map(({ key, old }) => ({ key, old, need: old === undefined ? 2 : isBehindCross(old.to, scale) ? 3 : later - old.scale }))
      .filter(({ need }) => need > 0.0001)
      .toSorted((a, b) => b.need - a.need)
      .slice(0, changesPerFrame.moved);
    const pool = [...covered, ...free];
    const { moved, used } = wanted.reduce<{ moved: readonly (Spark & { key: number })[]; used: number }>(
      (done, { key, old }) => {
        const star = old?.star ?? pool[done.used];
        const source = allSources[key >> 1];
        if (star === undefined || source === undefined) return done;
        const age = ((frame + source.start) % pictures) + (key % (life / pictures)) * pictures;
        return { moved: [...done.moved, { key, star, to: sparkAt(source, age, later), scale: later }], used: done.used + (old === undefined ? 1 : 0) };
      },
      { moved: [], used: 0 },
    );
    const movedKeys = new Set(moved.map(({ key }) => key));
    const ended = lost.filter(([key]) => !movedKeys.has(key));
    const kept = new Map([...sparks].filter(([key]) => !ended.some(([each]) => each === key)));
    const gone = [...covered.slice(used), ...ended.map(([, { star }]) => star)];
    if (gone.length > changesPerFrame.gone) throw new Error(`frame ${frame}: ${gone.length} stars go at once`);
    all[frame % pictures] = {
      free: [...pool.slice(used), ...ended.map(([, { star }]) => star)],
      sparks: new Map([...kept, ...moved.map(({ key, ...spark }) => [key, spark] as const)]),
    };
    return { gone, moved: moved.map(({ star, to }) => ({ star, to })) };
  });
};

/** The stars as the effect draws them in a frame, with the cross: what the tests hold it to. */
export const starsWithCross = (frame: number, program: readonly Change[]): readonly Star[] => {
  const changed = program.reduce<ReadonlyMap<number, Star | undefined>>(
    (now, { gone, moved }, index) =>
      crossTimes.start + index > frame || (crossTimes.start + index - frame) % pictures !== 0
        ? now
        : new Map([...now, ...gone.map((star) => [star, undefined] as const), ...moved.map(({ star, to }) => [star, to] as const)]),
    new Map(),
  );
  return starsAt(frame).flatMap((star, index) => {
    const now = changed.has(index) ? changed.get(index) : star;
    return now === undefined ? [] : [now];
  });
};

/** From the middle of the effect's picture: which word a star is in, and which bit of that. */
const placeOf = ({ x, y, isBright }: Star): { readonly place: number; readonly bit: number } => {
  const pixel = 210 + x - middle.x;
  return { place: (y - middle.y) * lineBytes(allOpen) + (pixel >> 4) * 8 + (isBright ? 2 : 0), bit: 15 - (pixel & 15) };
};

/**
 * For src/effects/stars.s, in words. For each frame: how many stars go, and for each twice its
 * number; how many get another place, and for each twice its number with the bit in the top
 * four bits, and the place. After the last frame a negative word.
 */
export const encodeProgram = (program: readonly Change[]): Buffer => {
  // In a frame the order does not matter, and like this it packs best.
  const words = program.flatMap(({ gone, moved }) => [
    gone.length,
    ...gone.toSorted((a, b) => a - b).map((star) => star * 2),
    moved.length,
    ...moved.toSorted((a, b) => a.to.y - b.to.y || a.to.x - b.to.x).flatMap(({ star, to }) => {
      const { place, bit } = placeOf(to);
      return [((bit << 12) | (star * 2)) << 16 >> 16, place];
    }),
  ]);
  return encodeTable({ entry: 'word', length: words.length + 1, valueAt: (index) => words[index] ?? -1 });
};
