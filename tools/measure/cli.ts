/**
 * Measures what a routine costs on the emulated STFM.
 *
 *   npm run measure -- <routine> <source.s>... [--setup <instruction>]...
 *                      [--calls <n>] [--handler]
 */

import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { repoRoot } from '../build/build.ts';
import { measure } from './measure.ts';
import { report } from './plan.ts';

const usage = `Usage: npm run measure -- <routine> <source.s>... [options]

  <routine>                the label to call
  <source.s>...            the file it is in, and any files it needs
  --setup <instruction>    run this before every call, uncounted (repeatable)
  --calls <n>              how often to call it (default: 100)
  --handler                it is an interrupt handler and ends in rte

Example: npm run measure -- palette_fill src/engine/palette.s --setup 'move.w #\$700,d0'
`;

const main = async (): Promise<void> => {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      setup: { type: 'string', multiple: true, default: [] },
      calls: { type: 'string', default: '100' },
      handler: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  const [routine, ...sources] = positionals;
  if (values.help || routine === undefined || sources.length === 0) {
    console.log(usage);
    if (!values.help) process.exitCode = 2;
    return;
  }
  const measurement = await measure({
    routine,
    sources,
    setup: values.setup,
    calls: Number(values.calls),
    handler: values.handler,
    outDir: join(repoRoot, 'build', 'measure'),
  });
  report(routine, measurement).forEach((line) => console.log(line));
};

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
