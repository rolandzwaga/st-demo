/**
 * Converts a PNG image for the ST's low resolution.
 *
 *   npm run convert -- <image.png> -o <name> [--colours <n>] [--dither <method>]
 *
 * Writes <name>.scr, <name>.pal, <name>.json with how it was made, and
 * <name>.png with what it will look like.
 */

import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { decodePng, encodePng } from '../frames/png.ts';
import { digestOf } from '../lib/digest.ts';
import { convert, dithers, fromStColour } from './convert.ts';
import type { Dither } from './convert.ts';
import { toPaletteWords, toPlanar } from './planar.ts';

const usage = `Usage: npm run convert -- <image.png> -o <name> [options]

  -o, --output <name>    where to write, without extension (required)
      --colours <n>      colours to choose, 2 to 16 (default 16)
      --dither <method>  ${dithers.join(', ')} (default none)
`;

const isDither = (value: string): value is Dither => dithers.some((dither) => dither === value);

const main = async (): Promise<void> => {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      output: { type: 'string', short: 'o' },
      colours: { type: 'string', default: '16' },
      dither: { type: 'string', default: 'none' },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  const [source, ...extra] = positionals;
  const { output, dither } = values;
  if (values.help || source === undefined || extra.length > 0 || output === undefined) {
    console.log(usage);
    if (!values.help) process.exitCode = 2;
    return;
  }
  if (!isDither(dither)) throw new Error(`"${dither}" is not one of ${dithers.join(', ')}`);

  const file = await readFile(source);
  const colours = Number(values.colours);
  const { picture, palette, error } = convert(decodePng(file), { colours, dither });
  const screen = toPlanar(picture);
  const { width, height } = picture;
  const preview = Buffer.from(
    picture.pixels.flatMap((index) => fromStColour(palette[index] ?? 0).map(Math.round)),
  );
  const record = {
    source: { file: source, ...digestOf(file) },
    width,
    height,
    colours,
    dither,
    palette: palette.map((colour) => `$${colour.toString(16).padStart(4, '0')}`),
    error: Number(error.toFixed(2)),
    screenBytes: screen.length,
  };
  await Promise.all([
    writeFile(`${output}.scr`, screen),
    writeFile(`${output}.pal`, toPaletteWords(palette)),
    writeFile(`${output}.json`, `${JSON.stringify(record, null, 2)}\n`),
    writeFile(`${output}.png`, encodePng({ width, height, rgb: preview })),
  ]);
  console.log(`${width} x ${height}, ${screen.length} bytes, error ${record.error} of 255`);
};

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
