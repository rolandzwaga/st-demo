/**
 * From sources to a bootable floppy image: assembles the boot sector and the
 * payload, puts them on a disk, checks the disk and describes it.
 */

import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assemble } from '../asm/assemble.ts';
import type { AssemblySpec } from '../asm/plan.ts';
import { bootOffsets, firstDataSector, loadingScreen, sectorBytes } from '../disk/format.ts';
import { buildImage, imageProblems } from '../disk/image.ts';
import { payloadSumTarget, sealPayload } from '../disk/payload.ts';
import { fadeTable } from '../graphics/fade.ts';
import { allOpen, overscanPattern, rasterColours, toOverscanMemory } from '../graphics/overscan.ts';
import { toColourWords, toPaletteWords, toPlanar } from '../graphics/planar.ts';
import { pentagramField, plasmaColours, plasmaPicture, waves, waveTable } from '../graphics/plasma.ts';
import { crossProgram, encodeProgram } from '../graphics/cross.ts';
import { creditsFont, credits, encodeCredits, starColours, starWays } from '../graphics/stars.ts';
import { pack, toDifferences, unpack } from '../pack/pack.ts';
import { encodeStrip, scrollText, scrollWave, stripColumns } from '../graphics/scroller.ts';
import { sineTable } from '../graphics/tables.ts';
import { loadingPicture, titleBorder, titleChanges } from '../graphics/title.ts';
import { testPalette } from '../graphics/test-pattern.ts';
import { encodeView, starTunnelView, tunnelPalettes, tunnelTexture, tunnelView } from '../graphics/tunnel.ts';
import { logoPalette } from '../graphics/uncial.ts';
import { digestOf } from '../lib/digest.ts';
import { exec, succeeded } from '../lib/exec.ts';
import { dubstep } from '../sound/dubstep.ts';
import { registerTest } from '../sound/register-test.ts';
import { encodeTune } from '../sound/tune.ts';
import { parseListing } from '../measure/listing.ts';
import { pins } from '../toolchain/pins.ts';
import { labelAddresses, memoryUse } from './memory.ts';
import type { MemoryUse } from './memory.ts';

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

export const bootSource = join(repoRoot, 'src', 'boot', 'bootsector.s');
export const payloadSource = join(repoRoot, 'src', 'demo', 'main.s');
/** What unpacks a payload with a loading screen. */
const packedSource = join(repoRoot, 'src', 'demo', 'packed.s');
/** The picture and the box, with the demo's engine and music: src/experiments/engine_test.s. */
export const engineTestSource = join(repoRoot, 'src', 'experiments', 'engine_test.s');
const sourceDirs = ['include', 'engine', 'effects'].map((name) => join(repoRoot, 'src', name));

/** Data the sources include with `incbin`, made from the descriptions in tools/graphics. */
const generatedFiles: Readonly<Record<string, () => Buffer>> = {
  'fade.tab': fadeTable,
  'logo.pal': () => toPaletteWords(logoPalette),
  'logo.scr': () => toPlanar(loadingPicture()),
  'overscan.pal': () => toPaletteWords(testPalette),
  'overscan.scr': () => toOverscanMemory(overscanPattern, allOpen),
  'sound-test.tun': () => encodeTune(registerTest),
  'dubstep.tun': () => encodeTune(dubstep),
  'plasma.pal': plasmaColours,
  'plasma.scr': () => plasmaPicture(pentagramField),
  'plasma1.tab': () => waveTable(waves[0]),
  'plasma2.tab': () => waveTable(waves[1]),
  'raster.pal': () => toColourWords(rasterColours),
  'stars.crs': () => encodeProgram(crossProgram()),
  'stars.fnt': creditsFont,
  'stars.pal': () => toPaletteWords(starColours),
  'stars.txt': () => encodeCredits(credits),
  'stars.way': starWays,
  'title.brd': titleBorder,
  'title.chg': titleChanges,
  'title.col': () => stripColumns(encodeStrip(scrollText)).columns,
  'title.tab': scrollWave,
  'title.txt': () => stripColumns(encodeStrip(scrollText)).order,
  'tunnel.pal': tunnelPalettes,
  'tunnel.tab': () => sineTable(256, 40),
  'tunnel.tex': tunnelTexture,
  'tunnel.viw': () => encodeView(tunnelView),
  'tunnel2.viw': () => encodeView(starTunnelView),
};

