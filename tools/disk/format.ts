/**
 * The one floppy format this project makes: 80 tracks, two sides, nine sectors
 * of 512 bytes, with the FAT12 layout TOS gives such a disk.
 *
 * The BIOS parameter values are those of Atari ST Internals (page 179, "80
 * track DS") and of EmuTOS 1.4's Protobt() for disk type 3; both agree.
 */

export const sectorBytes = 512;
export const sectorsPerSide = 9;
export const sides = 2;
export const tracks = 80;
export const totalSectors = tracks * sides * sectorsPerSide;
export const imageBytes = totalSectors * sectorBytes;

export const sectorsPerCluster = 2;
export const reservedSectors = 1;
export const fatCount = 2;
export const sectorsPerFat = 5;
export const rootEntries = 112;
export const mediaDescriptor = 0xf9;

const rootEntryBytes = 32;
export const firstRootSector = reservedSectors + fatCount * sectorsPerFat;
/** The first sector of cluster 2, the lowest cluster number there is. */
export const firstDataSector = firstRootSector + (rootEntries * rootEntryBytes) / sectorBytes;
export const clusterCount = (totalSectors - firstDataSector) / sectorsPerCluster;

/**
 * The sectors of a payload that begins at this one, or at the next if it is the first of a side.
 *
 * The first sector of each side stays empty. Before it reads, an original TOS has the disk controller
 * check the track, with the first header that comes by. That is the header of a side's first sector,
 * so reading it as well would take another turn of the disk (docs/boot-process.md).
 */
export const payloadSectors = (first: number, count: number): readonly number[] => {
  const used = sectorsPerSide - 1;
  const side = Math.floor(first / sectorsPerSide);
  const before = Math.max(first % sectorsPerSide, 1) - 1;
  return Array.from({ length: count }, (_, index) => {
    const place = before + index;
    return (side + Math.floor(place / used)) * sectorsPerSide + 1 + (place % used);
  });
};

/** `firstDataSector` is the first one of a side. */
export const firstPayloadSector = firstDataSector + 1;
export const maxPayloadSectors = ((totalSectors - firstDataSector) / sectorsPerSide) * (sectorsPerSide - 1);

/** Intel byte order, as everything MS-DOS defined on the disk uses. */
export const word = (value: number): readonly number[] => [value & 0xff, (value >> 8) & 0xff];

/** Bytes $0B to $1D of the boot sector. */
export const biosParameters: readonly number[] = [
  ...word(sectorBytes),
  sectorsPerCluster,
  ...word(reservedSectors),
  fatCount,
  ...word(rootEntries),
  ...word(totalSectors),
  mediaDescriptor,
  ...word(sectorsPerFat),
  ...word(sectorsPerSide),
  ...word(sides),
  ...word(0), // hidden sectors
];

/** Offsets in the boot sector: the conventional Atari boot loader. */
export const bootOffsets = {
  oem: 0x02,
  serial: 0x08,
  biosParameters: 0x0b,
  loadMode: 0x20,
  firstSector: 0x22,
  sectorCount: 0x24,
  loadAddress: 0x26,
  firstPart: 0x2e,
  code: 0x3a,
  checksum: 0x1fe,
} as const;

/** What the 256 big-endian words of an executable boot sector add up to. */
export const bootChecksum = 0x1234;

export const wordSum = (sector: Buffer): number =>
  Array.from({ length: sector.length / 2 }, (_, index) => sector.readUInt16BE(index * 2)).reduce(
    (sum, value) => (sum + value) & 0xffff,
    0,
  );
