/**
 * The demo itself, booted from the floppy image: every part shows what it should, in
 * every round for twelve minutes and in every wake-up state, and no frame is lost.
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
import { beamed, beamStart, beamSteps } from '../../tools/graphics/beam.ts';
import { compareFrames, crop } from '../../tools/frames/frame.ts';
import type { Frame, Region } from '../../tools/frames/frame.ts';
import { checkGolden } from '../../tools/frames/golden.ts';
import { decodePng } from '../../tools/frames/png.ts';
import { crossProgram, crossTimes, starsWithCross } from '../../tools/graphics/cross.ts';
import { faceBegins, faceFrame, faceTimes } from '../../tools/graphics/face.ts';
import { faded, fullLevel, levelAt } from '../../tools/graphics/fade.ts';
import {
  distances, encodeLand, flowed, landChanges, landFrames, landLimits, landMap, landPatterns, landPicture, landRays, landRows, landTune, lavaFrames, skyAt,
  skyColour, view,
} from '../../tools/graphics/land.ts';
import { litPalette } from '../../tools/graphics/lights.ts';
import { bloodHeights, levelOfLine, withBlood } from '../../tools/graphics/loading.ts';
import { allOpen, displayedColumns, displayedLines, lineBytes, normal, visible } from '../../tools/graphics/overscan.ts';
import { legionPicture, legionSizes, legionTimes } from '../../tools/graphics/legion.ts';
import { pentagramField, plasmaFrame } from '../../tools/graphics/plasma.ts';
import { processionFrame } from '../../tools/graphics/procession.ts';
import { wallFrame } from '../../tools/graphics/wall.ts';
import { processionBegins, processionTimes, stepFrames } from '../../tools/procession/times.ts';
import { wallTimes } from '../../tools/wall/times.ts';
import { starColours, starsAt } from '../../tools/graphics/stars.ts';
import type { Star } from '../../tools/graphics/stars.ts';
import { loadingPicture } from '../../tools/graphics/title.ts';
import { glowSteps, placeOf, starTunnelView, tunnelFrame, tunnelView } from '../../tools/graphics/tunnel.ts';
import type { View } from '../../tools/graphics/tunnel.ts';
import { crashFrames, crashPicture, crashPictures, crashTimes, crashTune, frozenAt, frozenPicture } from '../../tools/graphics/crash.ts';
import { breaks, solidBegins, solidPicture, twist, twistFrame } from '../../tools/graphics/vectors.ts';
import { encodeStrip, scrollText, scrollWave, stripHeight } from '../../tools/graphics/scroller.ts';
import { logoPalette } from '../../tools/graphics/uncial.ts';
import { debuggerValues } from '../../tools/hatari/log.ts';
import { wakeUpStates } from '../../tools/hatari/plan.ts';
import type { FrameAction, RunSpec } from '../../tools/hatari/plan.ts';
import { runHatari } from '../../tools/hatari/run.ts';
import { digestOf } from '../../tools/lib/digest.ts';
import { dubstep, frameOfBar } from '../../tools/sound/dubstep.ts';
import { samplesPerFrame, tape, undone, voiceFrames, voiceTape } from '../../tools/sound/tapes.ts';
import type { SoundFrame } from '../../tools/sound/tune.ts';
import { labelsOf, reaching } from './moments.ts';

/** The ordinary screen in a capture. */
const ordinary: Region = { x: normal.left, y: normal.top, width: normal.width, height: normal.height };

const failureDir = join(repoRoot, 'build', 'golden-failures');
const goldenOf = (name: string): string =>
  fileURLToPath(new URL(`../golden/${name}.png`, import.meta.url));

/** When the title begins to prepare itself, or a little later, in frames since the demo took the interrupts. */
const begin = 65;

/** A round is longer than the tune, which goes a way round in the landscape, and stands still during the crash. */
const round = dubstep.frames.length + landFrames + crashFrames;

/**
 * When each part is looked at in the first round. A picture is chosen by the effect's own
 * count of frames, out of as many captures as `span`: 8 before it is expected, and 8 after.
 */
const parts = {
  title: { from: begin + 593, entry: 0, frame: 591 },
  land: { from: begin + 1300, entry: 1, frame: 319 },
  tunnel: { from: begin + 1210 + landFrames, entry: 2, frame: 230 },
  starTunnel: { from: begin + 1889 + landFrames, entry: 3, frame: 247 },
  stars: { from: begin + 2693 + landFrames, entry: 4, frame: 346 },
  solid: { from: begin + 3735 + landFrames, entry: 5, frame: 203 },
  plasma: { from: begin + 4234 + landFrames + crashFrames, entry: 6, frame: 183 },
  legion: { from: begin + 5994 + landFrames + crashFrames, entry: 7, frame: 900 },
  face: { from: begin + 7352 + landFrames + crashFrames, entry: 8, frame: 685 },
  procession: { from: begin + 8650 + landFrames + crashFrames, entry: 9, frame: 683 },
  hands: { from: begin + 9471 + landFrames + crashFrames, entry: 10, frame: 344 },
  scream: { from: begin + 10082 + landFrames + crashFrames, entry: 11, frame: 437 },
} as const;
type Part = keyof typeof parts;
const names = Object.keys(parts) as readonly Part[];
const span = 17;
const spanOf = (name: Part): readonly number[] =>
  Array.from({ length: span }, (_, index) => parts[name].from + index);

let dir = '';
let image = '';
let labels: ReadonlyMap<string, number> = new Map();
/** The moment at which the loading screen begins to be unpacked: it comes 9 frames later. */
let unpacking = '';
/** How many bytes are read from the disk while the blood rises. */
let loadedMeanwhile = 0;
/** Where the memory of the effects begins. */
let effectMemory = 0;

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'st-demo-demo-'));
  const outDir = join(dir, 'build');
  const built = await build({ outDir });
  image = built.image;
  effectMemory = (JSON.parse(await readFile(built.manifest, 'utf8')) as { memory: { effectMemory: number } }).memory.effectMemory;
  labels = await labelsOf(outDir);
  const packed = await labelsOf(outDir, 'packed.lst');
  unpacking = reaching(packed, 'show');
  // The routine is 4 bytes behind the start.
  const firstPart = (packed.get('first_part_end') ?? NaN) - (packed.get('show') ?? NaN) + 4;
  // The build puts a sum of 4 bytes behind what was assembled (tools/disk/payload.ts).
  loadedMeanwhile = (await readFile(join(outDir, 'packed.bin'))).length + 4 - firstPart;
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
  ...['effect_frame', 'frames_missed', 'sequence_now'].map((label) => `e ($${addressOf(label).toString(16)}).l`),
  ...['music_at', 'music_length'].map((label) => `e ($${addressOf(label).toString(16)}).w`),
  'e ($10004).w',
];

