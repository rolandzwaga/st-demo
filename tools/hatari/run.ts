/**
 * Runs the pinned Hatari under the checked-in machine profile and collects
 * what it produced: the log, the captures and a record of the exact invocation.
 */

import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { digestOfFile } from '../lib/digest.ts';
import { exec } from '../lib/exec.ts';
import { exists } from '../lib/files.ts';
import { isInstalled, toolchainPaths, toolchainRoot } from '../toolchain/paths.ts';
import { pins } from '../toolchain/pins.ts';
import { cameToMoment, lastFrame, planRun, specProblems, startsPrograms, tosRomFor } from './plan.ts';
import type { Media, RunSpec } from './plan.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** The one machine every run uses: a PAL Atari 1040 STFM. */
export const machineProfile = join(repoRoot, 'config', 'hatari', 'stfm-pal.cfg');

export type RunOptions = {
  /** Where the log, captures and run record go. Files of an earlier run there are replaced. */
  readonly outDir: string;
  /** Wall-clock limit. Headless runs default to twice the emulated time plus a minute. */
  readonly timeoutMs?: number;
};

export type RunResult = {
  /** Hatari exited cleanly, in time, came to the moment to count from, and left every requested screenshot. */
  readonly ok: boolean;
  readonly exitCode: number | null;
  readonly signal: NodeJS.Signals | null;
  readonly timedOut: boolean;
  /** Everything Hatari and its debugger printed. */
  readonly log: string;
  readonly logFile: string;
  readonly screenshots: readonly string[];
  readonly missingScreenshots: readonly string[];
  /** The recording that was asked for. */
  readonly movie?: string;
};

const mediaFile = (media: Media): string | undefined => {
  switch (media.kind) {
    case 'none':
      return undefined;
    case 'floppy':
      return media.image;
    case 'program':
      return media.path;
  }
};

/** Hatari runs with the output directory as its working directory, so media paths become absolute. */
const withAbsoluteMedia = (media: Media): Media => {
  switch (media.kind) {
    case 'none':
      return media;
    case 'floppy':
      return { kind: 'floppy', image: resolve(media.image) };
    case 'program':
      return { kind: 'program', path: resolve(media.path) };
  }
};

const msPerPalFrame = 20;

const defaultTimeoutMs = (spec: RunSpec): number | undefined => {
  const frames = lastFrame(spec);
  return spec.display === 'headless' && frames !== undefined ? 60_000 + frames * msPerPalFrame * 2 : undefined;
};

/** The ROM that runs use: the pinned one, unless ST_TOS_ROM names another. */
const romInUse = (): string =>
  tosRomFor(process.env, toolchainPaths(toolchainRoot(process.env, homedir()), pins).tosRom);

/** Whether that ROM can start the program of a run with `media.kind` `program`. */
export const romStartsPrograms = async (): Promise<boolean> => startsPrograms(await readFile(romInUse()));

export const runHatari = async (spec: RunSpec, options: RunOptions): Promise<RunResult> => {
  const problems = specProblems(spec);
  if (problems.length > 0) throw new Error(`Cannot run Hatari:\n  ${problems.join('\n  ')}`);

  const toolchain = toolchainPaths(toolchainRoot(process.env, homedir()), pins);
  const installed =
    (await isInstalled(toolchain.hatariDir, pins.hatari)) &&
    (await isInstalled(toolchain.emutosDir, pins.emutos));
  if (!installed) {
    throw new Error('The pinned toolchain is not installed. Run: npm run toolchain:install');
  }

  const tosRom = romInUse();
  if (!(await exists(tosRom))) throw new Error(`No such TOS image: ${tosRom}`);
  const tosRomDigest = await digestOfFile(tosRom);

  const media = withAbsoluteMedia(spec.media);
  const file = mediaFile(media);
  if (file !== undefined && !(await exists(file))) throw new Error(`No such file: ${file}`);
  // Taken before the run: the record must name exactly what the machine was given.
  const mediaDigest = file === undefined ? null : await digestOfFile(file);

  const outDir = resolve(options.outDir);
  // Hatari gets a copy of the profile: it is the record of what this run used,
  // and nothing done in Hatari's own settings dialog can alter the original.
  const profile = join(outDir, 'hatari.cfg');
  const plan = planRun(
    { ...spec, media },
    { hatari: toolchain.hatari, tosRom, profile, outDir },
  );

  await mkdir(outDir, { recursive: true });
  if (plan.env['HOME'] !== undefined) await mkdir(plan.env['HOME'], { recursive: true });
  await copyFile(machineProfile, profile);
  // A capture left by an earlier run must never pass for one made by this run.
  const captures = [...plan.screenshots, ...(plan.movie === undefined ? [] : [plan.movie])];
  await Promise.all(captures.map((path) => rm(path, { force: true })));
  await Promise.all(plan.scripts.map(({ path, content }) => writeFile(path, content)));

  const timeoutMs = options.timeoutMs ?? defaultTimeoutMs(spec);
  const result = await exec(plan.command, plan.args, {
    cwd: outDir,
    env: { ...process.env, ...plan.env },
    ...(timeoutMs === undefined ? {} : { timeoutMs }),
  });

  const present = await Promise.all(plan.screenshots.map(exists));
  const screenshots = plan.screenshots.filter((_, index) => present[index] === true);
  const missingScreenshots = plan.screenshots.filter((_, index) => present[index] !== true);
  const movieMissing = plan.movie !== undefined && !(await exists(plan.movie));
  const ok =
    result.code === 0 &&
    !result.timedOut &&
    (spec.after === undefined || cameToMoment(result.output)) &&
    missingScreenshots.length === 0 &&
    !movieMissing;

  const logFile = join(outDir, 'hatari.log');
  await writeFile(logFile, result.output);
  await writeFile(
    join(outDir, 'run.json'),
    `${JSON.stringify(
      {
        spec: { ...spec, media },
        mediaDigest,
        tosRomDigest,
        command: plan.command,
        args: plan.args,
        toolchain: pins,
        result: {
          ok,
          exitCode: result.code,
          signal: result.signal,
          timedOut: result.timedOut,
          missingScreenshots,
        },
      },
      null,
      2,
    )}\n`,
  );

  return {
    ok,
    exitCode: result.code,
    signal: result.signal,
    timedOut: result.timedOut,
    log: result.output,
    logFile,
    screenshots,
    missingScreenshots,
    ...(plan.movie === undefined ? {} : { movie: plan.movie }),
  };
};
