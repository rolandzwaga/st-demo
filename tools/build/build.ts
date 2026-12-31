/**
 * From sources to a bootable floppy image: assembles the boot sector and the
 * payload, puts them on a disk, checks the disk and describes it.
 */

import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assemble } from '../asm/assemble.ts';
import type { AssemblySpec } from '../asm/plan.ts';
import { bootOffsets, firstPayloadSector, sectorBytes } from '../disk/format.ts';
import { buildImage, imageProblems } from '../disk/image.ts';
import { payloadSumTarget, sealParts, sealPayload } from '../disk/payload.ts';
import { faceBegins, faceParts } from '../graphics/face.ts';
import { fadeTable } from '../graphics/fade.ts';
import { allOpen, overscanPattern, rasterColours, toOverscanMemory } from '../graphics/overscan.ts';
import { toColourWords, toPaletteWords, toPlanar } from '../graphics/planar.ts';
import { pentagramField, plasmaColours, plasmaPicture, waves, waveTable } from '../graphics/plasma.ts';
import { crossProgram, encodeProgram } from '../graphics/cross.ts';
import { creditsFont, credits, encodeCredits, starColours, starWays } from '../graphics/stars.ts';
import { pack, toDifferences, unpack } from '../pack/pack.ts';
import { shadowBend, shadowStride, shadowStrip } from '../graphics/shadow.ts';
import { encodeStrip, scrollText, scrollWave, stripColumns, stripHeight, stripPairs } from '../graphics/scroller.ts';
import { sineTable } from '../graphics/tables.ts';
import { beamCells, beamSway, hiddenBits, hiddenWords } from '../graphics/beam.ts';
import { loadingPicture, titleBorder, titleChanges } from '../graphics/title.ts';
import { testPalette } from '../graphics/test-pattern.ts';
import {
  encodeView,
  starTunnelView,
  tunnelLights,
  tunnelPalettes,
  programPlaces,
  tunnelProgram,
  tunnelTexture,
  texturePeriod,
  tunnelTurn,
  tunnelView,
  type View,
} from '../graphics/tunnel.ts';
import { crashEase, crashGreys, crashLoom, crashOrders, crashSprites, crashTones } from '../graphics/crash.ts';
import {
  legionChain, legionColours, legionCounts, legionCross, legionCurves, legionDigits, legionEmbers, legionSizes, legionWay, legionZoom,
} from '../graphics/legion.ts';
import { deepBodies, deepMoon, deepNumbers, deepTables } from '../graphics/deep.ts';
import { lakeArt, lakeNumbers, lakeTables } from '../graphics/lake.ts';
import { lastNumbers, lastTables } from '../graphics/last.ts';
import { landColours, landDistances, landGlows, landLooks, landMaterials, landWaves } from '../graphics/land.ts';
import { encodeSolidText, solidBreaks, solidLights, vectorsNearness, vectorsShares, vectorsSine } from '../graphics/vectors.ts';
import { lightDegrees, lightShades } from '../graphics/lights.ts';
import { pictureChanges, processionParts, processionSizes } from '../graphics/procession.ts';
import { stillSizes } from '../graphics/still.ts';
import type { StillParts } from '../graphics/still.ts';
import { wallParts } from '../graphics/wall.ts';
import { loadingTable } from '../graphics/loading.ts';
import { logoPalette } from '../graphics/uncial.ts';
import { digestOf } from '../lib/digest.ts';
import { exec, succeeded } from '../lib/exec.ts';
import { dubstep } from '../sound/dubstep.ts';
import { registerTest } from '../sound/register-test.ts';
import { tape, voiceTape } from '../sound/tapes.ts';
import { drowning } from '../sound/drowning.ts';
import { encodeTune, tuneColumns, tuneTables } from '../sound/tune.ts';
import { parseListing } from '../measure/listing.ts';
import { pins } from '../toolchain/pins.ts';
import { wallTimes } from '../wall/times.ts';
import { keep } from './kept.ts';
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

/** What is worked out once for all builds of a process, as nothing it is made from changes. */
const once = <T>(make: () => T): (() => T) => {
  const made: T[] = [];
  return () => {
    if (made.length === 0) made.push(make());
    return made[0] as T;
  };
};

/** What stars_init unpacks. */
const packedWays = once(() => pack(toDifferences(starWays(), 1).data));

/** Of entries of so many words all the first words, then all the second ones, and so on. That packs better. */
const wordsApart = (data: Buffer, each: number): Buffer =>
  Buffer.concat(Array.from({ length: each }, (_, word) =>
    Buffer.concat(Array.from({ length: data.length / (2 * each) }, (_, entry) =>
      data.subarray(2 * (entry * each + word), 2 * (entry * each + word) + 2)))));

