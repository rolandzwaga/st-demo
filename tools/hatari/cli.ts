/**
 * Starts the emulated STFM.
 *
 *   npm run hatari -- [--floppy <image> | --program <file>]
 *                     [--headless] [--frames <n>] [--screenshot-at <n>[,<n>...]]
 *                     [--out <dir>]
 *
 * With no options it opens a window on the ROM's desktop. `--headless` needs
 * no display and `--frames`; screenshots are named frame-<n>.png.
 */

import { join } from 'node:path';
import { parseArgs } from 'node:util';
import type { FrameAction, Media, RunSpec } from './plan.ts';
import { runHatari } from './run.ts';

const usage = `Usage: npm run hatari -- [options]

  --floppy <image>         boot this floppy image from drive A
  --program <file>         let the ROM start this TOS program (not a boot test)
  --headless               no window, full speed, no personal Hatari settings
  --frames <n>             power off after n frames (required with --headless)
  --screenshot-at <list>   comma-separated frame numbers to capture
  --out <dir>              output directory (default: build/hatari-run)
`;

const defaultOutDir = join('build', 'hatari-run');

const screenshotName = (frame: number): string => `frame-${String(frame).padStart(6, '0')}.png`;

const frameList = (text: string | undefined): readonly number[] =>
  text === undefined ? [] : text.split(',').map((part) => Number(part.trim()));

const mediaFrom = (floppy: string | undefined, program: string | undefined): Media => {
  if (floppy !== undefined && program !== undefined) {
    throw new Error('Give either --floppy or --program, not both.');
  }
  if (floppy !== undefined) return { kind: 'floppy', image: floppy };
  if (program !== undefined) return { kind: 'program', path: program };
  return { kind: 'none' };
};

const main = async (): Promise<void> => {
  const { values } = parseArgs({
    options: {
      floppy: { type: 'string' },
      program: { type: 'string' },
      headless: { type: 'boolean', default: false },
      frames: { type: 'string' },
      'screenshot-at': { type: 'string' },
      out: { type: 'string', default: defaultOutDir },
      help: { type: 'boolean', default: false },
    },
  });
  if (values.help) {
    console.log(usage);
    return;
  }

  const actions: readonly FrameAction[] = frameList(values['screenshot-at']).map((frame) => ({
    frame,
    screenshot: screenshotName(frame),
  }));
  const spec: RunSpec = {
    media: mediaFrom(values.floppy, values.program),
    display: values.headless ? 'headless' : 'window',
    ...(values.frames === undefined ? {} : { frames: Number(values.frames) }),
    actions,
  };

  const result = await runHatari(spec, { outDir: values.out });
  result.screenshots.forEach((path) => console.log(`screenshot  ${path}`));
  result.missingScreenshots.forEach((path) => console.log(`missing     ${path}`));
  console.log(`log         ${result.logFile}`);
  if (!result.ok) {
    const why = result.timedOut
      ? 'timed out'
      : result.signal !== null
        ? `was killed by ${result.signal}`
        : `exited with ${result.exitCode}`;
    console.error(`Hatari ${result.missingScreenshots.length > 0 && result.exitCode === 0 ? 'left captures missing' : why}.`);
    process.exitCode = 1;
  }
};

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
