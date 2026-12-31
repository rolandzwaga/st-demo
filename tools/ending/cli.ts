/**
 * Draws the pictures of the last part, and keeps them in assets/ending.bin.
 *
 *   npm run sculpt:ending
 *
 * This is not a part of the build, as it takes too long. Whoever changes scene.ts or shapes.ts runs it and commits the result; a
 * test compares the digest in it with the sources.
 */

import { writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { encodeEnding, endingPath, jobs, sourceDigest } from './asset.ts';

const work = (job: number): Promise<Uint8Array> =>
  new Promise((resolve, reject) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: job });
    worker.once('message', resolve);
    worker.once('error', reject);
  });

if (isMainThread) {
  const done: Uint8Array[] = [];
  const queue = jobs.keys();
  await Promise.all(Array.from({ length: availableParallelism() }, async () => {
    for (const job of queue) done[job] = await work(job);
  }));
  const file = encodeEnding(done, await sourceDigest());
  await writeFile(endingPath, file);
  console.log(`${endingPath}: ${file.length} bytes`);
} else {
  parentPort?.postMessage(jobs[workerData as number]?.draw().pixels);
}
