/**
 * Makes the bootable floppy image, and checks one.
 *
 * The payload lies in the data area, in all sectors but the first of each side
 * (`payloadSectors`), so that the boot sector can load it without knowing about
 * files. All of them, the empty ones too, are entered in the directory as one file:
 * the disk mounts as a normal one, and nothing that writes to it will take the
 * payload's sectors for free.
 */

import {
  biosParameters,
  bootChecksum,
  bootOffsets,
  fatCount,
  firstDataSector,
  firstPayloadSector,
  firstRootSector,
  imageBytes,
  maxPayloadSectors,
  mediaDescriptor,
  payloadSectors,
  reservedSectors,
  sectorBytes,
  sectorsPerCluster,
  sectorsPerFat,
  totalSectors,
  word,
  wordSum,
} from './format.ts';
import { payloadSum, payloadSumTarget } from './payload.ts';

export type ImageParts = {
  /** The assembled boot sector, up to the checksum at most, with its header fields zero. */
  readonly bootSector: Buffer;
  /** From `sealPayload`: whole sectors with a valid sum. */
  readonly payload: Buffer;
  readonly loadAddress: number;
  /** After so many sectors the boot sector calls the payload a first time. From `sealParts`. */
  readonly firstPart?: number;
};

/** The first byte after 1 MiB of RAM. The boot sector checks what is really free. */
const ramEnd = 0x100000;
const maxPayloadBytes = maxPayloadSectors * sectorBytes;

const oemName = 'Loader';
const loadSectors = 1;
const payloadFile = 'DEMO    BIN';
const readOnly = 0x01;
/** 1 January 1980, midnight: the image must not depend on when it was built. */
const fixedDate = 0x0021;

const isBlank = (data: Buffer): boolean => data.every((byte) => byte === 0);

/** `bra.s` to the boot code or beyond it. */
const startsWithBranch = (sector: Buffer): boolean =>
  sector.readUInt8(0) === 0x60 &&
  sector.readUInt8(1) >= bootOffsets.code - 2 &&
  sector.readUInt8(1) < 0x80;

const hasOemName = (sector: Buffer): boolean =>
  sector.toString('latin1', bootOffsets.oem, bootOffsets.serial) === oemName;

export const partsProblems = ({
  bootSector,
  payload,
  loadAddress,
  firstPart = 0,
}: ImageParts): readonly string[] => {
  const bootFits = bootSector.length > bootOffsets.code && bootSector.length <= bootOffsets.checksum;
  return [
    ...(bootFits
      ? []
      : [
          `the boot sector is ${bootSector.length} bytes; it must reach past ${bootOffsets.code} and leave the last two of ${sectorBytes} free`,
        ]),
    ...(bootFits && !startsWithBranch(bootSector)
      ? ['the boot sector does not start with a bra.s over its header']
      : []),
    ...(bootFits && !hasOemName(bootSector) ? [`the boot sector lacks the name "${oemName}"`] : []),
    ...(bootFits && !isBlank(bootSector.subarray(bootOffsets.serial, bootOffsets.code))
      ? ['the boot sector already has values in the fields this tool fills in']
      : []),
    ...(payload.length === 0 || payload.length % sectorBytes !== 0
      ? [`the payload is ${payload.length} bytes, not a number of whole sectors`]
      : payloadSum(payload) !== payloadSumTarget
        ? ['the payload has not been sealed: its sum is wrong']
        : []),
    ...(payload.length > maxPayloadBytes
      ? [`the payload is ${payload.length} bytes; the disk holds ${maxPayloadBytes}`]
      : []),
    ...(firstPart > 0 && payloadSum(payload.subarray(0, firstPart * sectorBytes)) !== payloadSumTarget
      ? ['the first part of the payload has not been sealed: its sum is wrong']
      : []),
    ...(!Number.isInteger(loadAddress) || loadAddress <= 0 || loadAddress % 2 !== 0
      ? [`load address ${loadAddress} is not a positive even number`]
      : loadAddress + payload.length > ramEnd
        ? ['the payload does not fit between its load address and the end of 1 MiB']
        : []),
  ];
};

/** FAT12 packs two entries of 12 bits into three bytes. */
const fatBytes = (entries: readonly number[]): Buffer =>
  Buffer.from(
    Array.from({ length: Math.ceil(entries.length / 2) }, (_, pair) => {
      const [low, high] = [entries[pair * 2] ?? 0, entries[pair * 2 + 1] ?? 0];
      return [low & 0xff, (low >> 8) | ((high & 0x0f) << 4), high >> 4];
    }).flat(),
  );

const firstCluster = 2;
const endOfFile = 0xfff;

/** Two reserved entries, then the payload's clusters, each naming the next. */
const fatFor = (clusters: number): Buffer =>
  fatBytes([
    0xf00 | mediaDescriptor,
    endOfFile,
    ...Array.from({ length: clusters }, (_, index) =>
      index === clusters - 1 ? endOfFile : firstCluster + index + 1,
    ),
  ]);

const directoryEntry = (bytes: number): Buffer => {
  const size = Buffer.alloc(4);
  size.writeUInt32LE(bytes);
  return Buffer.concat([
    Buffer.from(payloadFile, 'latin1'),
    Buffer.from([readOnly]),
    Buffer.alloc(10),
    Buffer.from([...word(0), ...word(fixedDate), ...word(firstCluster)]),
    size,
  ]);
};

/** Pads with zeros to a number of whole sectors. */
const sectors = (count: number, data: Buffer): Buffer =>
  Buffer.concat([data, Buffer.alloc(count * sectorBytes - data.length)]);

