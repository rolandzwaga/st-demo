/**
 * Builds the bootable floppy image, build/demo.st, and its manifest.
 *
 *   npm run build
 */

import { join } from 'node:path';
import { build, repoRoot } from './build.ts';

build({ outDir: join(repoRoot, 'build') }).then(
  ({ report }) => console.log(report.join('\n')),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  },
);