/** What title_init unpacks, in the order in which title.s expects it, and how long the parts are. */
const titleParts = once(() => {
  const { columns, order } = stripColumns(encodeStrip(scrollText));
  const shifted = stripPairs(order);
  const [border, changes, hidden, bits, lit, sway] = [titleBorder(), titleChanges(), hiddenWords(), hiddenBits(), lightShades(), beamSway()];
  return {
    data: Buffer.concat([
      border, wordsApart(changes, 2), hidden, bits, toDifferences(Buffer.concat([order, shifted.order]), 1).data, lit,
      columns, lightDegrees(), sway, scrollWave(),
    ]),
    sizes: {
      TITLE_BORDER: border.length,
      TITLE_CHANGES: changes.length,
      TITLE_HIDDEN: hidden.length,
      TITLE_BITS: bits.length,
      TITLE_LIT: lit.length,
      TITLE_SWAY: sway.length,
      TITLE_COLUMNS: order.length / 2,
      TITLE_DIFFERENT: columns.length / (4 * stripHeight),
      TITLE_PAIRED: shifted.different,
    },
  };
});
const packedTitle = once(() => pack(titleParts().data));

const wholeWords = (data: Buffer): Buffer => Buffer.concat([data, Buffer.alloc(data.length % 2)]);

/** What tunnel_init unpacks: a view as differences, and what both tunnels need. */
const packedView = (view: View) => pack(toDifferences(encodeView(view), 1).data);
const packedTunnel = once(() => pack(Buffer.concat([
  // 16 times the shade, as there are 16 bytes for each in tunnel_pixels.
  Buffer.from(tunnelTexture().subarray(0, texturePeriod).map((shade) => shade * 16)), programPlaces(tunnelProgram()),
])));

/** Sizes for the sources, as an include file. */
const constants = (values: Readonly<Record<string, number>>): Buffer =>
  Buffer.from(Object.entries(values).map(([name, value]) => `${name.padEnd(20)} equ     ${value}\n`).join(''));

const lengthsOf = (parts: Readonly<Record<string, Buffer>>): Readonly<Record<string, number>> =>
  Object.fromEntries(Object.entries(parts).map(([name, { length }]) => [name, length]));

/** What plasma_init unpacks, in the order in which it is in memory then. */
const packedPlasma = once(() =>
  pack(Buffer.concat([
    plasmaPicture(pentagramField), shadowStrip(), plasmaColours(), ...waves.map(waveTable), shadowBend(),
  ])));

/** And how long the parts are, for plasma.s. */
const plasmaSizes = (): Buffer =>
  constants({
    PLASMA_SCREEN: plasmaPicture(pentagramField).length,
    PLASMA_TEXT: shadowStrip().length,
    PLASMA_STRIDE: shadowStride,
    PLASMA_COLOURS: plasmaColours().length,
    PLASMA_WAVE: waveTable(waves[0]).length,
  });

/** What legion_init unpacks, with each picture as the difference from the one before it. And what is needed for the crosses. */
const legionPictureWords = legionZoom().length / (2 * 24);
const packedZoom = once(() => pack(toDifferences(legionZoom(), legionPictureWords).data));
const packedLegion = once(() => pack(toDifferences(legionChain(), 1).data));
const packedCounter = once(() => pack(wholeWords(Buffer.concat([legionCounts(), legionDigits()]))));

/** What face_init unpacks, for the face in the dark and for both parts of the wall. */
const scriptWords = 4;
const packedStill = ({ FACE_PICTURE: picture, FACE_SCRIPT: script, FACE_LEVELS: brightnesses, ...rest }: StillParts) =>
  [picture, Buffer.concat([...Object.values(rest), toDifferences(script, scriptWords).data]), brightnesses].map((part) => pack(part));
const faceNumbers = (): Buffer => {
  const parts = faceParts();
  return constants({
    ...lengthsOf(parts),
    ...stillSizes,
    FACE_BEGINS: faceBegins,
    HANDS_BEGINS: wallTimes.hands.begins,
    SCREAM_BEGINS: wallTimes.scream.begins,
    FACE_SCRIPT_SUMS: toDifferences(parts.FACE_SCRIPT, scriptWords).count,
  });
};

