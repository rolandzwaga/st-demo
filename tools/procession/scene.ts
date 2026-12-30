/**
 * The procession, as a distance field: how far a point is from the nearest monk. x goes to the right, y up, z away from the
 * viewer, in metres. Space repeats: each monk of a column is where the next one was a step before, so after one step the
 * picture is the first one again. Pure.
 *
 * There are only the monks on the left. Those on the right are their mirror image, half a step further. So the second half of
 * the pictures of a step are the first ones mirrored, and the disk does not need them.
 */

export const view = { width: 416, height: 276 } as const;
export const half = view.width / 2;
/** Pictures of a step, of which the disk has the first half, and pictures in which the hoods come up. */
export const [steps, raises] = [12, 5] as const;
/** What does not move is above this line, and is in the first picture only. */
export const firstMoving = 124;

const [focus, horizon, eyeHeight] = [330, 118, 2.95] as const;
const [apartX, apartZ, aisle, nearest] = [0.98, 1.36, 0.75, 1.6] as const;
const [columns, rowsDeep] = [9, 37] as const;
const gate = nearest + rowsDeep * apartZ;

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const smooth = (t: number): number => {
  const v = clamp(t, 0, 1);
  return v * v * (3 - 2 * v);
};
/** Union, and what is left when something is cut out, with a soft seam. */
const add = (a: number, b: number, k: number): number => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};
const cut = (a: number, b: number, k: number): number => -add(-a, b, k);
const ellipsoid = (x: number, y: number, z: number, a: number, b: number, c: number): number => {
  const [k0, k1] = [Math.hypot(x / a, y / b, z / c), Math.hypot(x / (a * a), y / (b * b), z / (c * c))];
  return k1 === 0 ? -Math.min(a, b, c) : (k0 * (k0 - 1)) / k1;
};
/** A stick from a to b that is thicker at one end. */
const stick = (
  x: number, y: number, z: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb: number,
): number => {
  const [px, py, pz, dx, dy, dz] = [x - ax, y - ay, z - az, bx - ax, by - ay, bz - az];
  const t = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
  return Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - (ra + (rb - ra) * t);
};
const chance = (n: number): number => {
  const s = Math.sin(n * 127.1 + 3.7) * 43758.5453;
  return s - Math.floor(s);
};

/** How far they have walked, in rows; how deep the hoods hang, as an angle; how far they have come to a halt, 0 to 1. */
export type Pose = { readonly walked: number; readonly bow: number; readonly stands: number };
const bowed = 0.62;
/** The pictures of a step, and then those in which the hoods come up. */
export const poseOf = (picture: number): Pose => {
  if (picture < steps) return { walked: picture / steps, bow: bowed, stands: 0 };
  const up = picture - steps + 1;
  return { walked: 0, bow: bowed - 0.78 * smooth(up / raises), stands: smooth(up / 3) };
};
/** The same for the other side. */
export const mirrored = (pose: Pose): Pose => ({ ...pose, walked: pose.walked + 0.5 });

const torches = [1, 5] as const;
const columnAt = (x: number): number => clamp(Math.floor((Math.abs(x) - aisle) / apartX), 0, columns - 1);
const middleOf = (column: number): number => -(aisle + (column + 0.5) * apartX);
const tallOf = (column: number): number => 0.94 + 0.13 * chance(column);
/** Every second column is half a row further. */
const aheadOf = (column: number): number => apartZ * 0.5 * (column % 2);
/** Where in its stride of two steps a monk is. The next one is a step ahead, as he will be where this one is. */
const strideOf = (column: number, row: number, walked: number): number =>
  (((row % 2) + 2) % 2) * 0.5 + walked / 2 + 0.06 * (chance(column + 80) - 0.5);
const swayOf = (stride: number, stands: number): number => Math.sin(2 * Math.PI * stride) * (1 - stands);
const bobOf = (stride: number, stands: number): number => Math.abs(Math.cos(2 * Math.PI * stride)) * 0.035 * (1 - stands);

