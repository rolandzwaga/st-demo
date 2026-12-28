/**
 * Compares a capture with its golden frame: a capture that was looked at, found
 * right and committed. When they differ, what is needed to judge the
 * difference is kept.
 */

import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { exists } from '../lib/files.ts';
import { compareFrames, crop, differenceFrame } from './frame.ts';
import type { Comparison, Region } from './frame.ts';
import { decodePng, encodePng } from './png.ts';

export type GoldenCheck = {
  readonly golden: string;
  readonly capture: string;
  /** Compare only this part. Default: the whole frame. */
  readonly region?: Region;
  /** Where the capture and the difference image go when they do not match. */
  readonly failureDir: string;
  /** Names those files. */
  readonly name: string;
};

export type GoldenResult = {
  readonly ok: boolean;
  /** What differs and where to look, empty when nothing does. */
  readonly message: string;
};

const described = (comparison: Exclude<Comparison, { kind: 'same' }>): string => {
  if (comparison.kind === 'size') return 'the frames have different sizes';
  const { x, y, width, height } = comparison.bounds;
  return `${comparison.pixels} pixels differ, all within ${width} x ${height} at (${x}, ${y})`;
};

export const checkGolden = async (check: GoldenCheck): Promise<GoldenResult> => {
  const { golden, capture, region, failureDir, name } = check;
  const kept = (suffix: string): string => join(failureDir, `${name}.${suffix}.png`);
  const keepCapture = async (): Promise<string> => {
    await mkdir(failureDir, { recursive: true });
    await copyFile(capture, kept('actual'));
    return kept('actual');
  };

  if (!(await exists(golden))) {
    return { ok: false, message: `${name}: no golden frame ${golden}\n  capture ${await keepCapture()}` };
  }
  const part = async (path: string) => {
    const frame = decodePng(await readFile(path));
    return region === undefined ? frame : crop(frame, region);
  };
  const [expected, actual] = await Promise.all([part(golden), part(capture)]);
  const comparison = compareFrames(expected, actual);
  if (comparison.kind === 'same') return { ok: true, message: '' };

  const actualPath = await keepCapture();
  await writeFile(kept('difference'), encodePng(differenceFrame(expected, actual)));
  return {
    ok: false,
    message: [
      `${name}: ${described(comparison)}${region === undefined ? '' : ' of the region'}`,
      `  golden     ${golden}`,
      `  capture    ${actualPath}`,
      `  difference ${kept('difference')}`,
    ].join('\n'),
  };
};