/** The frame of the tune that the chip gets next: both numbers are words, and 4 for each frame. */
const tunePosition = (at: number, length: number): number => ((at - length) & 0xffff) / 4;

const run = async (
  name: string,
  actions: readonly FrameAction[],
  options: Pick<RunSpec, 'after' | 'wakeUpState'> = {},
) => {
  const result = await runHatari(
    {
      media: { kind: 'floppy', image },
      display: 'headless',
      frames: Math.max(...actions.map(({ frame }) => frame)) + 5,
      actions,
      after: reaching(labels, 'interrupts_take'),
      ...options,
    },
    { outDir: join(dir, name) },
  );
  assert.ok(result.ok, result.log);
  const values = debuggerValues(result.log);
  const size = stateCommands().length;
  return {
    values,
    captures: await Promise.all(result.screenshots.map((path) => readFile(path))),
    paths: result.screenshots,
    states: Array.from({ length: values.length / size }, (_, index) =>
      values.slice(index * size, (index + 1) * size),
    ),
  };
};

const rgbOf = (colour: number): readonly number[] =>
  [colour >> 8, (colour >> 4) & 7, colour & 7].map((component) => component * 0x22);

/** The loading screen as the ordinary screen shows it. */
const loadingFrameOf = (heights: readonly number[]): Frame => ({
  width: normal.width,
  height: normal.height,
  rgb: Buffer.from(withBlood(loadingPicture(), heights).pixels.flatMap((index) => rgbOf(logoPalette[index] ?? 0))),
});

const contentOf = (label: string, size: 'w' | 'l'): string => `($${addressOf(label).toString(16)}).${size}`;

/** The moment at which the loading screen has nothing left to do. It fades out a frame or two later. */
const bloodAtTheTop = (): string => `${contentOf('loading_level', 'w')} = ${204 * levelOfLine}`;

/** Where the blood is, in each of the columns. */
const surfaceCommands = (): readonly string[] =>
  Array.from({ length: 40 }, (_, column) => `e ($${(addressOf('loading_surface') + column * 2).toString(16)}).w`);

const screenOf = (capture: Buffer): Frame => crop(decodePng(capture), ordinary);

test('the loading screen sets low resolution, whatever the one before it was', async () => {
  // Nothing resets the resolution before a boot sector runs. So have the ROM set medium: by a routine
  // in the last place of its queue, before the loading screen is unpacked. It runs once.
  // move.b #1,$ffff8260.l; clr.l $4ea.w; rts
  const routine = ['w w $e0000 $13fc $0001 $ffff $8260 $42b8 $04ea $4e75', 'w l $4ea $e0000'];
  const resolution = 'e ($ff8260).b';
  const { captures, values } = await run('medium', [
    { frame: 0, debuggerCommands: routine },
    { frame: 3, debuggerCommands: ['e ($456).l', resolution] },
    { frame: 110, screenshot: 'medium.png', debuggerCommands: [resolution, ...surfaceCommands()] },
  ], { after: unpacking });
  const [queue, before = NaN, after = NaN, ...surface] = values;
  assert.deepEqual([queue, before & 3], [0x4ce, 1], 'the ROM did not set medium resolution');
  assert.equal(after & 3, 0);
  const heights = surface.map((place) => normal.height - place / 160);
  assert.deepEqual(captures.map((capture) => compareFrames(loadingFrameOf(heights), screenOf(capture))), [{ kind: 'same' }]);
});

test('blood rises through the letters of the logo as the disk is read, and is at the top in the end', async () => {
  const debuggerCommands = [
    ...['loading_there', 'loading_bytes', 'loading_level', 'loading_frame'].map(
      (label, index) => `e ($${addressOf(label).toString(16)}).${index < 2 ? 'l' : 'w'}`,
    ),
    ...surfaceCommands(),
  ];
  // How fast the disk is read depends on the ROM. So wait until that much of it is there, and
  // then until the blood is that high.
  const moments = [
    ...[0.1, 0.4, 0.7, 0.95].map((part) => `${contentOf('loading_there', 'l')} > ${Math.round(part * loadedMeanwhile)}`),
    `${contentOf('loading_level', 'w')} > ${175 * levelOfLine}`,
    bloodAtTheTop(),
  ];
  const looks = await Promise.all(moments.map((after, index) =>
    run(`loading${index}`, [{ frame: 1, screenshot: 'loading.png', debuggerCommands }], { after })));
  const seen = looks.map(({ captures: [capture = Buffer.alloc(0)], values }) => {
    const [there = NaN, all = NaN, level = NaN, frame = NaN, ...surface] = values;
    assert.equal(all, loadedMeanwhile);
    const heights = surface.map((place) => normal.height - place / 160);
    // Half of the columns follow in each frame.
    const isNew = (_: number, column: number): boolean => column % 2 === frame % 2;
    assert.deepEqual(heights.filter(isNew), bloodHeights(level, frame).filter(isNew));
    const expected = loadingFrameOf(heights);
    assert.deepEqual(compareFrames(expected, screenOf(capture)), { kind: 'same' }, `level ${level}, frame ${frame}`);
    return { part: there / all, lines: level / levelOfLine };
  });
  // 150 lines for the disk, and it is never far behind.
  seen.slice(0, 4).forEach(({ part, lines }) =>
    assert.ok(lines <= part * 150 && lines > part * 150 - 8, `${lines} lines at ${part}`));
  assert.ok((seen[0]?.part ?? 1) < 0.2 && (seen[3]?.part ?? 0) > 0.9);
  assert.deepEqual(seen.at(-1), { part: 1, lines: 204 });
});

test('the loading screen stays whole until it fades out', async () => {
  // main moves the samples and the tune about meanwhile, and the screen is in memory it may use.
  const { captures } = await run('loading-end', [{ frame: 1, screenshot: 'loading-end.png' }], {
    after: reaching(labels, 'interrupts_take'),
  });
  const full = loadingFrameOf(Array.from({ length: 40 }, () => normal.height));
  assert.deepEqual(captures.map((capture) => compareFrames(full, screenOf(capture))), [{ kind: 'same' }]);
});

const picture = beamed(beamSteps);

/**
 * The whole monitor as title_vbl draws it in this frame, at this brightness. The colour of the goat's
 * eyes is that of the capture. So is that of the few pixels a ghost gives the same colour 15 where it
 * goes over a letter: the eyes have left their glow in some of the lines.
 */