/** One monk, who looks towards the viewer, to -z. */
const monk = (lx: number, y: number, lz: number, stride: number, tall: number, { bow, stands }: Pose, hasTorch: boolean): number => {
  const sway = swayOf(stride, stands);
  const yy = (y - bobOf(stride, stands)) / tall;
  const [x, z] = [lx - sway * 0.055 * yy, lz + 0.05 * yy];
  const box = Math.max(Math.abs(x) - 0.5, Math.abs(z) - 0.55, yy - 2.5);
  if (box > 0.35) return box;
  // The robe, whose hem swings, with folds.
  const down = clamp(1 - yy / 1.4, 0, 1);
  const hem = sway * 0.09 * down;
  let d = stick(x - hem, yy, z, 0, 0.05, 0, 0, 1.28, 0, 0.36, 0.2) + 0.018 * down * Math.sin(Math.atan2(z, x - hem) * 9 + sway);
  d = add(d, ellipsoid(x, yy - 1.27, z, 0.3, 0.17, 0.2), 0.12);
  // Sleeves: the hands together in front, or one of them up, with a torch.
  d = add(d, stick(Math.abs(x), yy, z, 0.27, 1.2, -0.02, 0.05, 1.02, -0.27, 0.085, 0.1), 0.05);
  if (hasTorch) d = add(d, stick(x, yy, z, 0.27, 1.2, -0.05, 0.36, 1.5, -0.24, 0.085, 0.075), 0.05);
  // The hood, which turns about the neck.
  const [s, c] = [Math.sin(bow), Math.cos(bow)];
  const [ty, tz] = [(yy - 1.4) * c - z * s, (yy - 1.4) * s + z * c];
  const hood = cut(
    add(ellipsoid(x, ty - 0.2, tz, 0.175, 0.235, 0.205), stick(x, ty, tz, 0, 0.36, 0.06, 0, 0.47, 0.17, 0.09, 0.02), 0.09),
    ellipsoid(x, ty - 0.17, tz + 0.2, 0.115, 0.165, 0.2), 0.025);
  d = add(d, hood, 0.05);
  if (hasTorch) d = Math.min(d, stick(x, yy, z, 0.36, 1.3, -0.27, 0.37, 1.95, -0.28, 0.02, 0.035));
  return d * tall * 0.85;
};

const rowAt = (z: number, column: number, walked: number): number => (z - nearest - aheadOf(column)) / apartZ + walked;

const field = (x: number, y: number, z: number, pose: Pose): number => {
  if (-x < aisle - 0.35) return aisle - 0.28 + x;
  const own = columnAt(x);
  let d = 0.45;
  for (const column of [own, x < middleOf(own) ? own + 1 : own - 1]) {
    if (column < 0 || column >= columns) continue;
    const at = rowAt(z, column, pose.walked);
    const row = Math.floor(at);
    for (const r of at - row > 0.5 ? [row, row + 1] : [row, row - 1]) {
      d = Math.min(d, monk(x - middleOf(column), y, (at - r - 0.5) * apartZ, strideOf(column, r, pose.walked), tallOf(column), pose,
        torches.some((each) => each === column)));
    }
  }
  return d;
};

/** Whether a point is in the opening of a hood. Nothing is seen in there. */
const isVoid = (x: number, y: number, z: number, pose: Pose): boolean => {
  const column = columnAt(x);
  const at = rowAt(z, column, pose.walked);
  const row = Math.floor(at);
  return [row - 1, row, row + 1].some((r) => {
    const stride = strideOf(column, r, pose.walked);
    const yy = (y - bobOf(stride, pose.stands)) / tallOf(column);
    const lx = x - middleOf(column) - swayOf(stride, pose.stands) * 0.055 * yy;
    const lz = (at - r - 0.5) * apartZ + 0.05 * yy;
    const [s, c] = [Math.sin(pose.bow), Math.cos(pose.bow)];
    const [ty, tz] = [(yy - 1.4) * c - lz * s, (yy - 1.4) * s + lz * c];
    return Math.hypot(lx / 0.128, (ty - 0.17) / 0.178, (tz + 0.2) / 0.215) < 1;
  });
};

type Flame = { readonly x: number; readonly y: number; readonly z: number; readonly column: number };
const flameOf = (column: number, row: number, { walked, stands }: Pose): Flame => ({
  x: middleOf(column) + 0.37 + swayOf(strideOf(column, row, walked), stands) * 0.11,
  y: 1.97 * tallOf(column),
  z: nearest + aheadOf(column) + (row + 0.5 - walked) * apartZ - 0.33,
  column,
});
/** The flames near a depth that light it, of both sides. */
const flamesNear = (pose: Pose, z: number): readonly Flame[] =>
  [pose, mirrored(pose)].flatMap((side, index) => torches.flatMap((column) => {
    const row = Math.floor(rowAt(z, column, side.walked));
    return [-2, -1, 0, 1, 2].map((r) => flameOf(column, row + r, side)).map((flame) => (index === 0 ? flame : { ...flame, x: -flame.x }));
  }));
