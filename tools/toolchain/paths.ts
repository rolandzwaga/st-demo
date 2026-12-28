import { readFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import type { Pins } from './pins.ts';

export type ToolchainPaths = {
  readonly root: string;
  readonly hatariDir: string;
  /** The Hatari executable. */
  readonly hatari: string;
  readonly emutosDir: string;
  /** The TOS ROM image handed to Hatari. */
  readonly tosRom: string;
  /** Holds the assembler and, as README.md, the manual for exactly that version. */
  readonly rgAsmDir: string;
  /** The assembler executable. */
  readonly rgAsm: string;
  /** The browser emulator: the files named in its pin. */
  readonly neostDir: string;
};

type Environment = Readonly<Record<string, string | undefined>>;

/**
 * Where the toolchain lives: outside the checkout, so that `git clean` and
 * extra worktrees do not lose it. ST_TOOLCHAIN_DIR overrides the per-user default.
 */
export const toolchainRoot = (env: Environment, home: string): string => {
  const override = env['ST_TOOLCHAIN_DIR'];
  return override !== undefined && override !== ''
    ? resolve(override)
    : join(home, '.local', 'share', 'st-demo-toolchain');
};

/**
 * Every component gets its own versioned directory. Tools are addressed by
 * these full paths and never looked up on PATH, so a different version that
 * happens to be installed on the host cannot be picked up by accident.
 */
export const toolchainPaths = (root: string, pins: Pins): ToolchainPaths => {
  const hatariDir = join(root, `hatari-${pins.hatari.version}`);
  const emutosDir = join(root, `emutos-${pins.emutos.version}`);
  const rgAsmDir = join(root, `rg-asm-${pins.rgAsm.version}`);
  return {
    root,
    hatariDir,
    hatari: join(hatariDir, 'bin', 'hatari'),
    emutosDir,
    tosRom: join(emutosDir, basename(pins.emutos.rom.pathInArchive)),
    rgAsmDir,
    rgAsm: join(rgAsmDir, pins.rgAsm.binary.pathInArchive),
    neostDir: join(root, `neost-${pins.neost.version}`),
  };
};

const stampFile = 'pin.json';

/** The record left in a component's directory once it is completely installed. */
export const stampFor = (pin: unknown): string => `${JSON.stringify(pin, null, 2)}\n`;

export const stampPath = (dir: string): string => join(dir, stampFile);

/** A component counts as installed only if it was installed from exactly this pin. */
export const isInstalled = async (dir: string, pin: unknown): Promise<boolean> =>
  readFile(stampPath(dir), 'utf8').then(
    (stamp) => stamp === stampFor(pin),
    () => false,
  );
