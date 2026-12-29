/**
 * The demo itself, booted from the floppy image: every part shows what it should, in
 * every round for eleven minutes and in every wake-up state, and no frame is lost.
 *
 * Needs the installed toolchain: npm run toolchain:install
 */

import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build, repoRoot } from '../../tools/build/build.ts';
import { labelAddresses } from '../../tools/build/memory.ts';
import { compareFrames, crop } from '../../tools/frames/frame.ts';
import type { Frame, Region } from '../../tools/frames/frame.ts';
import { checkGolden } from '../../tools/frames/golden.ts';
import { decodePng } from '../../tools/frames/png.ts';
import { faded, fullLevel, levelAt } from '../../tools/graphics/fade.ts';
import { logo } from '../../tools/graphics/logo.ts';
import { normal } from '../../tools/graphics/overscan.ts';
import { pentagramField, plasmaFrame } from '../../tools/graphics/plasma.ts';
import { encodeStrip, scrollText, scrollWave, stripHeight } from '../../tools/graphics/scroller.ts';
import { goldPalette } from '../../tools/graphics/uncial.ts';
import { debuggerValues } from '../../tools/hatari/log.ts';
import { wakeUpStates } from '../../tools/hatari/plan.ts';
import type { FrameAction, WakeUpState } from '../../tools/hatari/plan.ts';
import { runHatari } from '../../tools/hatari/run.ts';
import { parseListing } from '../../tools/measure/listing.ts';
import { dubstep } from '../../tools/sound/dubstep.ts';

/** The ordinary screen in a capture. */
const ordinary: Region = { x: normal.left, y: normal.top, width: normal.width, height: normal.height };

const failureDir = join(repoRoot, 'build', 'golden-failures');
const goldenOf = (name: string): string =>
  fileURLToPath(new URL(`../golden/${name}.png`, import.meta.url));

/**
 * When each part is looked at, in frames since power-on, in the first round. Boots differ:
 * the title begins at frame 1,097 or 8 frames earlier. So a picture is chosen
 * by the effect's own count of frames, out of as many captures as `span`.
 */
const parts = {
  title: { from: 1424, entry: 0, frame: 335 },
  tunnel: { from: 2324, entry: 1, frame: 230 },
  starTunnel: { from: 3024, entry: 2, frame: 247 },
  stars: { from: 3880, entry: 3, frame: 426 },
  plasma: { from: 4324, entry: 4, frame: 183 },
} as const;
type Part = keyof typeof parts;
const names = Object.keys(parts) as readonly Part[];
const span = 17;
const spanOf = (name: Part): readonly number[] =>
  Array.from({ length: span }, (_, index) => parts[name].from + index);
const loadingFrame = 700;

let dir = '';
let image = '';
let labels: ReadonlyMap<string, number> = new Map();

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'st-demo-demo-'));
  const outDir = join(dir, 'build');
  image = (await build({ outDir })).image;
  labels = labelAddresses(parseListing(await readFile(join(outDir, 'payload.lst'), 'utf8')));
});

after(async () => {
  await rm(dir, { recursive: true, force: true });
});

const addressOf = (label: string): number => {
  const address = labels.get(label);
  if (address === undefined) throw new Error(`no label ${label}`);
  return address;
};

const stateCommands = (): readonly string[] => [
  ...['effect_frame', 'frames_missed', 'sequence_now', 'music_next', 'music_start'].map(
    (label) => `e ($${addressOf(label).toString(16)}).l`,
  ),
  'e ($10004).w',
];

const run = async (name: string, actions: readonly FrameAction[], wakeUpState?: WakeUpState) => {
  const result = await runHatari(
    {
      media: { kind: 'floppy', image },
      display: 'headless',
      frames: Math.max(...actions.map(({ frame }) => frame)) + 5,
      actions,
      ...(wakeUpState === undefined ? {} : { wakeUpState }),
    },
    { outDir: join(dir, name) },
  );
  assert.ok(result.ok, result.log);
  const values = debuggerValues(result.log);
  const size = stateCommands().length;
  return {
    captures: await Promise.all(result.screenshots.map((path) => readFile(path))),
    paths: result.screenshots,
    states: Array.from({ length: values.length / size }, (_, index) =>
      values.slice(index * size, (index + 1) * size),
    ),
  };
};

const rgbOf = (colour: number): readonly number[] =>
  [colour >> 8, (colour >> 4) & 7, colour & 7].map((component) => component * 0x22);