const flamesOf = (pose: Pose): readonly Flame[] =>
  torches.flatMap((column) => Array.from({ length: rowsDeep + 2 }, (_, row) => flameOf(column, row - 1, pose)));

/** A pentagram on its point, in a ring: how far a point of the window is from its lines. */
const [starMiddle, starRadius, starLine] = [10.6, 5.6, 0.24] as const;
const pentagram = (x: number, py: number): number => {
  const y = py - starMiddle;
  const corner = (n: number): readonly [number, number] =>
    [starRadius * Math.sin((n * 4 * Math.PI) / 5), -starRadius * Math.cos((n * 4 * Math.PI) / 5)];
  const lines = [0, 1, 2, 3, 4].map((k) => {
    const [[ax, ay], [bx, by]] = [corner(k), corner(k + 1)];
    const t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1);
    return Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t);
  });
  return Math.min(Math.abs(Math.hypot(x, y) - starRadius), ...lines) - starLine;
};

/** The gate of the cathedral, which light comes through: x from its middle, y above the ground. */
const gateLight = (x: number, y: number): number => {
  const [wide, spring] = [9, 7.5];
  const a = Math.abs(x);
  const radius = wide * 1.5;
  const d = y < spring ? a - wide : Math.hypot(a + radius - wide, y - spring) - radius;
  if (d < 0) return pentagram(x, y) < 0 ? 0.1 : 1 - 0.62 * (y / 17) ** 2 - 0.012 * a;
  // Four steps of the arch, each with an edge that catches the light.
  if (d < 4.4) return ((d / 1.1) % 1 < 0.32 ? 0.5 : 0.13) * (1 - Math.floor(d / 1.1) * 0.2) * (1 - 0.35 * Math.min(1, y / 20));
  // The wall: clusters of shafts, which only have edges.
  if (a < 14.6) return 0;
  const pier = (a - 14.6) % 6.4;
  const edge = pier < 0.3 ? 0.42 : pier > 0.7 && pier < 0.95 ? 0.3 : pier > 1.35 && pier < 1.6 ? 0.2 : pier < 2 ? 0.05 : 0;
  return edge * Math.max(0, 1 - (a - 14) / 20) * (1 - 0.6 * Math.min(1, y / 22));
};

/** The ground between them: wet stones, in which the gate shines. */
const groundLight = (x: number, z: number): number => {
  const slab = Math.min(Math.abs(((20 - x) % 0.75) - 0.375), Math.abs(((z + 20) % 0.9) - 0.45));
  const shine = Math.exp(-((x / (0.45 + z * 0.02)) ** 2)) * (0.75 - 0.35 * Math.exp(-z / 9));
  const stone = chance(Math.floor((20 - x) / 0.75) * 7 + Math.floor((z + 20) / 0.9) * 13);
  return shine * (slab < 0.03 ? 0.45 : 1) * (0.72 + 0.28 * stone) + 0.02;
};

const monkLight = (x: number, y: number, z: number, pose: Pose): number => {
  if (isVoid(x, y, z, pose)) return 0;
  const e = 0.004 + 0.0006 * z;
  const slope = [
    field(x + e, y, z, pose) - field(x - e, y, z, pose), field(x, y + e, z, pose) - field(x, y - e, z, pose),
    field(x, y, z + e, pose) - field(x, y, z - e, pose),
  ] as const;
  const long = Math.hypot(...slope) || 1;
  const [nx, ny, nz] = [slope[0] / long, slope[1] / long, slope[2] / long];
  const facing = (dx: number, dy: number, dz: number, more: number): number =>
    Math.max(0, (nx * dx + ny * dy + nz * dz) / Math.hypot(dx, dy, dz) + more);
  // The gate is behind them and only touches edges. Deep between them it is dark.
  const rim = facing(-x * 0.8, 6.5 - y, gate - z + 3, 0.12) ** 2 * 0.95 * (0.55 + 0.45 * (z / gate));
  const open = clamp((y - 0.35) / 1.5, 0, 1) ** 1.3;
  const fire = flamesNear(pose, z).reduce((sum, { x: fx, y: fy, z: fz }) => {
    const far = (fx - x) ** 2 + (fy + 0.13 - y) ** 2 + (fz - z) ** 2;
    return sum + (facing(fx - x, fy + 0.13 - y, fz - z, 0.1) * 0.4) / (0.22 + far * 1.25);
  }, 0);
  return (rim + fire * open) * (0.25 + 0.75 * open) + 0.012 * open;
};

