/**
 * What the graphics tools make, shown by the emulated ST: a converted picture with
 * text over it.
 *
 * Needs the installed toolchain: npm run toolchain:install
 */

import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { build, repoRoot } from '../../tools/build/build.ts';
import { compareFrames, crop } from '../../tools/frames/frame.ts';
import type { Frame } from '../../tools/frames/frame.ts';
import { decodePng } from '../../tools/frames/png.ts';
import { convert } from '../../tools/graphics/convert.ts';
import { lowRes, toPaletteWords, toPlanar } from '../../tools/graphics/planar.ts';
import { sineTable } from '../../tools/graphics/tables.ts';
import { encodeFont } from '../../tools/graphics/tiles.ts';
import { runHatari } from '../../tools/hatari/run.ts';

let dir = '';

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'st-demo-assets-'));
});

after(async () => {
  await rm(dir, { recursive: true, force: true });
});

const letters: Readonly<Record<string, readonly string[]>> = {
  ' ': Array.from({ length: 8 }, () => '........'),
  T: ['#######.', '#..#..#.', '...#....', '...#....', '...#....', '...#....', '..###...', '........'],
  E: ['#######.', '#.......', '#.......', '#####...', '#.......', '#.......', '#######.', '........'],
  S: ['.#####..', '#.....#.', '#.......', '.#####..', '......#.', '#.....#.', '.#####..', '........'],
};
const order = Object.keys(letters).join('');

const isInk = (character: string, x: number, y: number): boolean =>
  (letters[character] ?? letters[' '])?.[y]?.[x] === '#';

/** As in src/experiments/assets_test.s. The font has no question mark. */
const text = { content: 'TEST ST?', left: 3 * 8, angle: 32 };

test('a converted picture, a font and a table do what they should on the ST', async () => {
  const { width, height } = lowRes;
  const source: Frame = {
    width,
    height,
    rgb: Buffer.from(
      Array.from({ length: width * height }, (_, index) => {
        const [x, y] = [index % width, Math.floor(index / width)];
        const wave = 128 + 127 * Math.sin(x / 23) * Math.cos(y / 17);
        return [wave, (x * 255) / width, (y * 255) / height].map(Math.round);
      }).flat(),
    ),
  };
  const { picture, palette } = convert(source, { colours: 16, dither: 'floyd-steinberg' });
  assert.equal(new Set(palette).size, 16);
  const sine = sineTable(256, 100);

  const outDir = join(dir, 'assets');
  await mkdir(outDir, { recursive: true });
  const sheet = {
    width: 8 * order.length,
    height: 8,
    pixels: Array.from({ length: 64 * order.length }, (_, index) => {
      const x = index % (8 * order.length);
      const ink = isInk(order[Math.floor(x / 8)] ?? ' ', x % 8, Math.floor(index / (8 * order.length)));
      return ink ? 1 : 0;
    }),
  };
  await Promise.all([
    writeFile(join(outDir, 'picture.scr'), toPlanar(picture)),
    writeFile(join(outDir, 'picture.pal'), toPaletteWords(palette)),
    writeFile(join(outDir, 'sine.tab'), sine),
    writeFile(join(outDir, 'font.fnt'), encodeFont({ sheet, order, width: 8, height: 8, planes: 1 })),
  ]);
  const { image } = await build({
    outDir,
    payload: join(repoRoot, 'src', 'experiments', 'assets_test.s'),
  });
  const { ok, log, screenshots } = await runHatari(
    {
      media: { kind: 'floppy', image },
      display: 'headless',
      frames: 710,
      actions: [{ frame: 700, screenshot: 'assets.png' }],
    },
    { outDir: join(dir, 'assets-run') },
  );
  assert.ok(ok, log);

  const top = sine.readInt16BE(text.angle * 2);
  const expected: Frame = {
    width,
    height,
    rgb: Buffer.from(
      picture.pixels.flatMap((index, at) => {
        const [x, y] = [(at % width) - text.left, Math.floor(at / width) - top];
        const inText = y >= 0 && y < 8 && x >= 0 && x < 8 * text.content.length;
        const ink = isInk(text.content[Math.floor(x / 8)] ?? ' ', x % 8, y);
        const colour = palette[inText ? (ink ? 15 : 0) : index] ?? 0;
        return [colour >> 8, (colour >> 4) & 7, colour & 7].map((component) => component * 0x22);
      }),
    ),
  };
  const capture = crop(decodePng(await readFile(screenshots[0] ?? '')), {
    x: 48,
    y: 29,
    width,
    height,
  });
  assert.deepEqual(compareFrames(expected, capture), { kind: 'same' });
});
