/**
 * Draws the procession, and keeps the pictures in assets/procession.bin.
 *
 *   npm run sculpt:procession
 *
 * This is not a part of the build, as it takes too long. Whoever changes scene.ts or ink.ts runs it and commits the result; a
 * test compares the digest in it with the sources.
 */

import { writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { encodeProcession, processionPath, sourceDigest } from './asset.ts';
import { inked } from './ink.ts';
import { eyesOf, half, mirrored, poseOf, raises, renderLines, steps, view } from './scene.ts';
import type { Eyes, Pose } from './scene.ts';

type Job = { readonly pose: Pose; readonly from: number; readonly to: number };
const bands = 6;

const work = (job: Job): Promise<Float32Array> =>
  new Promise((resolve, reject) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: job });
    worker.once('message', resolve);
    worker.once('error', reject);
  });

const allOf = async (poses: readonly Pose[]): Promise<readonly Float32Array[]> => {
  const jobs = poses.flatMap((pose) => Array.from({ length: bands }, (_, band) => ({
    pose, from: (band * view.height) / bands, to: ((band + 1) * view.height) / bands,
  })));
  const done: Float32Array[] = [];
  const queue = jobs.entries();
  await Promise.all(Array.from({ length: availableParallelism() }, async () => {
    for (const [index, job] of queue) done[index] = await work(job);
  }));
  const size = half * (view.height / bands) * 2;
  return poses.map((_, index) => {
    const all = new Float32Array(size * bands);
    done.slice(index * bands, (index + 1) * bands).forEach((part, band) => all.set(part, band * size));
    return all;
  });
};

if (isMainThread) {
  // Of the pictures of a step the left half of each; of the others both halves.
  const walking = Array.from({ length: steps }, (_, picture) => poseOf(picture));
  const standing = Array.from({ length: raises }, (_, picture) => poseOf(steps + picture));
  const lights = await allOf([...walking, ...standing, ...standing.map(mirrored)]);
  const light = (index: number): Float32Array => lights[index] ?? new Float32Array();
  const first = inked(light(0), light(steps / 2), undefined);
  const pictures = [
    ...Array.from({ length: steps / 2 }, (_, picture) => inked(light(picture), light(picture + steps / 2), first)),
    ...standing.map((_, picture) => inked(light(steps + picture), light(steps + raises + picture), first)),
  ];
  const last = poseOf(steps + raises - 1);
  const depth = (index: number) => (x: number, y: number): number => light(index)[(y * half + x) * 2 + 1] ?? 0;
  const turned = ({ row, column, seen }: Eyes): Eyes =>
    ({ row, column: -1 - column, seen: seen.map((eye) => ({ ...eye, x: view.width - eye.x })) });
  const eyes = [...eyesOf(last, depth(steps + raises - 1)), ...eyesOf(mirrored(last), depth(steps + 2 * raises - 1)).map(turned)];
  const file = encodeProcession({ eyes, pictures }, await sourceDigest());
  await writeFile(processionPath, file);
  console.log(`${processionPath}: ${file.length} bytes, ${eyes.length} pairs of eyes`);
} else {
  const { pose, from, to } = workerData as Job;
  parentPort?.postMessage(renderLines(pose, from, to));
}