/** How bright the pixels of some lines of the left half are, 0 to 1, and how deep they are, two numbers for each. */
export const renderLines = (pose: Pose, from: number, to: number): Float32Array => {
  const out = new Float32Array((to - from) * half * 2);
  const flames = flamesOf(pose);
  for (let line = from; line < to; line += 1) for (let column = 0; column < half; column += 1) {
    const [dx, dy] = [(column + 0.5 - half) / focus, (horizon - line - 0.5) / focus];
    const long = Math.hypot(dx, dy, 1);
    // From where the ray can meet the highest hood.
    let t = dy < 0 ? Math.max(1, (eyeHeight - 2.35) / -dy) : gate;
    const far = Math.min(gate, dy < 0 ? eyeHeight / -dy : gate);
    let hit = false;
    for (let step = 0; step < 130 && t < far && !hit; step += 1) {
      const d = field(dx * t, eyeHeight + dy * t, t, pose);
      hit = d < 0.0012 * t + 0.001;
      if (!hit) t += (d * 0.8) / long;
    }
    const z = Math.min(t, far);
    const [x, y] = [dx * z, eyeHeight + dy * z];
    let light = hit ? monkLight(x, y, z, pose) : dy < 0 && far < gate ? groundLight(x, z) : gateLight(dx * gate, eyeHeight + dy * gate);
    // The flames, in front of what is behind them, and their glow.
    for (const flame of flames) {
      if (flame.z < 0.9 || flame.z > z) continue;
      const [px, py] = [dx * flame.z - flame.x, eyeHeight + dy * flame.z - flame.y];
      light += 0.2 * Math.exp(-(px * px + (py - 0.12) ** 2) / 0.05);
      const part = py / 0.34;
      if (part < -0.12 || part > 1) continue;
      const lean = 0.05 * Math.sin(2 * Math.PI * (pose.walked + chance(flame.column + 7)) + part * 4) * part;
      if (Math.abs(px - lean) < 0.187 * Math.sqrt(part + 0.12) * (1 - part)) light = 1.25;
    }
    out.set([light, z], ((line - from) * half + column) * 2);
  }
  return out;
};

export type Eye = { readonly x: number; readonly y: number; readonly radius: number };
/** Both eyes of a monk; one that something hides is not there. */
export type Eyes = { readonly row: number; readonly column: number; readonly seen: readonly Eye[] };

/** Where eyes would be in the hoods of one half, near ones first. `depthAt` says how deep a pixel is. */
export const eyesOf = (pose: Pose, depthAt: (x: number, y: number) => number): readonly Eyes[] =>
  Array.from({ length: rowsDeep + 1 }, (_, index) => index - 1).flatMap((row) => Array.from({ length: columns }, (_, column) => {
    const tall = tallOf(column);
    const [ty, tz] = [0.2, -0.13];
    const [hy, hz] = [ty * Math.cos(pose.bow) + tz * Math.sin(pose.bow), tz * Math.cos(pose.bow) - ty * Math.sin(pose.bow)];
    const z = nearest + aheadOf(column) + (row + 0.5 - pose.walked) * apartZ + hz - 0.05 * (1.4 + hy);
    const y = horizon + ((eyeHeight - (1.4 + hy) * tall) / z) * focus;
    const seen = [-1, 1].flatMap((side): Eye[] => {
      const x = half + ((middleOf(column) + side * 0.055) / z) * focus;
      const isInside = z > 0.5 && x >= 0 && x < half && y >= 0 && y < view.height;
      return isInside && depthAt(Math.floor(x), Math.floor(y)) > z - 0.16 ? [{ x, y, radius: (0.021 / z) * focus }] : [];
    });
    return { row, column, seen };
  })).filter(({ seen }) => seen.length > 0);
