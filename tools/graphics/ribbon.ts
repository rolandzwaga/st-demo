/**
 * Letters bent out of a ribbon of polished metal and seen on its edge, in homage to the
 * lettering Tanis of The Carebears drew for the Atari ST. A letter is a curve: the front
 * edge of the ribbon. The ribbon goes back from it to the left or the right, by a width
 * that changes along the curve, so that it is broad in the stems, vanishes where the
 * curve is level and can twist from one side to the other. Pure.
 */

/** A place on the front edge, and how far the ribbon reaches back: right, or left if negative. */
type Knot = { readonly x: number; readonly y: number; readonly reach: number };
type Sample = Knot & {
  /** Direction of the curve, -1 to 1 each. */
  readonly dx: number;
  readonly dy: number;
  /** Pixels along the curve. */
  readonly at: number;
};
export type Ribbon = readonly Sample[];

/** Curves "x,y,reach x,y,reach ...", separated by "/". */
export const knots = (description: string): readonly (readonly Knot[])[] =>
  description.split('/').map((curve) =>
    curve.trim().split(/\s+/).map((knot) => {
      const [x = NaN, y = NaN, reach = NaN] = knot.split(',').map(Number);
      if (![x, y, reach].every(Number.isFinite)) throw new Error(`"${knot}" is not x,y,reach`);
      return { x, y, reach };
    }),
  );

const stepsPerPixel = 5;

/** A smooth curve through the knots (Catmull-Rom). */
export const ribbon = (curve: readonly Knot[]): Ribbon => {
  const first = curve[0];
  const last = curve.at(-1);
  if (first === undefined || last === undefined) return [];
  const closed = curve.length > 3 && first.x === last.x && first.y === last.y;
  const knot = (index: number): Knot =>
    curve[index] ?? (closed ? curve[index < 0 ? curve.length - 2 : 1] : undefined) ?? (index < 0 ? first : last);
  const places = curve.slice(1).flatMap((to, index) => {
    const [before, from, after] = [knot(index - 1), knot(index), knot(index + 2)];
    const count = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) * stepsPerPixel));
    const smooth = (part: 'x' | 'y' | 'reach', t: number): number => {
      const [a, b, c, d] = [before[part], from[part], to[part], after[part]];
      return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
    };
    return Array.from({ length: count }, (_, step) => {
      const t = step / count;
      return { x: smooth('x', t), y: smooth('y', t), reach: smooth('reach', t) };
    });
  });
  const all = [...places, last];
  return all.reduce<Sample[]>((samples, place, index) => {
    const [from, to] = [all[Math.max(0, index - 1)] ?? place, all[Math.min(all.length - 1, index + 1)] ?? place];
    const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    const previous = samples.at(-1);
    samples.push({
      ...place,
      dx: (to.x - from.x) / length,
      dy: (to.y - from.y) / length,
      at: previous ? previous.at + Math.hypot(place.x - previous.x, place.y - previous.y) : 0,
    });
    return samples;
  }, []);
};

const clamp = (value: number): number => Math.min(1, Math.max(0, value));
const bump = (value: number, centre: number, width: number): number =>
  Math.exp(-(((value - centre) / width) ** 2));

/** What the metal mirrors, by the place on the ribbon: a hard bright band beside a dark one. */
const reflection = ({ reach, dx, dy, at }: Sample, back: number, size: number): number => {
  const turn = Math.atan2(dx, Math.abs(dy)) / (Math.PI / 2);
  const phase = at / size + turn * 0.55 + back * 0.16 * Math.sign(reach);
  const place = phase - Math.floor(phase);
  const bands =
    0.36 + 0.7 * bump(place, 0.28, 0.09) - 0.5 * bump(place, 0.47, 0.09) + 0.3 * bump(place, 0.66, 0.07) -
    0.24 * bump(place, 0.9, 0.1);
  return Math.max(0, bands * (1 - 0.72 * back ** 1.4)) + 0.1 * (1 - back);
};

