/**
 * The last part of the demo, booted from the floppy image: the lake, the way down, the number and the logo, against the models
 * of them, in every wake-up state; and that nothing comes after it.
 *
 * Needs the installed toolchain: npm run toolchain:install
 */

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { before, test } from 'node:test';
import { build, repoRoot } from '../../tools/build/build.ts';
import { endingTimes, tugs } from '../../tools/ending/times.ts';
import { compareFrames, crop } from '../../tools/frames/frame.ts';
import type { Frame } from '../../tools/frames/frame.ts';
import { decodePng } from '../../tools/frames/png.ts';
import { crashFrames } from '../../tools/graphics/crash.ts';
import { deepPicture } from '../../tools/graphics/deep.ts';
import { lakeLines, lakePicture } from '../../tools/graphics/lake.ts';
import { landFrames } from '../../tools/graphics/land.ts';
import { countPicture, logoPicture } from '../../tools/graphics/last.ts';
import { normal, visible } from '../../tools/graphics/overscan.ts';
import { debuggerValues } from '../../tools/hatari/log.ts';
import { wakeUpStates } from '../../tools/hatari/plan.ts';
import type { FrameAction, RunSpec } from '../../tools/hatari/plan.ts';
import { runHatari } from '../../tools/hatari/run.ts';
import { digestOf } from '../../tools/lib/digest.ts';
import { dubstep } from '../../tools/sound/dubstep.ts';
import { labelsOf, reaching } from './moments.ts';

const outDir = join(repoRoot, 'build', 'ending-test');
let image = '';
let labels: ReadonlyMap<string, number> = new Map();

before(async () => {
  ({ image } = await build({ outDir }));
  labels = await labelsOf(outDir);
});

const { grabs, under, dark, counts, ticks, runs, logo, wakes, ends } = endingTimes;
/** When the lake is seen first, in frames since the demo took the interrupts. The last frames of the tune are silent, and it does not wait for them. */
const begins = 65 + dubstep.frames.length + landFrames + crashFrames - 105;

const addressOf = (label: string): string => {
  const address = labels.get(label);
  if (address === undefined) throw new Error(`no label ${label}`);
  return `$${address.toString(16)}`;
};

const stateCommands = (): readonly string[] => [
  'e ($466).l',
  ...['lake_begun', 'frames_missed'].map((label) => `e (${addressOf(label)}).l`),
  ...['deep_seen_radius', 'music_at', 'music_length'].map((label) => `e (${addressOf(label)}).w`),
  'e ($10004).w',
];

const look = (frame: number): FrameAction => ({ frame, screenshot: `f${frame}.png`, debuggerCommands: stateCommands() });

const run = async (name: string, actions: readonly FrameAction[], options: Pick<RunSpec, 'wakeUpState'> = {}) => {
  const result = await runHatari(
    {
      media: { kind: 'floppy', image },
      display: 'headless',
      frames: Math.max(...actions.map(({ frame }) => frame)) + 5,
      actions,
      after: reaching(labels, 'interrupts_take'),
      ...options,
    },
    { outDir: join(outDir, name) },
  );
  assert.ok(result.ok, result.log);
  const [values, size] = [debuggerValues(result.log), stateCommands().length];
  return {
    log: result.log,
    looks: result.screenshots.map((path, index) => {
      const [now = NaN, begun = NaN, missed, radius = NaN, at = NaN, length = NaN, crash] = values.slice(index * size, (index + 1) * size);
      return { path, frame: now - begun, missed, radius, heard: ((at - length) & 0xffff) / 4, crash };
    }),
  };
};

const rgbOf = (colour: number): readonly number[] => [colour >> 8, (colour >> 4) & 7, colour & 7].map((component) => component * 0x22);
type Model = { readonly pixels: Uint8Array; readonly colours: readonly (readonly number[])[] };
const whole = { x: 0, y: 0, width: visible.width, height: lakeLines };

/** A picture as wide as the ordinary screen, from this line of the monitor on, with a palette for each line. */
const frameOf = ({ pixels, colours }: Model, top: number): Frame => {
  const height = pixels.length / normal.width;
  return {
    width: whole.width,
    height: whole.height,
    rgb: Buffer.from(Array.from({ length: whole.height }, (_, y) => {
      const palette = (colours[Math.min(height - 1, Math.max(0, y - top))] ?? []).map(rgbOf);
      const line = y >= top && y < top + height ? pixels.subarray((y - top) * normal.width, (y - top + 1) * normal.width) : undefined;
      return Array.from({ length: whole.width }, (_, x) => {
        const inside = x >= normal.left && x < normal.left + normal.width;
        return palette[(inside ? line?.[x - normal.left] : 0) ?? 0] ?? [255, 0, 255];
      });
    }).flat(2)),
  };
};

