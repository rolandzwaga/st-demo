/**
 * The pinned toolchain: which external tools this project is built and tested
 * with, and how each download is verified. This file is the single source of
 * truth; nothing else may name a version or a checksum.
 *
 * Changing a pin is a deliberate act. A different Hatari can change timing, a
 * different assembler can change the bytes it emits, so the whole test suite
 * runs before one is adopted.
 */

import type { FileDigest } from '../lib/digest.ts';

export type GitSource = {
  readonly url: string;
  readonly tag: string;
  /** The commit the tag must resolve to. A clone that resolves elsewhere is rejected. */
  readonly commit: string;
};

export type ArchiveSource = FileDigest & {
  readonly url: string;
};

export type HatariPin = {
  readonly version: string;
  readonly source: GitSource;
};

export type EmutosPin = {
  readonly version: string;
  readonly source: ArchiveSource;
  /** The single ROM image taken out of the archive. */
  readonly rom: FileDigest & { readonly pathInArchive: string };
};

export type RgAsmPin = {
  readonly version: string;
  readonly source: ArchiveSource;
  /** The assembler executable inside the archive. */
  readonly binary: FileDigest & { readonly pathInArchive: string };
};

export type NeostPin = {
  readonly version: string;
  readonly source: ArchiveSource;
  /** What is kept of the archive: the emulator without its page, demos and ROMs. */
  readonly webFiles: readonly string[];
};

export type Pins = {
  readonly hatari: HatariPin;
  readonly emutos: EmutosPin;
  readonly rgAsm: RgAsmPin;
  readonly neost: NeostPin;
};

export const pins: Pins = {
  // The reference emulator. Built from source so that its version does not
  // depend on the host distribution (Ubuntu 24.04 packages 2.4.1). The commit
  // is the one titled "New release 2.6.1" and tagged v2.6.1 in this repository.
  hatari: {
    version: '2.6.1',
    source: {
      url: 'https://github.com/hatari/hatari',
      tag: 'v2.6.1',
      commit: '6a8e26d69fb32d61efd398dc1ad9a77122400034',
    },
  },

  // The TOS ROM. EmuTOS (GPL) is the only ROM that may be downloaded freely;
  // Atari's own TOS images are not redistributable. The 192 KB build is the one
  // made for a plain 68000 ST/STf, and the UK image boots in PAL. Hatari 2.6.1
  // itself ships with a ROM from EmuTOS 1.4 (its doc/emutos.txt). The archive
  // digest equals the one FreeBSD ports records for emulators/emutos.
  emutos: {
    version: '1.4',
    source: {
      url: 'https://downloads.sourceforge.net/project/emutos/emutos/1.4/emutos-192k-1.4.zip',
      sha256: '59abac06a2d29b0864c5a7cfb2af65f022c337aed34188e174a9a08cc737e4bc',
      bytes: 2260230,
    },
    rom: {
      pathInArchive: 'emutos-192k-1.4/etos192uk.img',
      sha256: '2d6f3f6f304c9ba340aff8d47ba72b274ae29b8fbe6214138846dada97edf0f3',
      bytes: 196608,
    },
  },

  // The 68000 assembler and linker: rg-asm by Reservoir Gods (MIT or
  // Apache-2.0), one statically linked executable. This is the Linux x86-64
  // build. The vendor publishes checksums only inside the archive
  // (SHA256SUMS); the binary digest below is the one listed there.
  rgAsm: {
    version: '0.14.35',
    source: {
      url: 'https://storage.googleapis.com/rg-tools-public/tools/rg-asm/0.14.35/rg-asm-0.14.35-linux-x64.zip',
      sha256: 'ee5ef9cf742c617222c7c9e82e7c3aa10401b6a119e00a5631d6352d74779a91',
      bytes: 8862971,
    },
    binary: {
      pathInArchive: 'rg-asm',
      sha256: 'e7745199e92f955be827d3c47bf53272d15dcff46ae293b339b3f7abf227e0f6',
      bytes: 8590472,
    },
  },

  // The emulator of the web page only; it plays no part in building or
  // testing. NeoST (GPL 3 or later), compiled to WebAssembly by its author.
  // The checksum is that of the released archive when it was first downloaded.
  neost: {
    version: '0.7.9',
    source: {
      url: 'https://github.com/habib256/neost/releases/download/0.7.9/NeoST-0.7.9-web-wasm.zip',
      sha256: '095e02b2858529ee3e275958cdc13fe121c73a4b3b0e8be93a91967d35d077b7',
      bytes: 57105192,
    },
    webFiles: ['index.js', 'index.wasm', 'licenses'],
  },
};
