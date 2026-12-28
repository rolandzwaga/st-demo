/**
 * The web site: a page that boots the floppy image in NeoST, an Atari ST
 * emulator compiled to WebAssembly. Static files only, all paths relative, so
 * it works from any directory of any web server.
 */

import { copyFile, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { build, repoRoot } from '../build/build.ts';
import { isInstalled, toolchainPaths, toolchainRoot } from '../toolchain/paths.ts';
import { pins } from '../toolchain/pins.ts';
import type { Pins } from '../toolchain/pins.ts';

const pageSource = join(repoRoot, 'web', 'index.html');

/** Puts the pinned versions into the page. Every placeholder must be known. */
export const renderPage = (template: string, { neost, emutos }: Pins): string => {
  const values: Readonly<Record<string, string>> = {
    NEOST_VERSION: neost.version,
    EMUTOS_VERSION: emutos.version,
  };
  return template.replace(/@([A-Z_]+)@/g, (_, name: string) => {
    const value = values[name];
    if (value === undefined) throw new Error(`the page has an unknown placeholder @${name}@`);
    return value;
  });
};

export type SiteSpec = {
  /** The site itself. Replaced completely. */
  readonly siteDir: string;
  /** Where the floppy image is built. */
  readonly buildDir: string;
};

export const buildSite = async ({ siteDir, buildDir }: SiteSpec): Promise<void> => {
  const toolchain = toolchainPaths(toolchainRoot(process.env, homedir()), pins);
  if (!(await isInstalled(toolchain.neostDir, pins.neost))) {
    throw new Error('The pinned NeoST is not installed. Run: npm run toolchain:install');
  }
  const { image } = await build({ outDir: buildDir });

  await rm(siteDir, { recursive: true, force: true });
  await mkdir(join(siteDir, 'emulator'), { recursive: true });
  await Promise.all([
    writeFile(join(siteDir, 'index.html'), renderPage(await readFile(pageSource, 'utf8'), pins)),
    copyFile(image, join(siteDir, 'demo.st')),
    copyFile(toolchain.tosRom, join(siteDir, basename(toolchain.tosRom))),
    ...pins.neost.webFiles.map((name) =>
      cp(join(toolchain.neostDir, name), join(siteDir, 'emulator', name), { recursive: true }),
    ),
  ]);
};
