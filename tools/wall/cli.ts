/**
 * Stretches the skin of the wall, lights it, and keeps what the ST needs of it in assets/wall.bin.
 *
 *   npm run sculpt:wall
 *
 * This is not a part of the build, as it takes too long. Whoever changes skin.ts runs it and commits the result; a test
 * compares the digest in it with the sources.
 */

import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { groupsOf } from '../face/light.ts';
import type { Grouped } from '../face/light.ts';
import { actNames, encodeWall, sourceDigest, wallPath } from './asset.ts';
import { lightOfAct } from './skin.ts';
import type { Act } from './skin.ts';

const work = (act: Act): Promise<Grouped> =>
  new Promise((resolve, reject) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: act });
    worker.once('message', resolve);
    worker.once('error', reject);
  });

if (isMainThread) {
  const file = encodeWall(await Promise.all(actNames.map(work)), await sourceDigest());
  await writeFile(wallPath, file);
  console.log(`${wallPath}: ${file.length} bytes`);
} else {
  parentPort?.postMessage(groupsOf(lightOfAct(workerData as Act)));
}