/** What monks_init unpacks: the pictures one by one, and then the tables. */
const packedMonks = () => {
  const { MONKS_SCRIPT: script, ...rest } = processionParts();
  const tables = { ...rest, MONKS_SCRIPT: toDifferences(script, scriptWords).data };
  return [...pictureChanges().map((data) => pack(data)), pack(Buffer.concat(
    [tables.MONKS_INKS, tables.MONKS_SCRIPT, tables.MONKS_CHANGES, tables.MONKS_EYE_INKS, tables.MONKS_TOP]))];
};
const monksNumbers = (): Buffer => {
  const parts = processionParts();
  return constants({ ...lengthsOf(parts), ...processionSizes, MONKS_SCRIPT_SUMS: toDifferences(parts.MONKS_SCRIPT, scriptWords).count });
};

/** What stars_init unpacks behind the ways of the stars. A frame's part of the cross ends when the next one begins, so it comes last. */
const starsParts = once(() => ({
  STARS_CREDITS: encodeCredits(credits), STARS_FONT: creditsFont(), STARS_CHANGES: encodeProgram(crossProgram()),
}));

/** What solid_init unpacks. The two tables of vectors.s are differences. */
const nearDifferences = once(() => toDifferences(Buffer.concat([vectorsNearness(), vectorsShares()]), 1));
const solidParts = once(() => ({
  VECTORS_NEARNESS: nearDifferences().data.subarray(0, vectorsNearness().length),
  VECTORS_SHARES: nearDifferences().data.subarray(vectorsNearness().length),
  SOLID_TEXT: encodeSolidText(),
  SOLID_LIGHTS: solidLights(),
  SOLID_BREAKS: solidBreaks(),
  CRASH_SPRITES: crashSprites(),
  CRASH_GREYS: crashGreys(),
}));
/** Where the parts begin, as names for the sources. */
const placesOf = (parts: Readonly<Record<string, Buffer>>, whole: string): Readonly<Record<string, number>> => {
  const lengths = Object.values(parts).map(({ length }) => length);
  return {
    ...Object.fromEntries(Object.keys(parts).map((name, index) => [`${name}_PART`, lengths.slice(0, index).reduce((sum, length) => sum + length, 0)])),
    [whole]: lengths.reduce((sum, length) => sum + length, 0),
  };
};

/** What is on the disk as it is, as it has been packed already: tools/build/kept.ts. */
const keptStreams = once(() => keep({
  LAKE: [Buffer.concat(lakeArt()), Buffer.concat(Object.values(lakeTables()))].map((part) => pack(part)),
  DEEP: [deepMoon(), Buffer.concat(Object.values(deepTables())), deepBodies()].map((part) => pack(part)),
  LAST: [pack(Buffer.concat(Object.values(lastTables())))],
  SONG: [pack(tuneColumns(encodeTune(drowning)))],
}, {
  STARS: [pack(Buffer.concat(Object.values(starsParts())))],
  SOLID: [pack(Buffer.concat(Object.values(solidParts())))],
  FACE: packedStill(faceParts()),
  HANDS: packedStill(wallParts('hands')),
  SCREAM: packedStill(wallParts('scream')),
  MONKS: packedMonks(),
}));

