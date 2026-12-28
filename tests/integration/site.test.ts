/**
 * The web site is complete: every file the page asks for is there, and the
 * floppy image and the ROM are the ones the other tests run in Hatari.
 *
 * Needs the installed toolchain: npm run toolchain:install
 */

import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { build } from '../../tools/build/build.ts';
import { digestOfFile } from '../../tools/lib/digest.ts';
import { exists } from '../../tools/lib/files.ts';
import { pins } from '../../tools/toolchain/pins.ts';
import { buildSite } from '../../tools/web/site.ts';

test('the site has every file its page refers to, with the tested floppy image and ROM', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'st-demo-site-'));
  try {
    const siteDir = join(dir, 'site');
    await buildSite({ siteDir, buildDir: join(dir, 'build') });
    const { image } = await build({ outDir: join(dir, 'again') });

    const page = await readFile(join(siteDir, 'index.html'), 'utf8');
    // Links, scripts and downloads: quoted relative paths with an extension. The
    // absolute ones in the page are inside the emulator.
    const files = [...new Set([...page.matchAll(/["'](\w[\w/.-]*\.\w+)["']/g)].map((match) => match[1] ?? ''))];
    assert.deepEqual(files.toSorted(), [
      'demo.st',
      'emulator/index.js',
      'emulator/index.wasm',
      'emulator/licenses/GPL-2.0.txt',
      'emulator/licenses/GPL-3.0.txt',
      'emulator/licenses/THIRD-PARTY.txt',
      'etos192uk.img',
    ]);
    const present = await Promise.all(files.map((file) => exists(join(siteDir, file))));
    assert.deepEqual(files.filter((_, index) => present[index] !== true), []);

    assert.deepEqual(await readFile(join(siteDir, 'demo.st')), await readFile(image));
    const { sha256, bytes } = pins.emutos.rom;
    assert.deepEqual(await digestOfFile(join(siteDir, 'etos192uk.img')), { sha256, bytes });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
