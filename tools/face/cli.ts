/**
 * Carves the face, lights it, and keeps what the ST needs of it in assets/face.bin.
 *
 *   npm run sculpt
 *
 * This is not a part of the build, as it takes too long. Whoever changes the sculpture, the light or the way of the flame
 * runs it and commits the result; a test compares the digest in it with the sources.
 */

import { writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { encodeFace, facePath, sourceDigest } from './asset.ts';
import { geometryOf, groupsOf, lightOf } from './light.ts';
import { view } from './way.ts';

type Job = { readonly from: number; readonly to: number; readonly geometry?: Float32Array };

const work = (job: Job): Promise<Float32Array> =>
  new Promise((resolve, reject) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: job });
    worker.once('message', resolve);
    worker.once('error', reject);
  });

/** The lines are dealt out one by one to the processors, as those in the middle take the longest. */
const everywhere = async (geometry?: Float32Array): Promise<Float32Array> => {
  const pieces = 24;
  const jobs = Array.from({ length: pieces }, (_, index) => ({
    from: Math.round((index * view.height) / pieces), to: Math.round(((index + 1) * view.height) / pieces),
    ...(geometry === undefined ? {} : { geometry }),
  }));
  const done: Float32Array[] = [];
  const queue = jobs.entries();
  await Promise.all(Array.from({ length: availableParallelism() }, async () => {
    for (const [index, job] of queue) done[index] = await work(job);
  }));
  const all = new Float32Array(done.reduce((sum, { length }) => sum + length, 0));
  done.reduce((at, part) => (all.set(part, at), at + part.length), 0);
  return all;
};

if (isMainThread) {
  const light = await everywhere(await everywhere());
  const file = encodeFace(groupsOf(light), await sourceDigest());
  await writeFile(facePath, file);
  console.log(`${facePath}: ${file.length} bytes`);
} else {
  const { from, to, geometry } = workerData as Job;
  parentPort?.postMessage(geometry === undefined ? geometryOf(from, to) : lightOf(geometry, from, to));
}