/** Data the sources include with `incbin`, made from the descriptions in tools/graphics. */
const generatedFiles: Readonly<Record<string, () => Buffer>> = Object.fromEntries(Object.entries({
  'face.i': faceNumbers,
  'fade.tab': fadeTable,
  'loading.tab': loadingTable,
  'logo.pal': () => toPaletteWords(logoPalette),
  'logo.scr': () => toPlanar(loadingPicture()),
  'overscan.pal': () => toPaletteWords(testPalette),
  'overscan.scr': () => toOverscanMemory(overscanPattern, allOpen),
  'sound-test.tun': () => encodeTune(registerTest),
  'dubstep.tun': () => encodeTune(dubstep),
  'samples.tap': tape,
  'voice.tap': voiceTape,
  'plasma.byt': () => packedPlasma().bytes,
  'plasma.i': plasmaSizes,
  'plasma.wrd': () => packedPlasma().words,
  'raster.pal': () => toColourWords(rasterColours),
  'crash.byt': () => pack(crashLoom()).bytes,
  'crash.eas': crashEase,
  'crash.ord': crashOrders,
  'crash.ton': crashTones,
  'crash.wrd': () => pack(crashLoom()).words,
  'lake.i': () => constants({ ...lakeNumbers(), ...deepNumbers(), ...lastNumbers(), LAKE_SONG_BYTES: encodeTune(drowning).length }),
  'land.dis': landDistances,
  'land.glo': landGlows,
  'land.lok': landLooks,
  'land.mat': landMaterials,
  'land.pal': landColours,
  'land.wav': landWaves,
  'monks.i': monksNumbers,
  'legion.byt': () => packedZoom().bytes,
  'legion.crs': legionCross,
  'legion.crv': legionCurves,
  'legion.emb': legionEmbers,
  'legion.i': () => constants({
    ...legionSizes,
    LEGION_ZOOM: legionZoom().length,
    LEGION_ZOOM_SUMS: toDifferences(legionZoom(), legionPictureWords).count,
    LEGION_CHAIN: legionChain().length,
    LEGION_CHAIN_SUMS: toDifferences(legionChain(), 1).count,
    LEGION_COUNTS: legionCounts().length,
    LEGION_DIGITS: legionDigits().length,
  }),
  'legion.pal': legionColours,
  'legion.way': legionWay,
  'legion.wrd': () => packedZoom().words,
  'legion2.byt': () => packedLegion().bytes,
  'legion2.wrd': () => packedLegion().words,
  'legion3.byt': () => packedCounter().bytes,
  'legion3.wrd': () => packedCounter().words,
  'solid.i': () => constants({ ...placesOf(solidParts(), 'SOLID_DATA_BYTES'), VECTORS_NEAR_SUMS: nearDifferences().count }),
  'stars.i': () => constants(placesOf(starsParts(), 'STARS_DATA_BYTES')),
  'stars.byt': () => packedWays().bytes,
  'stars.pal': () => toPaletteWords(starColours),
  'stars.wrd': () => packedWays().words,
  'title.bem': beamCells,
  'title.byt': () => packedTitle().bytes,
  'title.i': () => constants(titleParts().sizes),
  'title.wrd': () => packedTitle().words,
  'tunnel.lgt': tunnelLights,
  'tunnel.pal': tunnelPalettes,
  'tunnel.byt': () => packedTunnel().bytes,
  'tunnel.i': () => constants({
    TUNNEL_TEXELS: texturePeriod, TUNNEL_VIEW: encodeView(tunnelView).length, TUNNEL_PROGRAM: programPlaces(tunnelProgram()).length,
  }),
  'tunnel.tab': tunnelTurn,
  'tunnel.wrd': () => packedTunnel().words,
  'tunnel1.byt': () => packedView(tunnelView).bytes,
  'tunnel1.wrd': () => packedView(tunnelView).words,
  'tunnel2.byt': () => packedView(starTunnelView).bytes,
  'tunnel2.wrd': () => packedView(starTunnelView).words,
  'vectors.nea': vectorsNearness,
  'vectors.shr': vectorsShares,
  'vectors.sin': vectorsSine,
}).map(([name, make]) => [name, once<Buffer>(make)]));