const titleFrame = (frame: number, level: number, shown: Frame): Frame => {
  const eyes = eyesIn(shown);
  const [strip, wave] = [encodeStrip(scrollText), scrollWave()];
  const [bytes, textTop, highest] = [lineBytes(allOpen), normal.top + normal.height, 231];
  // The lights are those of the frame itself, the text was drawn in the one before.
  const palettes = Array.from({ length: displayedLines(allOpen).end }, (_, line) =>
    litPalette(line, frame + 1).map((colour, index) => (index === 15 ? eyes : faded(colour, level))));
  // The line at which the bottom border is opened has no time for colours 8 to 15.
  const without = 229;
  const logo = beamed(frame - beamStart);
  const textAt = (column: number, y: number): number => {
    const down = wave.readInt16BE(2 * ((5 * frame + 6 * Math.floor(column / 8)) & 0xff)) / bytes;
    const line = y - highest - down;
    if (line < 0 || line >= stripHeight) return 0;
    const at = 4 * frame + column;
    const byte = (Math.floor(at / 8) * stripHeight + line) * 4;
    return [0, 1, 2, 3].reduce(
      (colour, plane) => colour | ((((strip[byte + plane] ?? 0) >> (7 - (at % 8))) & 1) << plane),
      0,
    );
  };
  const colourAt = (x: number, y: number): number => {
    const { start, end } = displayedColumns(allOpen, y);
    if (x < start || x >= end || y >= displayedLines(allOpen).end) return 0;
    // With the left border open the picture is 4 pixels further left.
    return y < textTop ? (logo.pixels[y * visible.width + x] ?? 0) : textAt(x + 4, y);
  };
  const lit = (x: number, y: number): readonly number[] => {
    const [colour, index] = [colourAt(x, y), y * visible.width + x];
    if (colour === 15 && picture.pixels[index] !== 15) return [...shown.rgb.subarray(3 * index, 3 * index + 3)];
    // Colours 1 to 7 of the next line come in while the end of this one is drawn.
    const ahead = y > 0 && colour > 0 && colour < 8 && x >= 373 + 4 * colour ? 1 : 0;
    const line = Math.max(0, y - 1) + ahead - (y === without && colour >= 8 ? 1 : 0);
    return rgbOf(palettes[line]?.[colour] ?? 0);
  };
  return {
    ...visible,
    rgb: Buffer.from(
      Array.from({ length: visible.width * visible.height }, (_, index) =>
        lit(index % visible.width, Math.floor(index / visible.width))).flat(),
    ),
  };
};

/** The colour of the first pixel of the goat's eyes in a capture of the title. */
const eyesIn = ({ rgb }: Frame): number => {
  const at = 3 * picture.pixels.indexOf(15);
  return [0, 1, 2].reduce((word, part) => (word << 4) | ((rgb[at + part] ?? 0) / 0x22), 0);
};

test('the title fills the whole monitor, and its text waves past from edge to edge, in every frame', async () => {
  const frames = Array.from({ length: 12 }, (_, index) => parts.title.from + index);
  const { captures, states } = await run(
    'title',
    frames.map((frame) => ({ frame, screenshot: `f${frame}.png`, debuggerCommands: stateCommands() })),
  );
  captures.forEach((capture, index) => {
    const shown = decodePng(capture);
    // The debugger stops as a new frame begins. The capture is the one before it, and
    // showed what had been drawn in the frame before that.
    const [frame = NaN] = states[index] ?? [];
    assert.deepEqual(compareFrames(titleFrame(frame - 1, fullLevel, shown), shown), { kind: 'same' }, `frame ${index}`);
  });
});

test('the letters are beamed onto the seal line by line, until the whole logo is there', async () => {
  // Before the first one, in each word, as the last pairs land, and long after that.
  const steps = [-20, 0, 8, 40, 100, 200, 262, 290, 330, 400, 460, 480, beamSteps - 2, beamSteps, beamSteps + 200];
  const ownFrames = parts.title.from + 8 - parts.title.frame;
  const { captures, states } = await run('beam', steps.flatMap((step) =>
    [0, 1].map((later) => actionAt('title', ownFrames + beamStart + step + later))));
  captures.forEach((capture, index) => {
    const [frame = NaN, missed] = states[index] ?? [];
    assert.equal(missed, 0);
    const shown = decodePng(capture);
    assert.deepEqual(
      compareFrames(titleFrame(frame - 1, levelAt(frame - 1, Infinity), shown), shown), { kind: 'same' }, `frame ${frame}`);
  });
  assert.ok((states[0]?.[0] ?? NaN) < beamStart && (states.at(-1)?.[0] ?? NaN) > beamStart + beamSteps);
});

/** The frame of the tune that the player is at. */
const tuneFrameAt = (next: number, start: number): SoundFrame | undefined =>
  dubstep.frames[tunePosition(next, start) % dubstep.frames.length];

/** How far the bass was open when the handler of this frame looked. */
const volumeOf = (next: number, start: number): number => {
  const frame = tuneFrameAt(next, start);
  // Without samples there is the upper byte of a tone in the same place.
  return frame?.samples?.wobble ?? frame?.registers[3] ?? 0;
};

const actionAt = (name: string, frame: number): FrameAction => ({
  frame,
  screenshot: `${name}-${frame}.png`,
  debuggerCommands: stateCommands(),
});

test('the landscape is worked out while the voice speaks, and is what the model of it says', async () => {
  // Where the map is, and the tables behind the two screens: the equates in src/effects/land.s.
  const memory = effectMemory;
  const map = encodeLand();
  const tables = memory + (map.length * 3) / 2 + 2 * 32000;
  const [patterns, places, ways] = [landPatterns(), landRows(), landRays()];
  type Table = { readonly name: string; readonly at: number; readonly expected: Buffer; readonly isUsed?: (at: number) => boolean };
  const all: readonly Table[] = [
    { name: 'map', at: memory, expected: map },
    { name: 'again', at: memory + map.length, expected: map.subarray(0, map.length / 2) },
    // Between what is used is still what was needed for the map.
    { name: 'patterns', at: tables, expected: patterns, isUsed: (at) => at % 512 < 4 * (patterns.length / 512) },
    { name: 'places', at: tables + patterns.length, expected: places, isUsed: (at) => at % 256 < 2 * distances.length },
    { name: 'ways', at: tables + patterns.length + places.length, expected: ways },
    { name: 'limits', at: landChanges + 0x180, expected: landLimits() },
  ];
  const outDir = join(dir, 'land-tables');
  const result = await runHatari(
    {
      media: { kind: 'floppy', image },
      display: 'headless',
      frames: 2,
      after: reaching(labels, 'land_frame'),
      actions: [{
        frame: 1,
        debuggerCommands: all.map(({ name, at, expected }) => `savebin ${name}.bin $${at.toString(16)} ${expected.length}`),
      }],
    },
    { outDir },
  );
  assert.ok(result.ok, result.log);
  await Promise.all(all.map(async ({ name, expected, isUsed = () => true }) => {
    const there = await readFile(join(outDir, `${name}.bin`));
    assert.equal(there.length, expected.length);
    assert.equal(expected.findIndex((value, at) => isUsed(at) && there[at] !== value), -1, name);
  }));
});

