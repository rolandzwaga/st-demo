/**
 * Decides how the assembler is invoked. Pure: it only builds the command line.
 *
 * Nothing in this project calls rg-asm any other way. Its defaults suit
 * porting old sources, not writing cycle-counted code for one machine: left
 * alone it rewrites instructions into shorter ones, and merely warns about an
 * instruction the 68000 does not have. The fixed options turn both around.
 */

export type OutputKind = 'program' | 'raw';

export type AssemblySpec = {
  /** The top-level source file. Further sources come in through `include`. */
  readonly source: string;
  readonly output: string;
  /** `program`: a GEMDOS executable the ROM can load. `raw`: the bare bytes, as a boot sector needs. */
  readonly kind: OutputKind;
  /** Refuse every absolute address reference, for code that must run wherever it is loaded. */
  readonly positionIndependent?: boolean;
  /** Directories searched by `include` and `incbin`. */
  readonly includeDirs?: readonly string[];
  /** Assembly-time constants, each `NAME` or `NAME=VALUE`. */
  readonly defines?: readonly string[];
  /** Write the listing, with the 68000 cycle count of every instruction, to this file. */
  readonly listing?: string;
  /** Put every label into the program's symbol table, where the Hatari debugger finds it. */
  readonly debugSymbols?: boolean;
};

export type AssemblyPlan = {
  readonly command: string;
  readonly args: readonly string[];
};

/** Used for every build, whatever is being assembled. */
export const fixedOptions: readonly string[] = [
  // The STFM's CPU.
  '--cpu=68000',
  // One syntax for the whole repository, without the extras of other dialects.
  '--dialect=vasm',
  '--strict-dialect',
  // Emit the instruction that was written. Its size and duration are part of
  // a cycle-counted program, so the assembler must not pick another one.
  '--no-opt-size',
  '--no-opt-reorder',
  // Whatever rg-asm would only warn about is an error: an instruction of a
  // later CPU, a short branch quietly widened to a long one, an undeclared symbol.
  '--warn-level=strict',
  '-Werror',
  '--banner=none',
];

const definePattern = /^[A-Za-z_][A-Za-z0-9_]*(=.+)?$/;

const looksLikeOption = (path: string): boolean => path.startsWith('-');

/** Why a spec cannot be assembled. Empty when it can. */
export const specProblems = (spec: AssemblySpec): readonly string[] => {
  const paths = [
    spec.source,
    spec.output,
    ...(spec.includeDirs ?? []),
    ...(spec.listing === undefined ? [] : [spec.listing]),
  ];
  return [
    // rg-asm picks a CPU from some file suffixes and reads a few bare words as commands.
    ...(spec.source.endsWith('.s') ? [] : [`source must be a .s file: ${spec.source}`]),
    ...(spec.output === '' ? ['an output file is required'] : []),
    ...(spec.output === spec.source ? ['output would overwrite the source'] : []),
    ...paths.filter(looksLikeOption).map((path) => `path must not start with "-": ${path}`),
    ...(spec.defines ?? [])
      .filter((define) => !definePattern.test(define))
      .map((define) => `not a NAME or NAME=VALUE definition: ${define}`),
    ...(spec.debugSymbols === true && spec.kind === 'raw'
      ? ['a raw binary has no symbol table to put debug symbols in']
      : []),
  ];
};

export const planAssembly = (spec: AssemblySpec, assembler: string): AssemblyPlan => ({
  command: assembler,
  args: [
    ...fixedOptions,
    ...(spec.kind === 'raw' ? ['--raw'] : []),
    ...(spec.positionIndependent === true ? ['--pic'] : []),
    ...(spec.debugSymbols === true ? ['--sym-locals'] : []),
    ...(spec.includeDirs ?? []).flatMap((dir) => ['-I', dir]),
    ...(spec.defines ?? []).flatMap((define) => ['-D', define]),
    ...(spec.listing === undefined ? [] : [`--listing=${spec.listing}`]),
    '-o',
    spec.output,
    spec.source,
  ],
});
