import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Frame } from '../../tools/frames/frame.ts';
import {
  choosePalette,
  convert,
  dithers,
  fromStColour,
  toStColour,
} from '../../tools/graphics/convert.ts';
import type { Indexed } from '../../tools/graphics/planar.ts';
import { encodeTable, sineTable } from '../../tools/graphics/tables.ts';
import { cutTiles, encodeFont, toOnePlane, toTexture } from '../../tools/graphics/tiles.ts';
import { readYm } from '../../tools/sound/ym.ts';

type Rgb = readonly [number, number, number];

const image = (width: number, height: number, colourAt: (x: number, y: number) => Rgb): Frame => ({
  width,
  height,
  rgb: Buffer.from(
    Array.from({ length: width * height }, (_, index) =>
      colourAt(index % width, Math.floor(index / width)),
    )
      .flat()
      .map(Math.round),
  ),
});

test('every one of the 512 ST colours survives the way to RGB and back', () => {
  Array.from({ length: 512 }, (_, index) => ((index >> 6) << 8) | (((index >> 3) & 7) << 4) | (index & 7))
    .forEach((colour) => {
      const [red, green, blue] = fromStColour(colour).map(Math.round);
      assert.equal(toStColour([red ?? 0, green ?? 0, blue ?? 0]), colour);
    });
});

test('an image of 16 ST colours is converted without any loss, darkest colour first', () => {
  const colours = [
    0x000, 0x100, 0x010, 0x001, 0x700, 0x070, 0x007, 0x770, 0x077, 0x707, 0x777, 0x333, 0x555,
    0x123, 0x654, 0x246,
  ];
  const source = image(16, 16, (x, y) => {
    const [red = 0, green = 0, blue = 0] = fromStColour(colours[(x + y) % 16] ?? 0);
    return [red, green, blue];
  });
  dithers
    .filter((dither) => dither !== 'ordered')
    .forEach((dither) => {
      const { picture, palette, error } = convert(source, { colours: 16, dither });
      assert.deepEqual(palette.toSorted((a, b) => a - b), colours.toSorted((a, b) => a - b));
      assert.equal(palette[0], 0);
      assert.equal(palette[15], 0x777);
      picture.pixels.forEach((index, at) => {
        assert.equal(palette[index], colours[((at % 16) + Math.floor(at / 16)) % 16]);
      });
      assert.ok(error < 0.5, dither);
    });
});

const gradient = image(64, 64, (x, y) => [x * 4, y * 4, 128]);

test('a palette has no more colours than asked for, and more colours come closer', () => {
  const errors = [2, 4, 8, 16].map((colours) => {
    assert.ok(choosePalette(gradient, colours).length <= colours);
    return convert(gradient, { colours, dither: 'none' }).error;
  });
  errors.slice(1).forEach((error, index) => assert.ok(error < (errors[index] ?? 0), errors.join()));
});

test('dithering brings the average of an area nearer to the source', () => {
  const grey = image(16, 16, () => [100, 100, 100]);
  const options = { colours: 2, palette: [0x000, 0x777] };
  const lit = (dither: (typeof dithers)[number]): number =>
    convert(grey, { ...options, dither }).picture.pixels.filter((index) => index === 1).length / 256;
  assert.equal(lit('none'), 0);
  assert.ok(Math.abs(lit('floyd-steinberg') - 100 / 255) < 0.03);
  // The ordered pattern spreads over one of the ST's levels, not over black and white.
  const level = convert(grey, { colours: 2, palette: [0x222, 0x333], dither: 'ordered' });
  const share = level.picture.pixels.filter((index) => index === 1).length / 256;
  assert.ok(Math.abs(share - (100 / (255 / 7) - 2)) < 0.07, String(share));
});

test('the same image is always converted the same way', () => {
  const once = convert(gradient, { colours: 16, dither: 'floyd-steinberg' });
  assert.deepEqual(convert(gradient, { colours: 16, dither: 'floyd-steinberg' }), once);
});

test('a picture that the ST cannot show is refused', () => {
  const options = { colours: 16, dither: 'none' } as const;
  assert.throws(() => convert(image(20, 1, () => [0, 0, 0]), options), /not a multiple of 16/);
  assert.throws(() => convert(gradient, { ...options, colours: 17 }), /has to be 2 to 16/);
  assert.throws(() => convert(gradient, { ...options, palette: [] }), /0 colours in the palette/);
});

