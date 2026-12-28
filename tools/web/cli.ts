/**
 * Builds the web site that runs the demo in the browser, in build/site.
 *
 *   npm run build:site
 */

import { join } from 'node:path';
import { repoRoot } from '../build/build.ts';
import { buildSite } from './site.ts';

const buildDir = join(repoRoot, 'build');
const siteDir = join(buildDir, 'site');

buildSite({ siteDir, buildDir }).then(
  () => console.log(`site  ${siteDir}`),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  },
);
