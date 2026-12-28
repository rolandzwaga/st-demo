/**
 * Installs the pinned toolchain into the toolchain directory.
 *
 *   node tools/toolchain/install.ts [--system-packages]
 *
 * Safe to run repeatedly: a component that is already installed from the
 * current pin is left alone. Every download is verified before it is used.
 */

import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { availableParallelism, homedir, tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { parseArgs } from 'node:util';
import { describeDigest, digestOfFile, sameDigest } from '../lib/digest.ts';
import type { FileDigest } from '../lib/digest.ts';
import { exec, execOrThrow, succeeded } from '../lib/exec.ts';
import { exists } from '../lib/files.ts';
import { reportsHatariVersion, reportsRgAsmVersion } from './checks.ts';
import { isInstalled, stampFor, stampPath, toolchainPaths, toolchainRoot } from './paths.ts';
import { pins } from './pins.ts';
import type { EmutosPin, HatariPin, NeostPin, RgAsmPin } from './pins.ts';

/** Debian/Ubuntu packages needed to fetch and build the toolchain. */
const systemPackages = [
  'build-essential',
  'ca-certificates',
  'cmake',
  'curl',
  'git',
  'libpng-dev',
  'libreadline-dev',
  'libsdl2-dev',
  'pkg-config',
  'unzip',
  'zlib1g-dev',
] as const;

type Prerequisite = {
  readonly name: string;
  readonly probe: readonly [command: string, ...args: string[]];
};

const prerequisites: readonly Prerequisite[] = [
  { name: 'git', probe: ['git', '--version'] },
  { name: 'cmake', probe: ['cmake', '--version'] },
  { name: 'a C compiler (cc)', probe: ['cc', '--version'] },
  { name: 'make', probe: ['make', '--version'] },
  { name: 'curl', probe: ['curl', '--version'] },
  { name: 'unzip', probe: ['unzip', '-v'] },
  {
    name: 'SDL2, libpng and zlib development files',
    probe: ['pkg-config', '--exists', 'sdl2', 'libpng', 'zlib'],
  },
];

const say = (message: string): void => {
  console.error(`[toolchain] ${message}`);
};

/** Runs apt-get as root: directly, or through sudo if that needs no password. */
const aptGet = (...args: readonly string[]) => {
  const command = ['env', 'DEBIAN_FRONTEND=noninteractive', 'apt-get', ...args];
  return process.getuid?.() === 0
    ? execOrThrow('env', command.slice(1))
    : execOrThrow('sudo', ['-n', ...command]);
};

const installSystemPackages = async (): Promise<void> => {
  say(`installing system packages: ${systemPackages.join(' ')}`);
  await aptGet('update', '-qq');
  await aptGet('install', '-y', '--no-install-recommends', ...systemPackages);
};

const isAvailable = ({ probe: [command, ...args] }: Prerequisite): Promise<boolean> =>
  exec(command, args).then(succeeded, () => false);

const missingPrerequisites = async (): Promise<readonly string[]> => {
  const available = await Promise.all(prerequisites.map(isAvailable));
  return prerequisites.filter((_, index) => available[index] !== true).map(({ name }) => name);
};

const requireDigest = async (path: string, expected: FileDigest, what: string): Promise<void> => {
  const actual = await digestOfFile(path);
  if (!sameDigest(actual, expected)) {
    throw new Error(
      `${what} does not match its pin.\n  expected ${describeDigest(expected)}\n  got      ${describeDigest(actual)}`,
    );
  }
};

/**
 * Optional libraries Hatari would link if the host happens to have them.
 * They are switched off so that every build has the same feature set
 * (Capstone, for one, changes the debugger's disassembly output).
 */
const withoutOptionalLibraries = ['Capstone', 'PortMidi', 'CapsImage', 'Udev', 'X11'].map(
  (name) => `-DCMAKE_DISABLE_FIND_PACKAGE_${name}=ON`,
);

const buildHatari =
  (pin: HatariPin, installDir: string, work: string) =>
  async (dest: string): Promise<void> => {
    const source = join(work, 'hatari-src');
    const build = join(work, 'hatari-build');

    say(`hatari ${pin.version}: fetching ${pin.source.tag} from ${pin.source.url}`);
    await execOrThrow(
      'git',
      [
        '-c',
        'advice.detachedHead=false',
        'clone',
        '--quiet',
        '--depth',
        '1',
        '--branch',
        pin.source.tag,
        pin.source.url,
        source,
      ],
      { cwd: work },
    );
    const head = (await execOrThrow('git', ['-C', source, 'rev-parse', 'HEAD'])).output.trim();
    if (head !== pin.source.commit) {
      throw new Error(
        `Hatari ${pin.source.tag} resolves to commit ${head}, but the pin says ${pin.source.commit}.`,
      );
    }

    say(`hatari ${pin.version}: building`);
    await execOrThrow('cmake', [
      '-S',
      source,
      '-B',
      build,
      '-DCMAKE_BUILD_TYPE=Release',
      `-DCMAKE_INSTALL_PREFIX=${installDir}`,
      // Keeps Hatari from reading a system-wide /etc/hatari.cfg.
      `-DETCDIR=${join(installDir, 'etc')}`,
      ...withoutOptionalLibraries,
    ]);
    const config = await readFile(join(build, 'config.h'), 'utf8');
    if (!/^#define HAVE_LIBPNG 1$/m.test(config)) {
      throw new Error('Hatari was configured without libpng, so it could not save PNG captures.');
    }
    await execOrThrow('cmake', ['--build', build, '--parallel', String(availableParallelism())]);
    await execOrThrow('cmake', ['--install', build, '--prefix', dest]);

    // Hatari prints its version and then exits with status 1, so only the text counts.
    const version = (await exec(join(dest, 'bin', 'hatari'), ['--version'])).output;
    if (!reportsHatariVersion(version, pin.version)) {
      throw new Error(`The Hatari that was built does not report version ${pin.version}.`);
    }
  };

const download = (url: string, to: string): Promise<unknown> =>
  execOrThrow('curl', [
    '--fail',
    '--location',
    '--silent',
    '--show-error',
    '--retry',
    '3',
    '--output',
    to,
    url,
  ]);

const fetchEmutos =
  (pin: EmutosPin, work: string) =>
  async (dest: string): Promise<void> => {
    const archive = join(work, 'emutos.zip');

    say(`emutos ${pin.version}: fetching ${pin.source.url}`);
    await download(pin.source.url, archive);
    await requireDigest(archive, pin.source, 'The EmuTOS archive');
    await execOrThrow('unzip', ['-q', '-j', archive, pin.rom.pathInArchive, '-d', dest]);
    await requireDigest(join(dest, basename(pin.rom.pathInArchive)), pin.rom, 'The EmuTOS ROM');
  };

const fetchRgAsm =
  (pin: RgAsmPin, work: string) =>
  async (dest: string): Promise<void> => {
    const archive = join(work, 'rg-asm.zip');

    say(`rg-asm ${pin.version}: fetching ${pin.source.url}`);
    await download(pin.source.url, archive);
    await requireDigest(archive, pin.source, 'The rg-asm archive');
    // The whole archive is kept: besides the executable it holds the manual
    // and release notes of exactly this version, and the licence texts.
    await execOrThrow('unzip', ['-q', archive, '-d', dest]);
    const binary = join(dest, pin.binary.pathInArchive);
    await requireDigest(binary, pin.binary, 'The rg-asm executable');

    const version = (await execOrThrow(binary, ['--version'])).output;
    if (!reportsRgAsmVersion(version, pin.version)) {
      throw new Error(`The rg-asm that was downloaded does not report version ${pin.version}.`);
    }
  };

const fetchNeost =
  (pin: NeostPin, work: string) =>
  async (dest: string): Promise<void> => {
    const archive = join(work, 'neost.zip');

    say(`neost ${pin.version}: fetching ${pin.source.url}`);
    await download(pin.source.url, archive);
    await requireDigest(archive, pin.source, 'The NeoST archive');
    // unzip fails if a pattern matches nothing, so none of them can go missing.
    const patterns = pin.webFiles.flatMap((name) => (name.includes('.') ? [name] : [`${name}/*`]));
    await execOrThrow('unzip', ['-q', archive, ...patterns, '-d', dest]);
  };

type Outcome = 'already installed' | 'installed';

/**
 * Builds into `<dir>.partial` and renames it into place last, so `dir` either
 * does not exist or is complete and stamped with the pin it came from.
 */
const installComponent = async (
  dir: string,
  pin: unknown,
  build: (dest: string) => Promise<void>,
): Promise<Outcome> => {
  if (await isInstalled(dir, pin)) return 'already installed';
  if (await exists(dir)) {
    throw new Error(
      `${dir} exists but was not installed from the current pin. Remove it and run the installer again.`,
    );
  }
  const partial = `${dir}.partial`;
  await rm(partial, { recursive: true, force: true });
  await mkdir(partial, { recursive: true });
  await build(partial);
  await writeFile(stampPath(partial), stampFor(pin));
  await rename(partial, dir);
  return 'installed';
};

const main = async (): Promise<void> => {
  const { values } = parseArgs({
    options: { 'system-packages': { type: 'boolean', default: false } },
  });
  if (process.platform !== 'linux' || process.arch !== 'x64') {
    throw new Error(
      `This installer supports Linux on x86-64 only; this host is ${process.platform} on ${process.arch}.`,
    );
  }
  if (values['system-packages']) await installSystemPackages();

  const missing = await missingPrerequisites();
  if (missing.length > 0) {
    throw new Error(
      `Missing prerequisites: ${missing.join(', ')}.\n` +
        `On Debian/Ubuntu, run this installer as root with --system-packages, or install:\n` +
        `  apt-get install ${systemPackages.join(' ')}`,
    );
  }

  const paths = toolchainPaths(toolchainRoot(process.env, homedir()), pins);
  await mkdir(paths.root, { recursive: true });
  const work = await mkdtemp(join(tmpdir(), 'st-demo-toolchain-'));
  try {
    // The downloads come first: they take seconds, the Hatari build minutes.
    const rgAsm = await installComponent(paths.rgAsmDir, pins.rgAsm, fetchRgAsm(pins.rgAsm, work));
    say(`rg-asm ${pins.rgAsm.version}: ${rgAsm} (${paths.rgAsmDir})`);

    const emutos = await installComponent(
      paths.emutosDir,
      pins.emutos,
      fetchEmutos(pins.emutos, work),
    );
    say(`emutos ${pins.emutos.version}: ${emutos} (${paths.emutosDir})`);

    const neost = await installComponent(paths.neostDir, pins.neost, fetchNeost(pins.neost, work));
    say(`neost ${pins.neost.version}: ${neost} (${paths.neostDir})`);

    const hatari = await installComponent(
      paths.hatariDir,
      pins.hatari,
      buildHatari(pins.hatari, paths.hatariDir, work),
    );
    say(`hatari ${pins.hatari.version}: ${hatari} (${paths.hatariDir})`);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
};

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
