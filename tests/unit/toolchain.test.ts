import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  formatFindings,
  hasFailure,
  nodeIsSupported,
  reportsHatariVersion,
  reportsRgAsmVersion,
} from '../../tools/toolchain/checks.ts';
import {
  isInstalled,
  stampFor,
  stampPath,
  toolchainPaths,
  toolchainRoot,
} from '../../tools/toolchain/paths.ts';
import { pins } from '../../tools/toolchain/pins.ts';

test('Node must be able to run TypeScript sources directly', () => {
  assert.equal(nodeIsSupported('22.18.0'), true);
  assert.equal(nodeIsSupported('24.0.0'), true);
  assert.equal(nodeIsSupported('22.17.9'), false);
  assert.equal(nodeIsSupported('20.19.0'), false);
});

test('only the pinned Hatari version is recognised', () => {
  const output = '\nHatari v2.6.1 - the Atari ST, STE, TT and Falcon emulator.\n';
  assert.equal(reportsHatariVersion(output, '2.6.1'), true);
  assert.equal(reportsHatariVersion(output, '2.6'), false);
  assert.equal(reportsHatariVersion(output, '2.6.10'), false);
});

test('only the pinned rg-asm version is recognised', () => {
  assert.equal(reportsRgAsmVersion('rg-asm 0.14.35\n', '0.14.35'), true);
  assert.equal(reportsRgAsmVersion('rg-asm 0.14.3\n', '0.14.35'), false);
  assert.equal(reportsRgAsmVersion('rg-asm 0.14.350\n', '0.14.35'), false);
});

test('one failed finding fails the whole report', () => {
  const ok = { name: 'a', status: 'ok', detail: 'fine' } as const;
  const bad = { name: 'bb', status: 'fail', detail: 'missing' } as const;
  assert.equal(hasFailure([ok]), false);
  assert.equal(hasFailure([ok, bad]), true);
  assert.equal(formatFindings([ok, bad]), 'ok    a   fine\nfail  bb  missing');
});

test('the toolchain lives in the home directory unless ST_TOOLCHAIN_DIR says otherwise', () => {
  assert.equal(toolchainRoot({}, '/home/u'), '/home/u/.local/share/st-demo-toolchain');
  assert.equal(toolchainRoot({ ST_TOOLCHAIN_DIR: '' }, '/home/u'), '/home/u/.local/share/st-demo-toolchain');
  assert.equal(toolchainRoot({ ST_TOOLCHAIN_DIR: '/opt/tc' }, '/home/u'), '/opt/tc');
});

test('every component has a directory named after its pinned version', () => {
  const paths = toolchainPaths('/tc', pins);
  assert.equal(paths.hatari, `/tc/hatari-${pins.hatari.version}/bin/hatari`);
  assert.equal(paths.tosRom, `/tc/emutos-${pins.emutos.version}/etos192uk.img`);
  assert.equal(paths.rgAsm, `/tc/rg-asm-${pins.rgAsm.version}/rg-asm`);
  assert.equal(paths.neostDir, `/tc/neost-${pins.neost.version}`);
});

test('a component counts as installed only when stamped with the very same pin', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'st-demo-test-'));
  try {
    assert.equal(await isInstalled(dir, pins.rgAsm), false);
    await writeFile(stampPath(dir), stampFor({ ...pins.rgAsm, version: '0.0.1' }));
    assert.equal(await isInstalled(dir, pins.rgAsm), false);
    await writeFile(stampPath(dir), stampFor(pins.rgAsm));
    assert.equal(await isInstalled(dir, pins.rgAsm), true);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
