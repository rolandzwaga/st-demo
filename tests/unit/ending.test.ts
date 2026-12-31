import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { digestIn, endingPath, jobs, readEnding, sourceDigest } from '../../tools/ending/asset.ts';
import { bodySizes, sunken } from '../../tools/ending/scene.ts';
import { beats, endingTimes, tugs } from '../../tools/ending/times.ts';
import { bodies, bodyLine, deepPicture, deepPictures, firstDeep, moonColumns, moonLine, moonLines, radiusTable } from '../../tools/graphics/deep.ts';
import type { Body } from '../../tools/graphics/deep.ts';
import { arms, lakeLines, lakePicture, linesShown, surfaceAt } from '../../tools/graphics/lake.ts';
import { countPicture, drops, lastCount, logoPicture } from '../../tools/graphics/last.ts';
import { drowning } from '../../tools/sound/drowning.ts';
import { encodeTune, tuneColumns } from '../../tools/sound/tune.ts';

const { under, dark, counts, ticks, logo, bleeds, empty, wakes, ends } = endingTimes;
const deepOnes = Array.from({ length: deepPictures }, (_, index) => firstDeep + index);

/** All colours that are seen in a picture. */
const seenColours = ({ pixels, colours }: { readonly pixels: Uint8Array; readonly colours: readonly (readonly number[])[] }): ReadonlySet<number> =>
  new Set(Array.from(pixels, (ink, at) => colours[Math.floor(at / 320)]?.[ink] ?? -1));

test('the pictures of the ending on the disk are those that the scene describes', async () => {
  // If not: npm run sculpt:ending
  assert.ok(digestIn(await readFile(endingPath)).equals(await sourceDigest()));
  const { arms: drawn, bodies: hanging, sky, moon } = readEnding();
  assert.equal(1 + drawn.flat(2).length + 1 + hanging.flat().length + 1, jobs.length);
  assert.ok([sky, moon, ...drawn.flat(2), ...hanging.flat()].every(({ width, height, pixels }) => pixels.length === width * height));
});

test('all happens in order, and your heart beats until it does not', () => {
  const times = Object.values(endingTimes);
  assert.deepEqual(times, times.toSorted((one, other) => one - other));
  assert.ok(tugs.every((at) => at > endingTimes.grabsAgain && at < under));
  assert.ok(beats.every(({ at }, index) => index === 0 || at - (beats[index - 1]?.at ?? 0) >= 16));
  // Below the last light is only one more.
  assert.deepEqual(beats.filter(({ at }) => at > dark).map(({ at }) => at), [wakes]);
});

test('the lines of the reflection are those of the sky, and the blood closes above you', () => {
  Array.from({ length: 40 }, (_, index) => linesShown(index * 17)).forEach((lines) =>
    assert.ok(lines.every((line) => Number.isInteger(line) && line >= 0 && line < lakeLines)));
  assert.ok(surfaceAt(tugs[0] / 2 - 1) >= lakeLines);
  assert.ok(surfaceAt(under / 2) < 0);
  // Every arm stands in the water, and none reaches over an edge.
  assert.equal(arms().length, 22);
  assert.equal(seenColours(lakePicture(0)).size, 1, 'it begins in the dark');
});

/** Where a body is in a picture, with the lines around it that have to be empty: columns of 16 pixels and lines, up to but not including the last. */
const boxOf = (body: Body, picture: number): readonly [number, number, number, number] | undefined => {
  const line = bodyLine(body, picture);
  const [width, height] = bodySizes[body.size] ?? [0, 0];
  return line === undefined ? undefined : [body.column, line, body.column + width / 16, line + height + 6];
};
type Box = readonly [number, number, number, number];
const meet = (one: Box, other: Box): boolean => one[0] < other[2] && other[0] < one[2] && one[1] < other[3] && other[1] < one[3];