const loaderFields = ({ payload, loadAddress, firstPart = 0 }: ImageParts): Buffer => {
  const fields = Buffer.alloc(bootOffsets.code - bootOffsets.loadMode);
  const at = (offset: number): number => offset - bootOffsets.loadMode;
  fields.writeUInt16BE(loadSectors, at(bootOffsets.loadMode));
  fields.writeUInt16BE(firstPayloadSector, at(bootOffsets.firstSector));
  fields.writeUInt16BE(payload.length / sectorBytes, at(bootOffsets.sectorCount));
  fields.writeUInt32BE(loadAddress, at(bootOffsets.loadAddress));
  fields.writeUInt16BE(firstPart, at(bootOffsets.firstPart));
  return fields;
};

/** The serial number is what TOS tells disks apart by; ours follows from the content. */
const serialOf = (payload: Buffer): Buffer => {
  const sum = Buffer.alloc(4);
  sum.writeUInt32BE(
    payload.reduce((hash, byte) => Math.imul(hash ^ byte, 0x01000193) >>> 0, 0x811c9dc5),
  );
  return sum.subarray(1);
};

const finishedBootSector = (parts: ImageParts): Buffer => {
  const { bootSector, payload } = parts;
  const unsummed = sectors(
    1,
    Buffer.concat([
      bootSector.subarray(0, bootOffsets.serial),
      serialOf(payload),
      Buffer.from(biosParameters),
      bootSector.subarray(bootOffsets.biosParameters + biosParameters.length, bootOffsets.loadMode),
      loaderFields(parts),
      bootSector.subarray(bootOffsets.code),
    ]),
  );
  const correction = Buffer.alloc(2);
  correction.writeUInt16BE((bootChecksum - wordSum(unsummed)) & 0xffff);
  return Buffer.concat([unsummed.subarray(0, bootOffsets.checksum), correction]);
};

/** The data area up to the payload's last sector: the content of the file. */
const fileOf = (payload: Buffer): Buffer => {
  const places = payloadSectors(firstPayloadSector, payload.length / sectorBytes);
  const end = (places.at(-1) ?? firstDataSector) + 1;
  const file = Buffer.alloc((end - firstDataSector) * sectorBytes);
  places.forEach((sector, index) =>
    payload.copy(file, (sector - firstDataSector) * sectorBytes, index * sectorBytes, (index + 1) * sectorBytes),
  );
  return file;
};

/** The complete image. Throws on parts that would not make a working disk. */
export const buildImage = (parts: ImageParts): Buffer => {
  const problems = partsProblems(parts);
  if (problems.length > 0) throw new Error(`Cannot build the image:\n  ${problems.join('\n  ')}`);
  const file = fileOf(parts.payload);
  const fat = sectors(
    sectorsPerFat,
    fatFor(Math.ceil(file.length / (sectorsPerCluster * sectorBytes))),
  );
  return Buffer.concat([
    finishedBootSector(parts),
    ...Array.from({ length: fatCount }, () => fat),
    sectors(firstDataSector - firstRootSector, directoryEntry(file.length)),
    sectors(totalSectors - firstDataSector, file),
  ]);
};

/** The payload, put together from the sectors that the boot sector's fields name. */
export const payloadOf = (image: Buffer): Buffer =>
  Buffer.concat(
    payloadSectors(image.readUInt16BE(bootOffsets.firstSector), image.readUInt16BE(bootOffsets.sectorCount)).map(
      (sector) => image.subarray(sector * sectorBytes, (sector + 1) * sectorBytes),
    ),
  );

/**
 * What is wrong with an image, judged from its bytes alone; empty when it is a
 * bootable disk of this project.
 */
export const imageProblems = (image: Buffer): readonly string[] => {
  if (image.length !== imageBytes) return [`the image is ${image.length} bytes, not ${imageBytes}`];
  const boot = image.subarray(0, sectorBytes);
  const parameters = boot.subarray(
    bootOffsets.biosParameters,
    bootOffsets.biosParameters + biosParameters.length,
  );
  const first = boot.readUInt16BE(bootOffsets.firstSector);
  const count = boot.readUInt16BE(bootOffsets.sectorCount);
  const firstPart = boot.readUInt16BE(bootOffsets.firstPart);
  const inDataArea = first >= firstDataSector && count > 0 && (payloadSectors(first, count).at(-1) ?? 0) < totalSectors;
  const payload = payloadOf(image);
  const fat = (copy: number): Buffer =>
    image.subarray(
      (reservedSectors + copy * sectorsPerFat) * sectorBytes,
      (reservedSectors + (copy + 1) * sectorsPerFat) * sectorBytes,
    );
  return [
    ...(wordSum(boot) === bootChecksum
      ? []
      : ['the boot sector is not executable: its checksum is wrong']),
    ...(startsWithBranch(boot) ? [] : ['the boot sector does not start with a branch']),
    ...(parameters.equals(Buffer.from(biosParameters))
      ? []
      : ['the BIOS parameters are not those of an 80-track double-sided disk']),
    ...(fat(0).equals(fat(1)) ? [] : ['the two FATs differ']),
    ...(!inDataArea
      ? [`the payload's sectors, ${count} from ${first}, are not all in the data area`]
      : payloadSum(payload) === payloadSumTarget
        ? []
        : ['the payload is damaged: its sum is wrong']),
    ...(firstPart === 0 || payloadSum(payload.subarray(0, firstPart * sectorBytes)) === payloadSumTarget
      ? []
      : ['the first part of the payload is damaged: its sum is wrong']),
  ];
};