/** Files with tables of words that pack far better as differences: where they are, and how many words apart the two are. */
const differences: readonly {
  readonly label: string;
  readonly file: string;
  readonly tables: (file: Buffer) => readonly { readonly at: number; readonly length: number }[];
  readonly apart: number;
}[] = [
  { label: 'tune', file: 'dubstep.tun', tables: tuneTables, apart: 2 },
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
  /** Where that is in memory when it runs. */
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
  ...memory.effects.map(({ name, bytes, freeBytes }) => `             ${name} works in ${bytes} bytes, ${kib(freeBytes)} left`),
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

/** The packed payload is loaded at the next multiple of this behind the unpacked one. */
const alignment = 256;

/** The files src/demo/packed.s includes, for a payload with a loading screen. */
const packedFiles = (
  code: Buffer,
  loadAddress: number,
  addressOf: (label: string) => number,
): Readonly<Record<string, Buffer>> => {
  const tables = differences.flatMap(({ label, file, tables: tablesOf, apart }) => {
    const [begin, contents] = [addressOf(label) - loadAddress, generatedFiles[file]?.() ?? Buffer.alloc(0)];
    if (contents.length === 0 || !code.subarray(begin, begin + contents.length).equals(contents)) {
      throw new Error(`${file} is not at ${label}`);
    }
    return tablesOf(contents).map(({ at, length }) => ({
      at: begin + at, apart, ...toDifferences(contents.subarray(at, at + length), apart),
    }));
  });
  const changed = tables.reduce(
    (all, { at, data }) => Buffer.concat([all.subarray(0, at), data, all.subarray(at + data.length)]),
    code,
  );
  const topBytes = addressOf('loading_end') - loadAddress;
  const [top, rest] = [changed.subarray(0, topBytes), changed.subarray(topBytes)];
  // The rest can have copies from the loading screen's picture, but not from what is in front of
  // it: there are variables, and they have changed when the rest is unpacked.
  const picture = top.subarray(addressOf('loading_start') - loadAddress);
  const [packedTop, packedRest] = [pack(top), pack(rest, picture)];
  if (!unpack(packedTop).equals(top) || !unpack(packedRest, picture).equals(rest)) throw new Error('What was packed does not unpack to the same');
  return {
    'top.wrd': packedTop.words,
    'top.byt': packedTop.bytes,
    'rest.sum': encodeSums(
      tables.map(({ at, apart, from, count }) => ({
        address: loadAddress + at + (from - apart) * 2,
        count,
        apart,
      })),
    ),
    'rest.wrd': packedRest.words,
    'rest.byt': packedRest.bytes,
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

  const kept = keptStreams();
  await Promise.all([
    ...Object.entries(generatedFiles).map(([name, make]) => writeFile(out(name), make())),
    writeFile(out('kept.bin'), kept.data),
    writeFile(out('kept.i'), constants(kept.places)),
  ]);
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

  type Stored = { readonly payload: Buffer; readonly storedBytes: number; readonly loadedAt: number; readonly firstPart?: number };

  /** What is on the disk instead: src/demo/packed.s, loaded behind where the payload will be. */
  const packPayload = async (): Promise<Stored> => {
    const loadedAt = Math.ceil((loadAddress + code.length) / alignment) * alignment;
    const files = packedFiles(code, loadAddress, addressOf);
    await Promise.all(Object.entries(files).map(([name, content]) => writeFile(out(name), content)));
    const stored = await assembled({
      source: packedSource,
      output: out('packed.bin'),
      listing: out('packed.lst'),
      kind: 'raw',
      includeDirs,
      defines: [
        `LOAD_ADDRESS=${hex(loadedAt)}`,
        `UNPACKED_TO=${hex(loadAddress)}`,
        `UNPACKED_COLOURS=${hex(addressOf('loading_colours'))}`,
        `UNPACKED_LOADING=${hex(addressOf('loading_begin'))}`,
        `UNPACKED_REST=${hex(addressOf('loading_end'))}`,
        `UNPACKED_ENTRY=${hex(addressOf('main'))}`,
      ],
    });
    const packedLabels = labelAddresses(parseListing(await readFile(out('packed.lst'), 'utf8')));
    const firstBytes = (packedLabels.get('first_part_end') ?? 0) - loadedAt;
    return {
      payload: sealParts(stored, firstBytes),
      storedBytes: stored.length,
      loadedAt,
      firstPart: firstBytes / sectorBytes,
    };
  };
  const { payload, storedBytes, loadedAt, firstPart }: Stored = labels.has('loading_picture')
    ? await packPayload()
    : { payload: sealPayload(code), storedBytes: code.length, loadedAt: loadAddress };
  const disk = buildImage({
    bootSector,
    payload,
    loadAddress: loadedAt,
    ...(firstPart === undefined ? {} : { firstPart }),
  });
  const problems = imageProblems(disk);
  if (problems.length > 0) throw new Error(`The image is not valid:\n  ${problems.join('\n  ')}`);
  await writeFile(image, disk);

  const memory = memoryUse(listing, code, loadAddress);
  if (memory !== undefined && memory.freeBytes < 0) {
    throw new Error(`An effect needs ${kib(-memory.freeBytes)} more than there is`);
  }

  const bootFree = bootOffsets.checksum - bootSector.length;
  const sectorCount = payload.length / sectorBytes;
  const endAddress = loadedAt + payload.length;
  await writeFile(
    manifest,
    `${JSON.stringify(
      {
        image: { file: 'demo.st', ...digestOf(disk) },
        bootSector: { ...digestOf(disk.subarray(0, sectorBytes)), freeBytes: bootFree },
        payload: {
          source: relative(repoRoot, resolve(source)),
          assembledBytes: code.length,
          storedBytes,
          ...digestOf(payload),
          firstSector: firstPayloadSector,
          sectorCount,
          loadAddress: hex(loadedAt),
          endAddress: hex(endAddress),
          entryAddress: hex(loadedAt),
          runsAt: hex(loadAddress),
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
      `payload      ${code.length} bytes${firstPart === undefined ? '' : `, packed to ${storedBytes},`} in ${sectorCount} sectors from ${firstPayloadSector}, loaded at ${hex(loadedAt)}-${hex(endAddress)}`,
      ...(memory === undefined ? [] : memoryReport(memory)),
      `image        ${image}`,
      `manifest     ${manifest}`,
    ],
  };
};