const nothing: Model = { pixels: new Uint8Array(normal.width * lakeLines), colours: Array.from({ length: lakeLines }, () => [0]) };
/** The surface has left the screen in this picture. It stays, as what comes next has to be made ready. */
const lastOfLake = 772;
/**
 * What may be seen in a frame of the ending, the likeliest first. It is one picture, but for two parts of it: while they pull, the
 * surface may be a picture late, as it takes most of the time there is. And below it the moon is as large as there was time for: the
 * size that is known may be that of the next picture.
 */
const seenIn = (frame: number, radius: number): readonly (() => Frame)[] => {
  const picture = Math.floor(frame / 2);
  if (frame >= logo) return [() => frameOf(logoPicture(Math.min(frame, wakes + 10)), normal.top)];
  if (frame >= dark) return [() => frameOf(frame < counts ? nothing : countPicture(picture), 0)];
  const lake = Math.floor((frame - 1) / 2);
  const above = frame >= under + 6 ? [] : frame < tugs[0] ? [lake] : [lake, lake - 1];
  const below = frame < under + 2 ? [] : [0, 1, 2];
  return [
    ...above.map((shown) => () => frameOf(lakePicture(Math.min(shown, lastOfLake)), 0)),
    ...below.map((more) => () => frameOf(deepPicture(picture, radius + more), 0)),
  ];
};

type Comparison = ReturnType<typeof compareFrames>;
/** While they pull, the colour of a line may come late, as the interrupt waits for the end of an instruction: only left of the ordinary screen. */
const isSame = (seen: Comparison, frame: number): boolean =>
  seen.kind === 'same' || (seen.kind === 'different' && frame >= tugs[0] && frame < under + 6
    && seen.bounds.height === 1 && seen.bounds.x + seen.bounds.width <= normal.left);

/** While it bleeds most, a drop may be seen a frame late: src/effects/last.s. And the number may appear a picture late. */
const isBusy = (frame: number): boolean => (frame > 3040 && frame < 3190) || (frame > counts - 10 && frame < counts + 60);

test('it is a lake of blood, then you are below it, and then there are a number and a logo, in every wake-up state', async () => {
  await Promise.all(wakeUpStates.map(async (wakeUpState, state) => {
    // Each state has other frames, and all of them the changes. While the logo appears it is every frame, in one state or another.
    const own = [...new Set([
      ...Array.from({ length: 58 }, (_, index) => 12 + index * 64 + state * 17),
      ...Array.from({ length: 35 }, (_, index) => logo + index * 4 + state),
      ...[grabs, under, dark, ticks, runs, logo, wakes].flatMap((at) => [0, 1].map((later) => at + state * 2 + later)),
    ])].filter((frame) => !isBusy(frame) && frame < ends - 30).toSorted((one, other) => one - other);
    const { looks } = await run(`state${wakeUpState}`, own.map((frame) => look(begins + frame)), { wakeUpState });
    const wrong = await Promise.all(looks.map(async ({ path, frame, missed, radius, heard, crash }) => {
      const shown = crop(decodePng(await readFile(path)), whole);
      const seen = seenIn(frame, radius).reduce<Comparison | undefined>((found, expected) =>
        (found !== undefined && isSame(found, frame) ? found : compareFrames(expected(), shown)), undefined);
      return { frame, heard: heard - frame, missed, crash, seen };
    }));
    // As text: that is what fits on a screen when it fails.
    const isWrong = ({ frame, heard, missed, crash, seen }: (typeof wrong)[number]): boolean =>
      heard !== 0 || missed !== 0 || crash !== 0 || seen === undefined || !isSame(seen, frame);
    assert.deepEqual(wrong.filter(isWrong).map((each) => JSON.stringify(each)), []);
    // Boots differ by a few frames.
    assert.ok(looks.length === own.length && looks.every(({ frame }, index) => Math.abs(frame - (own[index] ?? NaN)) <= 8));
  }));
});

test('the last picture stays for ten minutes and longer, and nothing is heard any more', async () => {
  const last = begins + ends + 50;
  const { looks, log } = await run('for-ever', [
    look(last),
    { frame: last + 10, debuggerCommands: ['trace psg_write'] },
    { frame: last + 14, debuggerCommands: ['trace none'] },
    look(last + 30_500),
  ]);
  const captures = await Promise.all(looks.map(({ path }) => readFile(path)));
  assert.deepEqual(looks.map(({ missed, crash }) => [missed, crash]), [[0, 0], [0, 0]]);
  assert.equal(new Set(captures.map((capture) => digestOf(capture).sha256)).size, 1);
  const shown = crop(decodePng(captures[0] ?? Buffer.alloc(0)), whole);
  assert.deepEqual(seenIn(ends, 0).map((expected) => compareFrames(expected(), shown)), [{ kind: 'same' }]);
  const volumes = [...log.matchAll(/data reg=0x([89a]) val=0x([0-9a-f]+) /g)].map((match) => Number.parseInt(match[2] ?? '', 16));
  assert.deepEqual([...new Set(volumes)], [0]);
});
