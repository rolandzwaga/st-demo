/** Runs a routine on the emulated STFM under Hatari's profiler. */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { build, defaultLoadAddress, repoRoot } from '../build/build.ts';
import { debuggerValues } from '../hatari/log.ts';
import { runHatari } from '../hatari/run.ts';
import { parseListing } from './listing.ts';
import { harnessAddresses, harnessProblems, harnessSource, measurementFrom } from './plan.ts';
import type { HarnessSpec, Measurement } from './plan.ts';
import { parseProfile } from './profile.ts';

export type MeasureSpec = Omit<HarnessSpec, 'startFrame'> & {
  readonly outDir: string;
};

const engine = (name: string): string => join(repoRoot, 'src', 'engine', name);
/** The harness needs these itself, for its crash screen. */
const supportSources = [engine('exceptions.s'), engine('palette.s')];

/**
 * The boot takes about 340 frames, and loading as much as the demo another 600. The calls
 * start well after the profiler.
 */
const profileFrame = 1100;
const startFrame = 1120;
/** Time for the calls: 1000 frames, 20 seconds on the machine. */
const endFrame = startFrame + 1000;

const hex = (value: number): string => `$${value.toString(16)}`;

export const measure = async (spec: MeasureSpec): Promise<Measurement> => {
  const harness: HarnessSpec = {
    ...spec,
    sources: spec.sources.map((path) => resolve(path)),
    startFrame,
  };
  const problems = harnessProblems(harness);
  if (problems.length > 0) throw new Error(`Cannot measure:\n  ${problems.join('\n  ')}`);

  const outDir = resolve(spec.outDir);
  const source = join(outDir, 'measure.s');
  await mkdir(outDir, { recursive: true });
  await writeFile(source, harnessSource(harness, supportSources));
  const { image } = await build({ outDir, payload: source });

  const listing = parseListing(await readFile(join(outDir, 'payload.lst'), 'utf8'));
  const { done, end } = harnessAddresses(listing);

  const result = await runHatari(
    {
      media: { kind: 'floppy', image },
      display: 'headless',
      frames: endFrame + 10,
      actions: [
        { frame: profileFrame, debuggerCommands: ['profile on'] },
        {
          frame: endFrame,
          debuggerCommands: [
            `e (${hex(done)}).w`,
            `e (${hex(defaultLoadAddress + 4)}).w`,
            'profile save profile.txt',
            'profile off',
          ],
        },
      ],
    },
    { outDir: join(outDir, 'run') },
  );
  if (!result.ok) throw new Error(`Hatari did not finish; see ${result.logFile}`);
  const [finished, crashed] = debuggerValues(result.log);
  if (crashed !== 0) throw new Error(`${spec.routine} caused CPU exception ${crashed}; see ${result.logFile}`);
  if (finished !== 1) {
    throw new Error(
      `${spec.calls} calls of ${spec.routine} did not finish within ${endFrame - startFrame} frames. ` +
        'Ask for fewer, or does it wait for an interrupt? They are off.',
    );
  }
  return measurementFrom(
    parseProfile(result.log),
    listing,
    { start: defaultLoadAddress, end },
    spec.calls,
  );
};
