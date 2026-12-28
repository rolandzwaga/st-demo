/**
 * Verifies that the installed toolchain is exactly the pinned one.
 *
 *   node tools/toolchain/doctor.ts
 *
 * Exits non-zero if anything pinned is missing or differs. It never falls
 * back to a tool of another version.
 */

import { homedir } from 'node:os';
import { basename } from 'node:path';
import { describeDigest, digestOfFile, sameDigest } from '../lib/digest.ts';
import { exec } from '../lib/exec.ts';
import {
  formatFindings,
  hasFailure,
  nodeIsSupported,
  reportsHatariVersion,
  reportsRgAsmVersion,
} from './checks.ts';
import type { Finding } from './checks.ts';
import { isInstalled, toolchainPaths, toolchainRoot } from './paths.ts';
import type { ToolchainPaths } from './paths.ts';
import { pins } from './pins.ts';
import type { Pins } from './pins.ts';

const installHint = 'run: npm run toolchain:install';

const checkNode = (version: string): Finding => ({
  name: 'node',
  status: nodeIsSupported(version) ? 'ok' : 'fail',
  detail: nodeIsSupported(version) ? `v${version}` : `v${version} is too old; 22.18 or newer is needed`,
});

const checkHatari = async (paths: ToolchainPaths, { hatari }: Pins): Promise<Finding> => {
  const name = 'hatari';
  if (!(await isInstalled(paths.hatariDir, hatari))) {
    return { name, status: 'fail', detail: `${hatari.version} is not installed; ${installHint}` };
  }
  const version = await exec(paths.hatari, ['--version']).then(
    (result) => result.output,
    () => '',
  );
  return reportsHatariVersion(version, hatari.version)
    ? { name, status: 'ok', detail: `${hatari.version} (${paths.hatari})` }
    : { name, status: 'fail', detail: `${paths.hatari} does not report version ${hatari.version}` };
};

const checkTosRom = async (paths: ToolchainPaths, { emutos }: Pins): Promise<Finding> => {
  const name = 'tos rom';
  if (!(await isInstalled(paths.emutosDir, emutos))) {
    return { name, status: 'fail', detail: `EmuTOS ${emutos.version} is not installed; ${installHint}` };
  }
  const actual = await digestOfFile(paths.tosRom).catch(() => undefined);
  if (actual === undefined) {
    return { name, status: 'fail', detail: `${paths.tosRom} cannot be read` };
  }
  return sameDigest(actual, emutos.rom)
    ? {
        name,
        status: 'ok',
        detail: `EmuTOS ${emutos.version} ${basename(paths.tosRom)}, sha256 ${actual.sha256.slice(0, 12)}…`,
      }
    : { name, status: 'fail', detail: `${paths.tosRom} is ${describeDigest(actual)}, not the pinned image` };
};

const checkAssembler = async (paths: ToolchainPaths, { rgAsm }: Pins): Promise<Finding> => {
  const name = 'assembler';
  if (!(await isInstalled(paths.rgAsmDir, rgAsm))) {
    return { name, status: 'fail', detail: `rg-asm ${rgAsm.version} is not installed; ${installHint}` };
  }
  const actual = await digestOfFile(paths.rgAsm).catch(() => undefined);
  if (actual === undefined || !sameDigest(actual, rgAsm.binary)) {
    return { name, status: 'fail', detail: `${paths.rgAsm} is not the pinned executable` };
  }
  const version = await exec(paths.rgAsm, ['--version']).then(
    (result) => result.output,
    () => '',
  );
  return reportsRgAsmVersion(version, rgAsm.version)
    ? { name, status: 'ok', detail: `rg-asm ${rgAsm.version} (${paths.rgAsm})` }
    : { name, status: 'fail', detail: `${paths.rgAsm} does not report version ${rgAsm.version}` };
};

const checkNeost = async (paths: ToolchainPaths, { neost }: Pins): Promise<Finding> => {
  const name = 'web emulator';
  return (await isInstalled(paths.neostDir, neost))
    ? { name, status: 'ok', detail: `NeoST ${neost.version} (${paths.neostDir})` }
    : { name, status: 'fail', detail: `NeoST ${neost.version} is not installed; ${installHint}` };
};

const main = async (): Promise<void> => {
  const paths = toolchainPaths(toolchainRoot(process.env, homedir()), pins);
  const findings: readonly Finding[] = [
    checkNode(process.versions.node),
    await checkAssembler(paths, pins),
    await checkHatari(paths, pins),
    await checkTosRom(paths, pins),
    await checkNeost(paths, pins),
  ];
  console.log(formatFindings(findings));
  if (hasFailure(findings)) process.exitCode = 1;
};

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