export type Polishing = {
  readonly width: number;
  readonly height: number;
  /** The colours of the metal from dark to light. */
  readonly ramp: readonly number[];
  readonly outline: number;
  /** Half the thickness of the front edge. */
  readonly edge: number;
  /** The length after which the reflections repeat. */
  readonly bands: number;
};

/** Every pixel's colour, or -1 where there is no ribbon. Later ribbons lie on earlier ones. */
export const polish = (
  ribbons: readonly Ribbon[],
  { width, height, ramp, outline, edge, bands }: Polishing,
): Int8Array => {
  const picture = new Int8Array(width * height).fill(-1);
  const put = (x: number, y: number, colour: number): void => {
    if (x >= 0 && x < width && y >= 0 && y < height) picture[y * width + x] = colour;
  };
  const shade = (value: number, x: number, y: number): number => {
    const place = clamp(value) * (ramp.length - 1);
    const rest = place - Math.floor(place);
    const isUp = rest > 0.7 || (rest > 0.3 && (x + y) % 2 === 0);
    return ramp[Math.floor(place) + (isUp ? 1 : 0)] ?? outline;
  };

  ribbons.forEach((samples) => {
    const nearest = new Map<number, { readonly back: number; readonly sample: Sample }>();
    const edges = new Map<number, { readonly away: number; readonly sample: Sample; readonly side: number }>();
    samples.forEach((sample) => {
      const row = Math.floor(sample.y);
      const reach = Math.abs(sample.reach);
      Array.from({ length: Math.ceil(reach) }, (_, pixel) => {
        const x = Math.floor(sample.x + Math.sign(sample.reach) * (pixel + 0.5));
        const key = (row + 64) * 1024 + x + 64;
        const back = pixel / Math.max(reach, 1);
        const known = nearest.get(key);
        if (known === undefined || back < known.back) nearest.set(key, { back, sample });
      });
      const around = Math.ceil(edge + 1);
      Array.from({ length: (2 * around + 1) ** 2 }, (_, index) => {
        const x = Math.floor(sample.x) - around + (index % (2 * around + 1));
        const y = row - around + Math.floor(index / (2 * around + 1));
        const [ax, ay] = [x + 0.5 - sample.x, y + 0.5 - sample.y];
        // An end is cut level, not round.
        const ends = sample === samples[0] || sample === samples.at(-1);
        if (ends && Math.abs(sample.reach) > 4 && Math.abs(ay) > 0.6) return;
        const away = Math.hypot(ax, ay);
        const key = (y + 64) * 1024 + x + 64;
        const known = edges.get(key);
        if (known === undefined || away < known.away) {
          edges.set(key, { away, sample, side: ax * 0.6 + ay * 0.8 });
        }
      });
    });
    const placeOf = (key: number): readonly [number, number] => [(key % 1024) - 64, Math.floor(key / 1024) - 64];

    // A dark line around all of it sets the metal off from what is behind.
    [...nearest.keys(), ...[...edges].filter(([, { away }]) => away < edge).map(([key]) => key)].forEach((key) => {
      const [x, y] = placeOf(key);
      [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx = 0, dy = 0]) => put(x + dx, y + dy, outline));
    });
    nearest.forEach(({ back, sample }, key) => {
      const [x, y] = placeOf(key);
      const value = reflection(sample, back, bands);
      // The far side runs out in the dark, not in a straight line.
      if (value < 0.07 && back > 0.62) return;
      put(x, y, shade(value, x, y));
    });
    edges.forEach(({ away, sample, side }, key) => {
      if (away >= edge) return;
      const [x, y] = placeOf(key);
      const glint = 0.5 + 0.5 * Math.cos((sample.at / bands) * 2 * Math.PI + sample.dx * 2);
      const core = clamp(1.12 - (away / edge) ** 1.5 * 0.95);
      put(x, y, shade(core * (0.66 + 0.4 * glint) - (side > 0 ? 0.12 * (away / edge) : 0), x, y));
    });
  });
  return picture;
};
