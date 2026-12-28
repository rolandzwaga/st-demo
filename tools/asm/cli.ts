/**
 * Assembles one 68000 source file with the pinned assembler.
 *
 *   npm run asm -- <source.s> -o <output> [--raw] [--pic]
 *                  [-I <dir>]... [-D <NAME[=VALUE]>]...
 *                  [--listing <file>] [--symbols]
 *
 * Without --raw the output is a GEMDOS program. The options that decide what
 * the assembler accepts and emits are fixed: see tools/asm/plan.ts.
 */

import { parseArgs } from 'node:util';
import { assemble } from './assemble.ts';
import type { AssemblySpec } from './plan.ts';

const usage = `Usage: npm run asm -- <source.s> -o <output> [options]

  -o, --output <file>       where to write the result (required)
      --raw                 bare bytes instead of a GEMDOS program
      --pic                 refuse absolute address references
  -I, --include <dir>       search directory for include and incbin (repeatable)
  -D, --define <NAME[=V]>   assembly-time constant (repeatable)
      --listing <file>      write the listing with cycle counts
      --symbols             put every label in the program's symbol table
`;

const main = async (): Promise<void> => {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      output: { type: 'string', short: 'o' },
      raw: { type: 'boolean', default: false },
      pic: { type: 'boolean', default: false },
      include: { type: 'string', short: 'I', multiple: true, default: [] },
      define: { type: 'string', short: 'D', multiple: true, default: [] },
      listing: { type: 'string' },
      symbols: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  const [source, ...extra] = positionals;
  if (values.help || source === undefined || extra.length > 0 || values.output === undefined) {
    console.log(usage);
    if (!values.help) process.exitCode = 2;
    return;
  }

  const spec: AssemblySpec = {
    source,
    output: values.output,
    kind: values.raw ? 'raw' : 'program',
    positionIndependent: values.pic,
    includeDirs: values.include,
    defines: values.define,
    debugSymbols: values.symbols,
    ...(values.listing === undefined ? {} : { listing: values.listing }),
  };
  const result = await assemble(spec);
  if (result.messages.trim() !== '') console.log(result.messages.trimEnd());
  if (!result.ok) process.exitCode = 1;
};

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
