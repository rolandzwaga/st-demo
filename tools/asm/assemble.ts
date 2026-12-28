/** Runs the pinned assembler on one source file. */

import { mkdir, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname } from 'node:path';
import { exec } from '../lib/exec.ts';
import { exists } from '../lib/files.ts';
import { isInstalled, toolchainPaths, toolchainRoot } from '../toolchain/paths.ts';
import { pins } from '../toolchain/pins.ts';
import { planAssembly, specProblems } from './plan.ts';
import type { AssemblySpec } from './plan.ts';

export type AssemblyResult = {
  /** rg-asm exited cleanly and the output file is there. */
  readonly ok: boolean;
  readonly exitCode: number | null;
  /** Everything rg-asm printed: its diagnostics, or the notice of what it wrote. */
  readonly messages: string;
};

export const assemble = async (spec: AssemblySpec): Promise<AssemblyResult> => {
  const problems = specProblems(spec);
  if (problems.length > 0) throw new Error(`Cannot assemble:\n  ${problems.join('\n  ')}`);

  const toolchain = toolchainPaths(toolchainRoot(process.env, homedir()), pins);
  if (!(await isInstalled(toolchain.rgAsmDir, pins.rgAsm))) {
    throw new Error('The pinned assembler is not installed. Run: npm run toolchain:install');
  }

  // rg-asm does not create directories, and after a failed run it leaves an
  // older output where it was. That file must never pass for a fresh one.
  const written = [spec.output, ...(spec.listing === undefined ? [] : [spec.listing])];
  await Promise.all(written.map((path) => mkdir(dirname(path), { recursive: true })));
  await Promise.all(written.map((path) => rm(path, { force: true })));

  const plan = planAssembly(spec, toolchain.rgAsm);
  const result = await exec(plan.command, plan.args);
  return {
    ok: result.code === 0 && (await exists(spec.output)),
    exitCode: result.code,
    messages: result.output,
  };
};