/** The logo as the ordinary screen shows it, at this brightness and with the goat's eyes in this colour. */
const logoFrame = (level = fullLevel, eyes = faded(goldPalette[15] ?? 0, level)): Frame => ({
  width: normal.width,
  height: normal.height,
  rgb: Buffer.from(logo().pixels.flatMap((index) => rgbOf(index === 15 ? eyes : faded(goldPalette[index] ?? 0, level)))),
});

const screenOf = (capture: Buffer): Frame => crop(decodePng(capture), ordinary);

test('the logo is on the screen while the rest is still loading', async () => {
  const { captures } = await run('loading', [{ frame: loadingFrame, screenshot: 'loading.png' }]);
  const [capture = Buffer.alloc(0)] = captures;
  assert.deepEqual(compareFrames(logoFrame(), screenOf(capture)), { kind: 'same' });
});

/** The text in the lower border as title_frame draws it for this frame: the lines from 200 on. */
const textFrame = (frame: number, height: number): Frame => {
  const [strip, wave] = [encodeStrip(scrollText), scrollWave()];
  const colourAt = (x: number, y: number): number => {
    const column = Math.floor(x / 8);
    const down = wave.readInt16BE(2 * ((5 * frame + 6 * column) & 0xff)) / 160;
    const line = y - 2 - down;
    if (line < 0 || line >= stripHeight) return 0;
    const at = 4 * frame + x;
    const byte = (Math.floor(at / 8) * stripHeight + line) * 4;
    return [0, 1, 2, 3].reduce(
      (colour, plane) => colour | ((((strip[byte + plane] ?? 0) >> (7 - (at % 8))) & 1) << plane),
      0,
    );
  };
  return {
    width: normal.width,
    height,
    rgb: Buffer.from(
      Array.from({ length: normal.width * height }, (_, index) =>
        rgbOf(goldPalette[colourAt(index % normal.width, Math.floor(index / normal.width))] ?? 0),
      ).flat(),
    ),
  };
};

test('the text waves past below the logo, in the lower border, in every frame', async () => {
  const frames = Array.from({ length: 12 }, (_, index) => parts.title.from + index);
  const { captures, states } = await run(
    'title',
    frames.map((frame) => ({ frame, screenshot: `f${frame}.png`, debuggerCommands: stateCommands() })),
  );
  captures.forEach((capture, index) => {
    const picture = decodePng(capture);
    const height = 44;
    const text = crop(picture, { ...ordinary, y: ordinary.y + ordinary.height, height });
    // The debugger stops as a new frame begins. The capture is the one before it, and
    // showed what had been drawn in the frame before that.
    const [frame = NaN] = states[index] ?? [];
    assert.deepEqual(compareFrames(textFrame(frame - 1, height), text), { kind: 'same' }, `frame ${index}`);
  });
});

/** What voice B had for its volume when the handler of this frame looked. */
const volumeOf = (next: number, start: number): number => {
  // The highest byte of the address is the beat.
  const position = ((next & 0xffffff) - start) / 32;
  return dubstep.frames[position % dubstep.frames.length]?.registers[9] ?? 0;
};

const actionAt = (name: string, frame: number): FrameAction => ({
  frame,
  screenshot: `${name}-${frame}.png`,
  debuggerCommands: stateCommands(),
});

/** Where in a run that began with the spans of all parts the chosen picture of this one is. */
const chosen = (name: Part, states: readonly (readonly number[])[]): number => {
  const first = names.indexOf(name) * span;
  const counts = states.slice(first, first + span).map(([frame]) => frame);
  const index = counts.indexOf(parts[name].frame);
  assert.ok(index >= 0, `${name}: frame ${parts[name].frame} is not among ${counts.join(' ')}`);
  return first + index;
};