test('a landscape is flown over at 25 pictures a second, and every pixel is where it should be', async () => {
  const map = landMap();
  // While it fades in, then an odd number of frames apart, so that both frames of a picture are seen, and until the end.
  const moments = [
    ...Array.from({ length: 20 }, (_, index) => index),
    ...Array.from({ length: 41 }, (_, index) => 27 + index * 13),
    ...Array.from({ length: 18 }, (_, index) => 566 + index),
  ];
  const own = [
    `e ${contentOf('land_flow', 'w')}`, `e ${contentOf('fade_level', 'w')}`, 'e ($466).l', `e ${contentOf('effect_started', 'l')}`,
  ];
  const { captures, values } = await run('land', moments.map((moment) => ({
    frame: parts.land.from + 8 - parts.land.frame + 3 + moment,
    screenshot: `land-${moment}.png`,
    debuggerCommands: [...own, ...stateCommands()],
  })));
  const size = own.length + stateCommands().length;
  captures.forEach((capture, index) => {
    const [flow = NaN, level = NaN, now = NaN, started = NaN, , missed, , next = NaN, start = NaN] =
      values.slice(index * size, (index + 1) * size);
    const frame = now - started;
    assert.equal(missed, 0, `frame ${frame}`);
    // Picture n is seen in frames 2n + 1 and 2n + 2.
    const picture = Math.floor((frame - 1) / 2);
    const palette = flowed(Math.floor(flow / lavaFrames));
    // There is no sky in the first frame, which is nearly dark.
    const skyIn = (at: number): number => (frame > 1 ? skyAt(Math.floor(at / normal.width) - view.top) : 0);
    const colours = [...landPicture(map, picture)].map((pixel, at) =>
      faded(pixel === skyColour ? skyIn(at) : palette[pixel] ?? 0, level));
    const expected: Frame = { width: normal.width, height: normal.height, rgb: Buffer.from(colours.flatMap(rgbOf)) };
    const shown = decodePng(capture);
    assert.deepEqual(compareFrames(expected, crop(shown, ordinary)), { kind: 'same' }, `frame ${frame}`);
    [0, normal.left + normal.width].forEach((x) => {
      const border = crop(shown, { x, y: 0, width: normal.left, height: shown.height });
      assert.ok(border.rgb.every((part) => part === 0), `the border in frame ${frame}`);
    });
    // The tune goes a way round: from where the drop would come, and back to the bars that lead to it.
    const beyond = frame - 1;
    const back = landTune.returns - landTune.to;
    const heard =
      beyond === 0 ? landTune.leaves : beyond < back ? landTune.to + beyond : landTune.again + beyond - back;
    assert.equal(tunePosition(next, start), heard === landTune.again ? landTune.returns : heard, `the tune in frame ${frame}`);
  });
});

const starFrame = (stars: readonly Star[]): Frame => {
  const planes = stars.reduce((all, { x, y, isBright }) => {
    const at = y * visible.width + x;
    all[at] = (all[at] ?? 0) | (isBright ? 2 : 1);
    return all;
  }, new Uint8Array(visible.width * visible.height));
  return { ...visible, rgb: Buffer.from([...planes].flatMap((colour) => rgbOf(starColours[colour] ?? 0))) };
};

test('both tunnels fill the whole monitor, and every block shows its place in the texture', async () => {
  const views: readonly (readonly [Part, View])[] = [['tunnel', tunnelView], ['starTunnel', starTunnelView]];
  const looked = 8;
  const { captures, states } = await run('tunnels', views.flatMap(([name]) =>
    spanOf(name).slice(0, looked).map((frame) => actionAt(name, frame))));
  captures.forEach((capture, index) => {
    const [name, view] = views[Math.floor(index / looked)] ?? ['tunnel', tunnelView];
    const [frame = NaN, missed, , next = NaN, start = NaN] = states[index] ?? [];
    assert.equal(missed, 0);
    // Drawn in two frames, and shown in the two after them.
    const picture = Math.floor((frame - 2) / 2);
    // The volume was that of the frame before it was begun.
    const begun = next - (frame - 2 * picture + 1) * 4;
    const place = placeOf(picture, Math.floor(volumeOf(begun, start) / 2));
    const shown = decodePng(capture);
    assert.ok(
      Array.from({ length: glowSteps }, (_, step) => compareFrames(tunnelFrame(view, place, step), shown).kind).includes('same'),
      `${name}, frame ${frame}`,
    );
  });
});

test('all 2,048 stars are where they should be, up to the edges of the monitor', async () => {
  const { captures, states } = await run('stars', spanOf('stars').slice(0, 6).map((frame) => actionAt('stars', frame)));
  // The credits are in front of the stars in the middle. Around them nothing is.
  const [top, bottom] = [normal.top + 30, normal.top + 30 + 6 * 24];
  const around: readonly Region[] = [
    { x: 0, y: 0, width: visible.width, height: top },
    { x: 0, y: bottom, width: visible.width, height: visible.height - bottom },
    { x: 0, y: top, width: 44, height: bottom - top },
    { x: 364, y: top, width: visible.width - 364, height: bottom - top },
  ];
  captures.forEach((capture, index) => {
    const [frame = NaN] = states[index] ?? [];
    const stars = starsAt(frame - 1);
    assert.equal(stars.length, 2048);
    const expected = starFrame(stars);
    const shown = decodePng(capture);
    around.forEach((region) =>
      assert.deepEqual(compareFrames(crop(expected, region), crop(shown, region)), { kind: 'same' }, `frame ${index}, ${region.x},${region.y}`),
    );
  });
});

test('a cross grows that only the stars show, and each of them is where it should be', async () => {
  const { start, end } = crossTimes;
  // In frames of the effect, or up to 8 more, as boots differ. In the last ones nothing changes
  // any more, and it does not fade out yet.
  const moments = [start - 4, start + 40, start + 100, start + 150, start + 205, end - 9, end + 2];
  const { captures, states } = await run('cross', moments.flatMap((moment) =>
    [0, 1].map((later) => actionAt('stars', parts.stars.from - parts.stars.frame + 12 + moment + later))));
  const program = crossProgram();
  captures.forEach((capture, index) => {
    const [frame = NaN, missed] = states[index] ?? [];
    assert.equal(missed, 0);
    assert.deepEqual(compareFrames(starFrame(starsWithCross(frame - 1, program)), decodePng(capture)), { kind: 'same' }, `frame ${frame}`);
  });
});