const sheet: Indexed = {
  width: 16,
  height: 2,
  pixels: [
    ...[1, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0],
    ...[0, 3, 0, 0, 0, 0, 0, 0, 5, 5, 5, 5, 0, 0, 0, 0],
  ],
};

test('tiles are cut line by line, and one plane has a bit for every colour but 0', () => {
  const [first, second, ...rest] = cutTiles(sheet, 8, 2);
  assert.ok(first !== undefined && second !== undefined);
  assert.equal(rest.length, 0);
  assert.deepEqual([...toOnePlane(first)], [0b10000001, 0b01000000]);
  assert.deepEqual([...toOnePlane(second)], [0, 0b11110000]);
  assert.throws(() => cutTiles(sheet, 5, 2), /cannot be cut/);
});

test('a font is a table of 96 tile numbers and then the tiles', () => {
  const spec = { sheet, order: 'A ', width: 8, height: 2, planes: 1 } as const;
  const font = encodeFont(spec);
  assert.equal(font.length, 96 + 2 * 2);
  assert.equal(font['A'.charCodeAt(0) - 32], 0);
  assert.equal(font[0], 1);
  assert.equal(font['Z'.charCodeAt(0) - 32], 1, 'a missing character is a space');
  assert.deepEqual([...font.subarray(96)], [0b10000001, 0b01000000, 0, 0b11110000]);
  assert.throws(() => encodeFont({ ...spec, order: 'AB' }), /no space/);
  assert.throws(() => encodeFont({ ...spec, order: 'A A' }), /only 2 tiles/);
  assert.throws(() => encodeFont({ ...spec, order: 'é ' }), /not an ASCII/);
});

test('a texture is a byte per pixel, with sides that are powers of 2', () => {
  assert.deepEqual([...toTexture(sheet)], sheet.pixels);
  assert.throws(() => toTexture({ width: 3, height: 2, pixels: [] }), /powers of 2/);
});

test('tables are big-endian and refuse what does not fit', () => {
  const words = encodeTable({ entry: 'word', length: 3, valueAt: (index) => index * 256.2 - 256 });
  assert.deepEqual([...words], [0xff, 0x00, 0x00, 0x00, 0x01, 0x00]);
  assert.throws(
    () => encodeTable({ entry: 'byte', length: 200, valueAt: (index) => index }),
    /entry 128 is 128, which does not fit in a byte/,
  );
  const sine = sineTable(256, 127);
  assert.deepEqual([0, 32, 64, 128, 192].map((index) => sine.readInt16BE(index * 2)), [
    0, 90, 127, 0, -127,
  ]);
  assert.throws(() => sineTable(255, 1), /no whole quarter/);
});

test('a YM3 file has all values of one register together', () => {
  const frames = 3;
  const data = Array.from({ length: 14 * frames }, (_, index) => {
    const [register, frame] = [Math.floor(index / frames), index % frames];
    if (register === 13) return frame === 1 ? 10 : 255;
    return register === 7 ? 0xf8 : register;
  });
  const plain = readYm(Buffer.from([...Buffer.from('YM3!'), ...data]));
  assert.equal(plain.frames.length, frames);
  assert.equal(plain.loop, 0);
  assert.deepEqual(plain.frames[0], { registers: [0, 1, 2, 3, 4, 5, 6, 0x38, 8, 9, 10, 11, 12] });
  assert.deepEqual(plain.frames.map(({ shape }) => shape), [undefined, 10, undefined]);

  const looped = readYm(Buffer.from([...Buffer.from('YM3b'), ...data, 0, 0, 0, 2]), {
    beatFrames: 2,
  });
  assert.equal(looped.loop, 2);
  assert.deepEqual(looped.beats, [0, 2]);
  assert.throws(() => readYm(Buffer.from('YM3!abc')), /whole number of frames/);
  assert.throws(() => readYm(Buffer.from([30, 0, ...Buffer.from('-lh5-')])), /packed/);
  assert.throws(() => readYm(Buffer.from('RIFF')), /not a YM3 file/);
});