/** Tables of words that pack far better as differences: how many words apart the two are. */
const differences: readonly { readonly label: string; readonly file: string; readonly apart: number }[] = [
  { label: 'plasma_wave1', file: 'plasma1.tab', apart: 1 },
  { label: 'stars_ways', file: 'stars.way', apart: 1 },
  { label: 'tune', file: 'dubstep.tun', apart: 8 },
  { label: 'tunnel_view', file: 'tunnel.viw', apart: 1 },
  { label: 'tunnel_star', file: 'tunnel2.viw', apart: 1 },
];

/**
 * Above everything the ROM uses when it calls the boot sector ($E4F8 with
 * EmuTOS 1.4, measured). The boot sector checks it again on the machine.
 */
export const defaultLoadAddress = 0x10000;

export type BuildSpec = {
  readonly outDir: string;
  /** What the disk boots into. Default: the demo. */
  readonly payload?: string;
  readonly loadAddress?: number;
};

export type BuildResult = {
  readonly image: string;
  readonly manifest: string;
  /** One line per part, with sizes. */
  readonly report: readonly string[];
};

const hex = (value: number): string => `$${value.toString(16).toUpperCase()}`;

const kib = (bytes: number): string => `${(bytes / 1024).toFixed(1)} KiB`;

const memoryReport = (memory: MemoryUse): readonly string[] => [
  `memory       code ${memory.codeBytes}, data ${memory.dataBytes}, stack ${memory.stackBytes} bytes`,
  `             the tune takes ${memory.workBytes} bytes behind that`,
  ...memory.effects.map(({ name, bytes }) => `             ${name} works in ${bytes} bytes`),
  `             in use up to ${hex(memory.peakAddress)}, ${kib(memory.freeBytes)} left`,
];

const assembled = async (spec: AssemblySpec): Promise<Buffer> => {
  const result = await assemble(spec);
  if (!result.ok) {
    throw new Error(`${relative(repoRoot, spec.source)} does not assemble:\n${result.messages}`);
  }
  return readFile(spec.output);
};

type Sum = { readonly address: number; readonly count: number; readonly apart: number };

/** The list src/engine/unpack.s takes: where the differences are to be added up again. */
const encodeSums = (sums: readonly Sum[]): Buffer => {
  const list = Buffer.alloc(sums.length * 8 + 4);
  sums.forEach(({ address, count, apart }, index) => {
    list.writeUInt32BE(address, index * 8);
    list.writeUInt16BE(count, index * 8 + 4);
    list.writeUInt16BE(apart * 2, index * 8 + 6);
  });
  return list;
};

/** The files src/demo/packed.s includes, for a payload with a loading screen. */
const packedFiles = (
  code: Buffer,
  loadAddress: number,
  addressOf: (label: string) => number,
): Readonly<Record<string, Buffer>> => {
  const tables = differences.map(({ label, file, apart }) => {
    const [at, table] = [addressOf(label) - loadAddress, generatedFiles[file]?.() ?? Buffer.alloc(0)];
    if (table.length === 0 || !code.subarray(at, at + table.length).equals(table)) {
      throw new Error(`${file} is not at ${label}`);
    }
    return { at, apart, ...toDifferences(table, apart) };
  });
  const changed = tables.reduce(
    (all, { at, data }) => Buffer.concat([all.subarray(0, at), data, all.subarray(at + data.length)]),
    code,
  );
  const rest = changed.subarray(loadingScreen.end);
  const packed = pack(rest);
  if (!unpack(packed).equals(rest)) throw new Error('What was packed does not unpack to the same');
  return {
    'packed.top': code.subarray(4, loadingScreen.end),
    'packed.sum': encodeSums(
      tables.map(({ at, apart, from, count }) => ({
        address: loadAddress + at + (from - apart) * 2,
        count,
        apart,
      })),
    ),
    'packed.wrd': packed.words,
    'packed.byt': packed.bytes,
  };
};

/** The commit the sources are at, and whether they have been changed since. */
const sourceRevision = async (): Promise<{ commit: string; modified: boolean } | null> => {
  const git = (...args: readonly string[]) => exec('git', ['-C', repoRoot, ...args]);
  const [head, status] = await Promise.all([git('rev-parse', 'HEAD'), git('status', '--porcelain')]);
  return succeeded(head) && succeeded(status)
    ? { commit: head.output.trim(), modified: status.output.trim() !== '' }
    : null;
};