test('those who went before never overlap each other, nor what is seen of the moon, as they are copied and not mixed', () => {
  const radii = radiusTable();
  deepOnes.forEach((picture, index) => {
    const boxes = bodies.map((body) => boxOf(body, picture)).filter((box) => box !== undefined);
    assert.ok(boxes.every(([left, , right]) => left >= 0 && right <= 20));
    boxes.forEach((box, first) => boxes.slice(first + 1).forEach((other) => assert.ok(!meet(box, other), `picture ${picture}: ${box} and ${other}`)));
    // The moon may be a little larger than it should be, if there was no time for a new one. The corners of its box are empty.
    const radius = Math.min(62, (radii[index] ?? 0) + 2);
    const [middle, lines, columns] = [moonLine(picture), moonLines(radius), moonColumns(radius)];
    const near = boxes.filter((box) => meet(box, [10 - columns, middle - lines, 10 + columns, middle + lines]));
    if (near.length === 0) return;
    const [lit, unlit] = [deepPicture(picture, radius).pixels, deepPicture(picture, 0).pixels];
    const covered = Array.from(lit, (ink, at) => (ink !== unlit[at] ? [(at % 320) / 16, Math.floor(at / 320)] as const : undefined))
      .filter((place) => place !== undefined)
      .filter(([x, y]) => near.some(([left, top, right, bottom]) => x >= left && x < right && y >= top && y < bottom));
    assert.deepEqual(covered, [], `picture ${picture}`);
  });
});

test('the moon only gets smaller, and in the end there is no light left', () => {
  const radii = radiusTable();
  assert.ok(radii.every((radius, index) => radius <= sunken.radius && radius <= (radii[index - 1] ?? radius)));
  const brightest = (picture: number, radius: number): number =>
    Math.max(...[...seenColours(deepPicture(picture, radius))].map((colour) => colour >> 8));
  assert.ok(brightest(firstDeep + 40, 50) >= 5);
  assert.ok(brightest(dark / 2 - 1, 0) <= 1);
});

test('666 becomes 667, runs down and is gone', () => {
  const [before, after] = [countPicture(ticks / 2 - 1), countPicture(ticks / 2)];
  const changed = Array.from(before.pixels, (ink, at) => (ink === after.pixels[at] ? -1 : at % 320)).filter((x) => x >= 0);
  assert.ok(changed.length > 200);
  assert.ok(changed.every((x) => x >= 176), 'only the last digit is another one');
  assert.deepEqual([...seenColours(countPicture(lastCount))], [0]);
  assert.ok(lastCount * 2 < logo && counts > dark);
});

test('the blood runs out of the logo until it is iron, and then only the eyes are red', () => {
  const isRed = (colour: number): boolean => colour >> 8 > (colour & 7) + 1;
  const reds = (frame: number): number => {
    const { pixels, colours } = logoPicture(frame);
    return pixels.reduce((sum, ink, at) => sum + (isRed(colours[Math.floor(at / 320)]?.[ink] ?? 0) ? 1 : 0), 0);
  };
  const [full, half, none, awake] = [bleeds - 1, (bleeds + empty) / 2, wakes - 1, ends].map(reds) as [number, number, number, number];
  assert.ok(full > 8000 && half < full * 0.8 && half > full * 0.2, `${full}, ${half}`);
  assert.equal(none, 0);
  assert.ok(awake > 10 && awake < 200, `${awake}`);
  assert.ok(drops().length > 200 && drops().every(({ x, y }) => x % 2 === 0 && y < 200));
});

test('the tune of the ending is as long as it, can be played, and comes back from the order in which it packs best', () => {
  assert.equal(drowning.frames.length, ends);
  const tune = encodeTune(drowning);
  assert.equal(tune.length % 4, 0);
  // As src/effects/lake.s does it.
  const stored = tuneColumns(tune);
  const header = 24;
  const quarter = (tune.length - header) / 4;
  const sums = stored.subarray(header).reduce<number[]>((all, value) => { all.push(((all.at(-1) ?? 0) + value) & 0xff); return all; }, []);
  const back = Buffer.alloc(tune.length);
  stored.copy(back, 0, 0, header);
  sums.forEach((value, index) => { back[header + (index % quarter) * 4 + Math.floor(index / quarter)] = value; });
  assert.ok(back.equals(tune));
});