test('the cross is there again, solid, and turns above two words in every frame', async () => {
  // From when it has faded in to when it begins to fade out, and every one around the moment in which the
  // text says something else, until it freezes. And of each time the reception is bad the first picture, those that are only
  // noise, and the first one that is whole again.
  const broken = breaks.map(({ picture }) => picture);
  const moments = [...new Set([
    ...Array.from({ length: 19 }, (_, index) => 20 + index * 10),
    ...Array.from({ length: 36 }, (_, index) => 212 + index),
    ...Array.from({ length: 16 }, (_, index) => 260 + index * 10),
    ...broken.filter((picture) => !broken.includes(picture - 1)),
    ...broken.filter((picture) => !broken.includes(picture + 1)).map((picture) => picture + 1),
    ...breaks.filter(({ snow }) => snow !== 0).map(({ picture }) => picture),
  ])].filter((picture) => picture <= frozenPicture).toSorted((one, other) => one - other);
  const ownFrames = parts.solid.from + 8 - parts.solid.frame;
  const shown = `e ($${addressOf('solid_shown').toString(16)}).w`;
  const { captures, values } = await run('solid', moments.map((moment) => ({
    frame: ownFrames + moment,
    screenshot: `solid-${moment}.png`,
    debuggerCommands: [shown, ...stateCommands()],
  })));
  const size = stateCommands().length + 1;
  const pictures = moments.map((_, index) => values[index * size] ?? NaN);
  // A new one in every frame: they are counted as the frames are.
  assert.equal(new Set(pictures.map((picture, index) => picture - (moments[index] ?? NaN))).size, 1);
  // The tune is a frame ahead of what is seen: the frame that is played next is the one asked for.
  const struck = pictures.map((picture, index) => {
    const [next = NaN, start = NaN] = values.slice(index * size + 4, index * size + 6);
    return picture + twistFrame - (tunePosition(next, start) - 1);
  });
  // The tune crackles when the picture breaks up: tools/sound/dubstep.ts.
  assert.deepEqual([...new Set(struck)], [twistFrame - solidBegins]);
  assert.equal(pictures.filter((picture) => twist[picture - (struck[0] ?? NaN)] !== undefined).length, twist.length);
  captures.forEach((capture, index) => {
    const picture = pictures[index] ?? NaN;
    const { pixels, palette } = solidPicture(picture, struck[0]);
    const expected: Frame = {
      width: normal.width,
      height: normal.height,
      rgb: Buffer.from([...pixels].flatMap((colour) => rgbOf(palette[colour] ?? 0))),
    };
    assert.equal(values[index * size + 2], 0, 'no frame is missed');
    assert.deepEqual(compareFrames(expected, screenOf(capture)), { kind: 'same' }, `picture ${picture}`);
  });
});

