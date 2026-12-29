/**
 * Shapes made of blades: lines through points that each have their own thickness, so
 * that they can swell and run out in a spike. Pure.
 */

type Blade = {
  readonly from: readonly [number, number];
  readonly to: readonly [number, number];
  /** Half the thickness at either end. */
  readonly start: number;
  readonly end: number;
};
export type Shape = readonly Blade[];

/** Lines "x,y,thickness x,y,thickness ...", separated by "/". Thickness is half of it. */
export const shape = (description: string): Shape =>
  description.split('/').flatMap((line) => {
    const points = line.trim().split(/\s+/).map((point) => {
      const [x = NaN, y = NaN, size = NaN] = point.split(',').map(Number);
      if (![x, y, size].every(Number.isFinite)) throw new Error(`"${point}" is not x,y,thickness`);
      return { x, y, size };
    });
    return points.slice(1).map((to, index): Blade => {
      const from = points[index] ?? to;
      return { from: [from.x, from.y], to: [to.x, to.y], start: from.size, end: to.size };
    });
  });

export type Placing = {
  readonly left: number;
  readonly top: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly thickness: number;
};

export const place = (blades: Shape, { left, top, scaleX, scaleY, thickness }: Placing): Shape =>
  blades.map(({ from, to, start, end }) => ({
    from: [left + from[0] * scaleX, top + from[1] * scaleY],
    to: [left + to[0] * scaleX, top + to[1] * scaleY],
    start: start * thickness,
    end: end * thickness,
  }));

/** Distance from the edge of the nearest blade; negative inside. */
export const outside = (blades: Shape, x: number, y: number): number =>
  blades.reduce((nearest, { from, to, start, end }) => {
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const length = dx * dx + dy * dy;
    const along = length === 0 ? 0 : ((x - from[0]) * dx + (y - from[1]) * dy) / length;
    const at = Math.min(1, Math.max(0, along));
    const distance = Math.hypot(x - from[0] - at * dx, y - from[1] - at * dy);
    return Math.min(nearest, distance - (start + (end - start) * at));
  }, Infinity);

/** Which pixels a shape covers, and how deep inside it each of them is. */
export type Relief = {
  readonly covers: (x: number, y: number) => boolean;
  /** Pixels to the edge, up to `reach`. */
  readonly depth: (x: number, y: number) => number;
  /** From -1, the side away from the light, to 1. 0 where it is flat. The light is top left. */
  readonly light: (x: number, y: number) => number;
};

export const relief = (blades: Shape, width: number, height: number, reach: number): Relief => {
  const covered = Uint8Array.from({ length: width * height }, (_, index) =>
    outside(blades, (index % width) + 0.5, Math.floor(index / width) + 0.5) < 0 ? 1 : 0,
  );
  const covers = (x: number, y: number): boolean =>
    x >= 0 && x < width && y >= 0 && y < height && covered[y * width + x] === 1;

  const around = Array.from({ length: (2 * reach + 1) ** 2 }, (_, index) => {
    const dx = (index % (2 * reach + 1)) - reach;
    const dy = Math.floor(index / (2 * reach + 1)) - reach;
    return { dx, dy, distance: Math.hypot(dx, dy) };
  })
    .filter(({ distance }) => distance > 0 && distance <= reach)
    .toSorted((a, b) => a.distance - b.distance);

  const depths = Float32Array.from({ length: width * height }, (_, index) => {
    const [x, y] = [index % width, Math.floor(index / width)];
    if (!covers(x, y)) return 0;
    return around.find(({ dx, dy }) => !covers(x + dx, y + dy))?.distance ?? reach;
  });
  const depth = (x: number, y: number): number =>
    x >= 0 && x < width && y >= 0 && y < height ? (depths[y * width + x] ?? 0) : 0;

  const light = (x: number, y: number): number => {
    const across = depth(x + 1, y) - depth(x - 1, y);
    const down = depth(x, y + 1) - depth(x, y - 1);
    const steepness = Math.hypot(across, down);
    return steepness < 0.5 ? 0 : (across * 0.5 + down * 0.87) / steepness;
  };
  return { covers, depth, light };
};
