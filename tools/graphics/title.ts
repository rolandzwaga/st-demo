/**
 * The picture of src/effects/title.s, for a screen with all borders open: the logo, and
 * around it an outer ring of its seal and a glory of rays. The loading screen is the middle
 * of it, but there the rays end before the edge, so that the border does not show. Pure.
 */

import { outside, shape } from './blades.ts';
import { centre, circle, engrave, logo, sign } from './logo.ts';
import type { Line } from './logo.ts';
import { allOpen, displayedLines, lineBytes, normal, toOverscanMemory, visible } from './overscan.ts';
import { drawIndexed, toPlanar } from './planar.ts';
import type { Indexed } from './planar.ts';
import { violet } from './uncial.ts';

/**
 * Where the loading screen is in it, in a capture. With the left border open everything
 * is 4 pixels further left, so its words can stay as they are.
 */
export const inTitle = { left: normal.left - 4, top: normal.top } as const;

/** The first line of the text's; there the picture has to be black. */
const textTop = normal.top + normal.height;

const ring = 206;
const seal: readonly Line[] = [
  circle(ring, 2.1, 0.8), circle(ring - 5, 0.8, 0.45), circle(ring - 27, 1.3, 0.65), circle(ring - 30, 0.7, 0.35),
  ...Array.from({ length: 64 }, (_, index) => sign(index, 64, ring, 1.3)).flat(),
];

/** From the goat's seal to the ring: long and short rays in turn. */
const rays = shape(
  Array.from({ length: 72 }, (_, index) => {
    const angle = (2 * Math.PI * (index + 0.5)) / 72;
    const [from, to] = [104, ring - (index % 2 === 0 ? 33 : 45)];
    const at = (radius: number, size: number): string =>
      `${centre.x + Math.cos(angle) * radius},${centre.y + Math.sin(angle) * radius},${size}`;
    return `${at(from, 0.3)} ${at(from + (to - from) * 0.45, 2.2)} ${at(to, 0)}`;
  }).join('/'),
);

/** How bright the ring and the rays are, in a capture. */
const surroundings = (): ((x: number, y: number) => number) => {
  const moved = (blades: readonly Line[]): readonly Line[] =>
    blades.map((line) => ({
      ...line,
      points: line.points.map(([x, y]) => [x + inTitle.left, y + inTitle.top] as const),
    }));
  const ground = engrave(moved(seal), visible);
  return (x, y) => {
    if (y >= textTop) return 0;
    const [column, line] = [x + 0.5 - inTitle.left, y + 0.5 - inTitle.top];
    const isBetween = Math.abs(Math.hypot(column - centre.x, line - centre.y) - ring + 50) < 55;
    const ray = isBetween ? Math.min(1, Math.max(0, 0.5 - outside(rays, column, line))) * 0.4 : 0;
    // It sinks into the dark where the text is.
    return Math.max(ray, ground[y * visible.width + x] ?? 0) * Math.min(1, (textTop - y) / 60);
  };
};

/** The rays of the loading screen: the same ones, running to a point before they reach an edge. */
const shortRays = (x: number, y: number): number => {
  const [across, down] = [x + 0.5 - centre.x, y + 0.5 - centre.y];
  const away = Math.hypot(across, down);
  const end = Math.min(157, (96 * away) / Math.abs(down));
  const gone = (away - 100) / (end - 100);
  if (end <= 101 || gone < 0 || gone >= 1) return 0;
  const ray = Math.min(1, Math.max(0, 0.5 - outside(rays, x + 0.5, y + 0.5) - 2.2 * gone ** 2));
  return ray * 0.4 * (1 - gone ** 3);
};

export const loadingPicture = (): Indexed => logo(shortRays);

/** The title without its text, or also without the letters of the logo. */
export const titlePicture = (hasLetters = true): Indexed => {
  const behind = surroundings();
  const inner = logo((x, y) => behind(x + inTitle.left, y + inTitle.top), hasLetters);
  return drawIndexed(visible.width, visible.height, (x, y) => {
    const [column, line] = [x - inTitle.left, y - inTitle.top];
    return column >= 0 && column < inner.width && line >= 0 && line < inner.height
      ? (inner.pixels[line * inner.width + column] ?? 0)
      : (violet[Math.round(behind(x, y) * (violet.length - 1))] ?? 0);
  });
};

/**
 * The words in which the middle of the title differs from the loading screen: how many
 * bytes each is behind the one before it, in the title's memory, and what it has to be.
 * The first one counts from the beginning of that memory.
 */
export const titleChanges = (): Buffer => {
  const [memory, loading] = [toOverscanMemory(titlePicture(), allOpen), toPlanar(loadingPicture())];
  const bytes = lineBytes(allOpen);
  const first = 160 + (normal.top - 1 - displayedLines(allOpen).start) * bytes + 24;
  const changed = Array.from({ length: loading.length / 2 }, (_, index) => ({
    place: first + Math.floor(index / 80) * bytes + (index % 80) * 2,
    before: loading.readUInt16BE(index * 2),
  })).filter(({ place, before }) => memory.readUInt16BE(place) !== before);
  return Buffer.concat(
    changed.map(({ place }, index) => {
      const entry = Buffer.alloc(4);
      entry.writeInt16BE(place - (changed[index - 1]?.place ?? 0));
      memory.copy(entry, 2, place, place + 2);
      return entry;
    }),
  );
};

/** What the title needs besides that: the lines above it, and what is left and right of it. */
export const titleBorder = (): Buffer => {
  const memory = toOverscanMemory(titlePicture(), allOpen);
  const bytes = lineBytes(allOpen);
  const above = 160 + (normal.top - 1 - displayedLines(allOpen).start) * bytes;
  const logoBytes = { from: 24, to: 24 + 160 } as const;
  return Buffer.concat([
    memory.subarray(0, above),
    ...Array.from({ length: normal.height }, (_, line) => {
      const start = above + line * bytes;
      return [
        memory.subarray(start, start + logoBytes.from),
        memory.subarray(start + logoBytes.to, start + bytes),
      ];
    }).flat(),
  ]);
};