test('for more than ten minutes every part looks the same in every round, and no frame is lost', async () => {
  const round = dubstep.frames.length;
  const later = [1, 2, 3, 4, 5, 6, 7];
  const { captures, paths, states } = await run('rounds', [
    ...names.flatMap((name) => spanOf(name).map((frame) => actionAt(name, frame))),
    ...later.flatMap((index) => names.map((name) => actionAt(name, index * round + parts[name].from))),
  ]);
  names.forEach((name, part) => {
    const first = part * span;
    later.forEach((index) => {
      const at = names.length * span + (index - 1) * names.length + part;
      assert.deepEqual(states[at], states[first], `${name}, round ${index}`);
      assert.deepEqual(captures[at], captures[first], `${name}, round ${index}`);
    });
    const [, missed, entry, , , crash] = states[first] ?? [];
    assert.deepEqual([missed, crash], [0, 0], name);
    assert.equal(((entry ?? NaN) - addressOf('sequence')) / 12, parts[name].entry, name);
  });

  const goldens = await Promise.all(
    names
      .filter((name) => name !== 'plasma')
      .map((name) =>
        checkGolden({ golden: goldenOf(name), capture: paths[chosen(name, states)] ?? '', failureDir, name }),
      ),
  );
  assert.deepEqual(goldens.filter(({ ok }) => !ok).map(({ message }) => message), []);

  const at = chosen('plasma', states);
  const [frame = NaN, , , next = NaN, start = NaN] = states[at] ?? [];
  // Its handler works for the frame that is about to be shown.
  assert.deepEqual(
    compareFrames(plasmaFrame(pentagramField, frame, volumeOf(next, start)), decodePng(captures[at] ?? Buffer.alloc(0))),
    { kind: 'same' },
  );
});

/** The colour of the first pixel of the goat's eyes in a picture of the logo. */
const eyesIn = ({ rgb }: Frame): number => {
  const at = 3 * logo().pixels.indexOf(15);
  return [0, 1, 2].reduce((word, part) => (word << 4) | ((rgb[at + part] ?? 0) / 0x22), 0);
};

/** The brightest component in a capture, 0 to 7. */
const brightest = (capture: Buffer): number =>
  decodePng(capture).rgb.reduce((most, value) => Math.max(most, value), 0) / 0x22;

test('every part comes out of the dark and goes back into it, in even steps', async () => {
  // From well before the end of each part until after the next one is there: the loading
  // screen, the five parts, and the title of the next round.
  const changes = [1040, 2036, 2716, 3398, 4096, 5140];
  const window = 105;
  const all = await Promise.all(
    changes.map((from) =>
      run(`fade-${from}`, Array.from({ length: window }, (_, index) => actionAt('fade', from + index))),
    ),
  );
  const steps = Array.from({ length: 2 * fullLevel + 1 }, (_, index) => Math.abs(fullLevel - index));
  all.forEach(({ captures, states }, index) => {
    const levels = captures.map(brightest);
    const changed = levels.filter((level, at) => level !== levels[at - 1]);
    assert.deepEqual(changed, steps, `change ${index}`);
    assert.equal(states.at(-1)?.[1], 0, 'no frame is missed');
  });

  // The title of the first round: the whole logo, in each step.
  const title = all[0];
  const seen = (title?.captures ?? []).flatMap((capture, index) => {
    const [frame = 0, , entry] = title?.states[index] ?? [];
    if (entry !== addressOf('sequence') || frame < 2) return [];
    // The engine sets the palette as a frame begins, so the count is that of the picture.
    const level = levelAt(frame, Infinity);
    const picture = screenOf(capture);
    assert.deepEqual(compareFrames(logoFrame(level, eyesIn(picture)), picture), { kind: 'same' }, `frame ${frame}`);
    return [level];
  });
  assert.equal(new Set(seen).size, fullLevel);

  // The plasma, which has a palette per line. Its brightness is that of the frame before.
  const plasma = all[4];
  const colours = (plasma?.captures ?? []).flatMap((capture, index) => {
    const [frame = 0, , entry = 0, next = 0, start = 0] = plasma?.states[index] ?? [];
    if ((entry - addressOf('sequence')) / 12 !== parts.plasma.entry || frame < 2 || frame % 3 !== 0) return [];
    const level = levelAt(frame - 1, Infinity);
    const expected = plasmaFrame(pentagramField, frame, volumeOf(next, start), level);
    assert.deepEqual(compareFrames(expected, decodePng(capture)), { kind: 'same' }, `plasma frame ${frame}`);
    return [level];
  });
  assert.ok(new Set(colours).size >= fullLevel - 1);
});

test('it looks the same in every wake-up state', async () => {
  const pictures = await Promise.all(
    wakeUpStates.map(async (wakeUpState) => {
      const { captures, states } = await run(
        `state${wakeUpState}`,
        names.flatMap((name) => spanOf(name).map((frame) => actionAt(name, frame))),
        wakeUpState,
      );
      return names.map((name) => captures[chosen(name, states)]);
    }),
  );
  pictures.forEach((own, index) =>
    names.forEach((name, part) =>
      assert.deepEqual(own[part], pictures[0]?.[part], `${name}, wake-up state ${wakeUpStates[index]}`),
    ),
  );
});