test('then it freezes, there are bombs, and out of them comes the cross again, of pentagrams', async () => {
  // The first picture, every one while the bombs come, and the first ones of each change. The debugger
  // stops as a new frame begins, so a moment is known by what the demo has counted, not by the frame.
  const own = [
    ...Array.from({ length: 13 }, (_, index) => 1 + index * 10),
    ...Array.from({ length: 24 }, (_, index) => crashTimes.flood + index),
    ...[crashPictures.turn, crashPictures.star, crashPictures.leap].flatMap((picture) =>
      Array.from({ length: 12 }, (_, index) => crashTimes.swap + picture + index * 3)),
    ...Array.from({ length: 40 }, (_, index) => crashTimes.swap + crashPictures.leap + 40 + index * 10),
    // They go one by one, and only the sign behind them is left.
    ...Array.from({ length: 24 }, (_, index) => crashTimes.swap + crashPictures.goes + index * 5),
  ];
  const moments = [...new Set(own)].toSorted((one, other) => one - other);
  const freezes = parts.solid.from + 8 - parts.solid.frame + frozenPicture;
  const words = ['crash_clock', 'crash_shown', 'solid_struck'].map((label) => `e ($${addressOf(label).toString(16)}).w`);
  const { captures, values } = await run('crash', moments.map((moment) => ({
    frame: freezes + moment,
    screenshot: `crash-${moment}.png`,
    debuggerCommands: [...words, ...stateCommands()],
  })));
  const size = stateCommands().length + words.length;
  captures.forEach((capture, index) => {
    const [clock = NaN, shown = NaN, struck = NaN, , missed, , next = NaN, start = NaN, crash] =
      values.slice(index * size, (index + 1) * size);
    assert.deepEqual([missed, crash], [0, 0], 'no frame is missed, and the ROM knows of no crash');
    const isFrozen = shown === 0xffff;
    assert.equal(isFrozen, clock < crashTimes.swap);
    // The one before was chosen by the count of the frame before.
    if (!isFrozen) assert.equal(shown, clock - crashTimes.swap);
    const { pixels, palette } = isFrozen ? frozenAt(clock, struck) : crashPicture(shown);
    const expected: Frame = {
      width: normal.width,
      height: normal.height,
      rgb: Buffer.from([...pixels].flatMap((colour) => rgbOf(palette[colour] ?? 0))),
    };
    assert.deepEqual(compareFrames(expected, screenOf(capture)), { kind: 'same' }, `frame ${clock}`);
    const heard = tunePosition(next, start);
    const since = clock - crashTimes.swap - crashPictures.leap;
    assert.equal(heard, since < 0 ? crashTune.stops : crashTune.again + since + 1, `the tune in frame ${clock}`);
  });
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
  const later = [1, 2];
  const { captures, paths, states } = await run('rounds', [
    ...names.flatMap((name) => spanOf(name).map((frame) => actionAt(name, frame))),
    ...later.flatMap((index) => names.map((name) => actionAt(name, index * round + parts[name].from))),
  ]);
  names.forEach((name, part) => {
    const first = part * span;
    later.forEach((index) => {
      const at = names.length * span + (index - 1) * names.length + part;
      assert.deepEqual(states[at], states[first], `${name}, round ${index}`);
      assert.equal(sumOf(captures[at]), sumOf(captures[first]), `${name}, round ${index}`);
    });
    const [, missed, entry, , , crash] = states[first] ?? [];
    assert.deepEqual([missed, crash], [0, 0], name);
    assert.equal(((entry ?? NaN) - addressOf('sequence')) / 12, parts[name].entry, name);
  });

  const goldens = await Promise.all(
    names
      .filter((name) => name === 'title' || name === 'stars')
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

test('the shadow of the text goes by over the plasma, bent by its waves, until it is gone', async () => {
  const moments = [60, 400, 720, 940].flatMap((frame) => [0, 1].map((later) => parts.plasma.from - 175 + frame + later));
  const { captures, states } = await run('shadow', moments.map((frame) => actionAt('plasma', frame)));
  captures.forEach((capture, index) => {
    const [frame = NaN, missed, , next = NaN, start = NaN] = states[index] ?? [];
    assert.equal(missed, 0);
    const expected = plasmaFrame(pentagramField, frame, volumeOf(next, start));
    assert.deepEqual(compareFrames(expected, decodePng(capture)), { kind: 'same' }, `frame ${frame}`);
  });
});

test('the zoom is drawn while it goes on, one pentagram is left, and from it come the crosses, which burn in the end', async () => {
  const { rests, turns, chain, dims, dark, counts, curves, reached, ends, burns, returns, runs, alone } = legionTimes;
  const own = [
    // From the first one on, until all pictures are there.
    ...Array.from({ length: 125 }, (_, index) => 18 + index),
    ...Array.from({ length: 40 }, (_, index) => 145 + index * 9),
    // The changes from one to the other, frame by frame where 8 screens are shown in turn.
    ...[rests, turns, chain, dims, dark, counts, ...curves, reached, ends, ...burns, returns, runs, alone].flatMap((at) =>
      Array.from({ length: 13 }, (_, index) => at - 3 + index)),
    ...Array.from({ length: 43 }, (_, index) => rests + index * 23),
    // The last flame, until it is gone.
    ...Array.from({ length: 16 }, (_, index) => alone + 10 + index),
  ];
  const clocks = [...new Set(own)].toSorted((one, other) => one - other);
  const starts = parts.legion.from + 8 - parts.legion.frame - 16;
  const words = ['legion_shown', 'fade_level'].map((label) => `e ($${addressOf(label).toString(16)}).w`);
  const beatOf = `e ($${addressOf('music_beat').toString(16)}).b`;
  const size = stateCommands().length + 3;
  const thirds = [0, 1, 2].map((part) => clocks.filter((_, index) => Math.floor((index * 3) / clocks.length) === part));
  await Promise.all(thirds.map(async (some, part) => {
    const { captures, values } = await run(`legion-${part}`, some.map((clock) => ({
      frame: starts + clock,
      screenshot: `legion-${clock}.png`,
      debuggerCommands: [...words, beatOf, ...stateCommands()],
    })));
    captures.forEach((capture, index) => {
      const [next = NaN, level = NaN, beat = NaN, , missed] = values.slice(index * size, (index + 1) * size);
      assert.deepEqual([next, missed], [some[index], 0], `frame ${some[index]}`);
      const { pixels, palette } = legionPicture(next - 1, beat >> 5);
      const colours = Array.from(palette, (colour) => rgbOf(faded(colour, level)));
      const expected: Frame = {
        width: normal.width,
        height: normal.height,
        rgb: Buffer.from([...pixels].flatMap((colour) => colours[colour] ?? [])),
      };
      assert.deepEqual(compareFrames(expected, screenOf(capture)), { kind: 'same' }, `frame ${next}`);
    });
  }));
});

/** When the first frame of the tune would be seen, if it had not gone a way round, in frames since the demo took the interrupts. */
const tuneStarts = (): number => parts.legion.from + 8 - parts.legion.frame - 16 - (legionSizes['LEGION_BEGINS'] ?? NaN) + 1;

test('a flame goes past a face in the dark, its eyes open and follow it, and are left when it is gone', async () => {
  // Nothing is seen while it is made ready. Then the changes frame by frame, and all of the way.
  const { burns, stops, opens, looks, back, dies, dark, blinks, closes, ends } = faceTimes;
  const own = [...new Set([
    ...Array.from({ length: 153 }, (_, index) => 60 + index * 8),
    ...[burns, stops, opens, opens + 24, looks, back, dies, dark, blinks, closes].flatMap((at) =>
      Array.from({ length: 24 }, (_, index) => at - 4 + index)),
  ])].filter((frame) => frame < ends).toSorted((one, other) => one - other);
  // The effect counts its frames from when it is ready, the tune from where the part begins.
  const starts = tuneStarts() + faceBegins;
  const size = stateCommands().length;
  const thirds = [0, 1, 2].map((part) => own.filter((_, index) => Math.floor((index * 3) / own.length) === part));
  await Promise.all(thirds.map(async (some, part) => {
    const { captures, values } = await run(`face-${part}`, some.map((frame) => actionAt('face', starts + frame)));
    captures.forEach((capture, index) => {
      const [, missed, entry = NaN, next = NaN, start = NaN, crash] = values.slice(index * size, (index + 1) * size);
      const frame = tunePosition(next, start) - 1 - faceBegins;
      assert.deepEqual([frame, missed, crash, (entry - addressOf('sequence')) / 12], [some[index], 0, 0, parts.face.entry]);
      assert.deepEqual(compareFrames(faceFrame(frame), decodePng(capture)), { kind: 'same' }, `frame ${frame}`);
    });
  }));
});

test('monks come step by step, stop and look up, and in the end only their eyes are left', async () => {
  const { appears, bright, stops, lifts, watches, opens, dims, dark, blinks, out, last, ends } = processionTimes;
  const own = [...new Set([
    ...Array.from({ length: 80 }, (_, index) => 100 + index * 13),
    // Each picture of two steps, and the changes.
    ...Array.from({ length: Math.ceil(2 * stepFrames) }, (_, index) => 300 + index),
    ...[appears, bright, stops, lifts, lifts + 24, watches, opens, dims, dark, blinks, out, last, ends - 16].flatMap((at) =>
      Array.from({ length: 16 }, (_, index) => at - 4 + index)),
  ])].filter((frame) => frame < ends).toSorted((one, other) => one - other);
  const starts = tuneStarts() + processionBegins;
  const size = stateCommands().length;
  const thirds = [0, 1, 2].map((part) => own.filter((_, index) => Math.floor((index * 3) / own.length) === part));
  await Promise.all(thirds.map(async (some, part) => {
    const { captures, values } = await run(`procession-${part}`, some.map((frame) => actionAt('procession', starts + frame)));
    captures.forEach((capture, index) => {
      const [, missed, entry = NaN, next = NaN, start = NaN, crash] = values.slice(index * size, (index + 1) * size);
      const frame = tunePosition(next, start) - 1 - processionBegins;
      assert.deepEqual([frame, missed, crash, (entry - addressOf('sequence')) / 12], [some[index], 0, 0, parts.procession.entry]);
      const [{ shown, early, late }, { rgb }] = [processionFrame(frame), decodePng(capture)];
      const wrong = Array.from({ length: rgb.length / 3 }, (_, pixel) => rgb.readUIntBE(pixel * 3, 3)).findIndex((colour, pixel) =>
        [shown, early, late].every((each) => each.rgb.readUIntBE(pixel * 3, 3) !== colour));
      assert.equal(wrong, -1, `frame ${frame}, x ${wrong % shown.width}, y ${Math.floor(wrong / shown.width)}`);
    });
  }));
});

test('hands press through a wall that is a skin, and then a face, which screams', async () => {
  const starts = tuneStarts();
  const size = stateCommands().length;
  await Promise.all((['hands', 'scream'] as const).map(async (act) => {
    const { begins, lights, from, to, dark, ends } = wallTimes[act];
    const own = [...new Set([
      ...Array.from({ length: 60 }, (_, index) => 70 + index * 13),
      ...[lights, from, to, dark].flatMap((at) => Array.from({ length: 16 }, (_, index) => at - 4 + index)),
    ])].filter((frame) => frame < ends - 1).toSorted((one, other) => one - other);
    const { captures, values } = await run(`wall-${act}`, own.map((frame) => actionAt(act, starts + begins + frame)));
    captures.forEach((capture, index) => {
      const [, missed, entry = NaN, next = NaN, start = NaN, crash] = values.slice(index * size, (index + 1) * size);
      const frame = tunePosition(next, start) - 1 - begins;
      assert.deepEqual([frame, missed, crash, (entry - addressOf('sequence')) / 12], [own[index], 0, 0, parts[act].entry]);
      assert.deepEqual(compareFrames(wallFrame(act, frame), decodePng(capture)), { kind: 'same' }, `${act}, frame ${frame}`);
    });
  }));
});

/** For comparing captures: Node runs out of memory when it describes how two pictures differ. */
const sumOf = (capture: Buffer | undefined): string => (capture ? digestOf(capture).sha256 : 'none');

/** The brightest component in a capture, 0 to 7. */
const brightest = (capture: Buffer): number =>
  decodePng(capture).rgb.reduce((most, value) => Math.max(most, value), 0) / 0x22;

test('every part comes out of the dark and goes back into it, in even steps', async () => {
  // From well before the end of each part until after the next one is there: the loading
  // screen, all parts but the three behind the face, and the title of the next round. Those three are all dark in between,
  // and other tests compare them frame by frame.
  const changes = [
    860, ...[860, 1594, 2285, 3490, 3954 + crashFrames, 5051 + crashFrames, 6587 + crashFrames, 7867 + crashFrames + dubstep.frames.length - faceBegins - faceTimes.ends].map((after) => after + landFrames),
  ].map((after) => begin + after);
  const window = 190;
  const actionsFrom = (from: number): readonly FrameAction[] =>
    Array.from({ length: window }, (_, index) => actionAt('fade', from + index));
  const all = await Promise.all([
    // The loading screen fades out as soon as the interrupts are taken.
    run('fade-loading', actionsFrom(1), { after: bloodAtTheTop() }),
    ...changes.map((from) => run(`fade-${from}`, actionsFrom(from))),
  ]);
  const steps = Array.from({ length: 2 * fullLevel + 1 }, (_, index) => Math.abs(fullLevel - index));
  const signLevel = Math.max(...crashPicture(crashPictures.goes + 100).palette.filter((_, colour) => colour % 4 === 0).map((colour) => colour >> 8));
  assert.equal(signLevel, 4);
  all.forEach(({ captures, states }, index) => {
    const levels = captures.map(brightest);
    const changed = levels.filter((level, at) => level !== levels[at - 1]);
    // In the end of the crash only the sign is left, which is dark red.
    // And once the endless pentagram is there, its light goes with the beat.
    // The face comes out of the dark by its own light.
    const compared = index === 7 ? changed.slice(0, steps.length) : index === 8 ? changed.slice(0, fullLevel + 1) : changed;
    const expected = index === 6 ? steps.slice(fullLevel - signLevel)
      : index === 8 ? steps.slice(0, fullLevel + 1) : index === 9 ? steps.slice(fullLevel) : steps;
    assert.deepEqual(compared, expected, `change ${index}`);
    assert.equal(states.at(-1)?.[1], 0, 'no frame is missed');
  });

  // The title and the plasma have their own interrupt handlers, which see to their colours
  // themselves. Their brightness is that of the frame before.
  const title = all[0];
  const seen = (title?.captures ?? []).flatMap((capture, index) => {
    const [frame = 0, , entry] = title?.states[index] ?? [];
    if (entry !== addressOf('sequence') || frame < 2) return [];
    const level = levelAt(frame - 1, Infinity);
    const shown = decodePng(capture);
    assert.deepEqual(compareFrames(titleFrame(frame - 1, level, shown), shown), { kind: 'same' }, `frame ${frame}`);
    return [level];
  });
  assert.equal(new Set(seen).size, fullLevel);

  // The plasma has a palette per line.
  const plasma = all[6];
  const colours = (plasma?.captures ?? []).flatMap((capture, index) => {
    const [frame = 0, , entry = 0, next = 0, start = 0] = plasma?.states[index] ?? [];
    if ((entry - addressOf('sequence')) / 12 !== parts.plasma.entry || frame < 2 || frame % 3 !== 0) return [];
    // While it prepares itself the count is still that of the part before it.
    if (frame > window) return [];
    const level = levelAt(frame - 1, Infinity);
    const expected = plasmaFrame(pentagramField, frame, volumeOf(next, start), level);
    assert.deepEqual(compareFrames(expected, decodePng(capture)), { kind: 'same' }, `plasma frame ${frame}`);
    return [level];
  });
  assert.ok(new Set(colours).size >= fullLevel - 1);
});

test('a sample is played in every line, and they are those of the tape', async () => {
  const looks: readonly Part[] = ['tunnel', 'starTunnel', 'plasma'];
  const all = tape();
  await Promise.all(looks.map(async (name) => {
    const { from } = parts[name];
    const result = await runHatari(
      {
        media: { kind: 'floppy', image },
        display: 'headless',
        frames: from + 6,
        after: reaching(labels, 'interrupts_take'),
        actions: [
          { frame: from, debuggerCommands: ['trace psg_write'] },
          { frame: from + 4, debuggerCommands: ['trace none', ...stateCommands()] },
        ],
      },
      { outDir: join(dir, `samples-${name}`) },
    );
    assert.ok(result.ok, result.log);
    const [, , , next = NaN, start = NaN] = debuggerValues(result.log);
    const written = [...result.log.matchAll(/data reg=0x([89]) val=0x([0-9a-f]+) .*?(\d+)@(\d+) /g)].map((match) => ({
      sample: ((Number(match[1]) - 8) << 7) | Number.parseInt(match[2] ?? '', 16),
      line: Number(match[4]),
    }));
    const lines = Array.from({ length: samplesPerFrame }, (_, line) => line);
    assert.equal(written.length, 4 * samplesPerFrame, name);
    [0, 1, 2, 3].forEach((frame) => {
      const own = written.slice(frame * samplesPerFrame, (frame + 1) * samplesPerFrame);
      assert.deepEqual(own.map(({ line }) => line), lines, `${name}, frame ${frame}`);
      const place = tuneFrameAt(next - (4 - frame) * 4, start)?.samples?.from ?? NaN;
      assert.deepEqual(
        own.map(({ sample }) => sample),
        [...all.subarray(place, place + samplesPerFrame)],
        `${name}, frame ${frame}`,
      );
    });
  }));
});

test('the voice speaks in the dark before the landscape and before each drop, while the next part is prepared, and backwards the last time', async () => {
  const voiceLength = voiceFrames * samplesPerFrame;
  await Promise.all([
    { bar: 12, later: 0 }, { bar: 12, later: landFrames }, { bar: 48, later: landFrames + crashFrames },
  ].map(async ({ bar, later }) => {
    // The last time backwards. In front of the voice are 4 bytes that are not played.
    const all = bar === 12 ? voiceTape().subarray(4) : undone(voiceTape());
    // The tune begins some 41 frames before the title is ready.
    const [from, frames] = [frameOfBar(bar) - 64 + begin - 41 + later, voiceFrames + 8];
    const result = await runHatari(
      {
        media: { kind: 'floppy', image },
        display: 'headless',
        frames: from + frames + 2,
        after: reaching(labels, 'interrupts_take'),
        actions: [
          { frame: from, debuggerCommands: ['trace psg_write'] },
          { frame: from + 30, screenshot: 'dark.png' },
          { frame: from + frames, debuggerCommands: ['trace none'] },
        ],
      },
      { outDir: join(dir, `voice-${bar}-${later}`) },
    );
    assert.ok(result.ok, result.log);
    const written = Buffer.from([...result.log.matchAll(/data reg=0x([89]) val=0x([0-9a-f]+) /g)].map((match) =>
      ((Number(match[1]) - 8) << 7) | Number.parseInt(match[2] ?? '', 16)));
    // The first line of a frame may come too late or be there twice, so each frame is looked for by itself:
    // behind the one before, as silence looks the same everywhere.
    const places = Array.from({ length: voiceFrames }, (_, frame) => frame).reduce<readonly number[]>((found, frame) => [
      ...found,
      written.indexOf(
        all.subarray(frame * samplesPerFrame + 1, (frame + 1) * samplesPerFrame - 1),
        frame === 0 ? 0 : (found.at(-1) ?? 0) + samplesPerFrame - 1,
      ),
    ], []);
    assert.ok(places.every((place) => place >= 0), `bar ${bar}: ${places}`);
    const gaps = places.slice(1).map((place, frame) => place - (places[frame] ?? 0));
    assert.ok(gaps.every((gap) => Math.abs(gap - samplesPerFrame) <= 1), `bar ${bar}: ${gaps}`);
    assert.ok(Math.abs((places.at(-1) ?? 0) - (places[0] ?? 0) + samplesPerFrame - voiceLength) <= 2);
    assert.equal(brightest(await readFile(result.screenshots[0] ?? '')), 0);
  }));
});

test('the tune has samples only while somebody plays them, and the tape stays as it is', async () => {
  // Every third frame of a round, and the tape in the next round, after the title has had its memory and the
  // landscape has borrowed a part of it.
  const looks = Array.from({ length: Math.floor((round + 100) / 3) }, (_, index) => begin + index * 3);
  const [room, end] = [0x100000 - 2 * tape().length, 0x100000];
  const { states, vectors, expanded } = await (async () => {
    const outDir = join(dir, 'vectors');
    const result = await runHatari(
      {
        media: { kind: 'floppy', image },
        display: 'headless',
        frames: round + landFrames + 1504,
        after: reaching(labels, 'interrupts_take'),
        actions: [
          ...looks.map((frame) => ({ frame, debuggerCommands: ['e ($70).l', ...stateCommands()] })),
          { frame: round + landFrames + 1404, debuggerCommands: [`savebin tape.bin $${room.toString(16)} ${end - room}`] },
        ],
      },
      { outDir },
    );
    assert.ok(result.ok, result.log);
    const [values, size] = [debuggerValues(result.log), stateCommands().length + 1];
    const each = looks.map((_, index) => values.slice(index * size, (index + 1) * size));
    return {
      vectors: each.map(([vector]) => vector),
      states: each.map((all) => all.slice(1)),
      expanded: await readFile(join(outDir, 'tape.bin')),
    };
  })();
  const players = [addressOf('tunnel_vbl'), addressOf('plasma_vbl'), addressOf('samples_vbl')];
  const without = looks.filter((_, index) => {
    const [, , , next = NaN, start = NaN] = states[index] ?? [];
    // The landscape comes to the first frame of the drop, but goes on elsewhere instead of playing it.
    const isLeft = vectors[index] === addressOf('land_vbl') && tunePosition(next, start) === landTune.leaves;
    return tuneFrameAt(next, start)?.samples !== undefined && !players.includes(vectors[index] ?? NaN) && !isLeft;
  });
  assert.deepEqual(without, []);
  const wanted = Buffer.from([...tape()].flatMap((sample) => [8 + (sample >> 7), sample & 15]));
  assert.ok(expanded.equals(wanted));
});

test('it looks the same in every wake-up state', async () => {
  const pictures = await Promise.all(
    wakeUpStates.map(async (wakeUpState) => {
      const { captures, states } = await run(
        `state${wakeUpState}`,
        names.flatMap((name) => spanOf(name).map((frame) => actionAt(name, frame))),
        { wakeUpState },
      );
      return names.map((name) => captures[chosen(name, states)]);
    }),
  );
  pictures.forEach((own, index) =>
    names.forEach((name, part) =>
      assert.equal(sumOf(own[part]), sumOf(pictures[0]?.[part]), `${name}, wake-up state ${wakeUpStates[index]}`),
    ),
  );
});