export const build = async (spec: BuildSpec): Promise<BuildResult> => {
  const loadAddress = spec.loadAddress ?? defaultLoadAddress;
  const source = spec.payload ?? payloadSource;
  const out = (name: string): string => join(spec.outDir, name);
  const [image, manifest] = [out('demo.st'), out('demo.json')];

  await mkdir(spec.outDir, { recursive: true });
  // A failed build must not leave an older image to be taken for a new one.
  await Promise.all([image, manifest].map((path) => rm(path, { force: true })));

  await Promise.all(
    Object.entries(generatedFiles).map(([name, make]) => writeFile(out(name), make())),
  );
  const includeDirs = [...sourceDirs, spec.outDir];

  const [bootSector, code] = await Promise.all([
    assembled({
      source: bootSource,
      output: out('bootsector.bin'),
      listing: out('bootsector.lst'),
      kind: 'raw',
      positionIndependent: true,
      includeDirs,
      defines: [`PAYLOAD_SUM=${hex(payloadSumTarget)}`],
    }),
    assembled({
      source,
      output: out('payload.bin'),
      listing: out('payload.lst'),
      kind: 'raw',
      includeDirs,
      defines: [`LOAD_ADDRESS=${hex(loadAddress)}`],
    }),
  ]);

  const listing = parseListing(await readFile(out('payload.lst'), 'utf8'));
  const labels = labelAddresses(listing);
  const addressOf = (label: string): number => {
    const address = labels.get(label);
    if (address === undefined) throw new Error(`The payload has no label ${label}`);
    return address;
  };
  const picture = labels.get('loading_picture');
  if (picture !== undefined && picture !== loadAddress + loadingScreen.picture) {
    throw new Error(`loading_picture is at ${hex(picture)}, not where the boot sector looks for it`);
  }

  /** The payload as it is on the disk. One without a loading screen is not worth packing. */
  const packPayload = async (): Promise<Buffer> => {
    const files = packedFiles(code, loadAddress, addressOf);
    await Promise.all(Object.entries(files).map(([name, content]) => writeFile(out(name), content)));
    return assembled({
      source: packedSource,
      output: out('packed.bin'),
      listing: out('packed.lst'),
      kind: 'raw',
      includeDirs,
      defines: [
        `LOAD_ADDRESS=${hex(loadAddress)}`,
        `UNPACKED_START=${hex(loadAddress + loadingScreen.end)}`,
        `UNPACKED_END=${hex(loadAddress + code.length)}`,
        `UNPACKED_ENTRY=${hex(addressOf('main'))}`,
      ],
    });
  };
  const stored = picture === undefined ? code : await packPayload();
  const payload = sealPayload(stored);
  const disk = buildImage({
    bootSector,
    payload,
    loadAddress,
    hasLoadingScreen: picture !== undefined,
  });
  const problems = imageProblems(disk);
  if (problems.length > 0) throw new Error(`The image is not valid:\n  ${problems.join('\n  ')}`);
  await writeFile(image, disk);

  const memory = memoryUse(listing, code, loadAddress);
  if (memory !== undefined && memory.freeBytes < 0) {
    throw new Error(`The effects need ${kib(-memory.freeBytes)} more than the machine has`);
  }

  const bootFree = bootOffsets.checksum - bootSector.length;
  const sectorCount = payload.length / sectorBytes;
  const endAddress = loadAddress + payload.length;
  await writeFile(
    manifest,
    `${JSON.stringify(
      {
        image: { file: 'demo.st', ...digestOf(disk) },
        bootSector: { ...digestOf(disk.subarray(0, sectorBytes)), freeBytes: bootFree },
        payload: {
          source: relative(repoRoot, resolve(source)),
          assembledBytes: code.length,
          storedBytes: stored.length,
          ...digestOf(payload),
          firstSector: firstDataSector,
          sectorCount,
          loadAddress: hex(loadAddress),
          endAddress: hex(endAddress),
          entryAddress: hex(loadAddress),
          sum: hex(payloadSumTarget),
        },
        ...(memory === undefined ? {} : { memory }),
        toolchain: pins,
        sourceRevision: await sourceRevision(),
      },
      null,
      2,
    )}\n`,
  );

  return {
    image,
    manifest,
    report: [
      `boot sector  ${bootSector.length} bytes, ${bootFree} free`,
      `payload      ${code.length} bytes${stored === code ? '' : `, packed to ${stored.length},`} in ${sectorCount} sectors from ${firstDataSector}, loaded at ${hex(loadAddress)}-${hex(endAddress)}`,
      ...(memory === undefined ? [] : memoryReport(memory)),
      `image        ${image}`,
      `manifest     ${manifest}`,
    ],
  };
};
