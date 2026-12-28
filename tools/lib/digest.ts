import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

export type FileDigest = {
  readonly sha256: string;
  readonly bytes: number;
};

export const digestOf = (data: Uint8Array): FileDigest => ({
  sha256: createHash('sha256').update(data).digest('hex'),
  bytes: data.byteLength,
});

export const digestOfFile = async (path: string): Promise<FileDigest> =>
  digestOf(await readFile(path));

export const sameDigest = (a: FileDigest, b: FileDigest): boolean =>
  a.sha256 === b.sha256 && a.bytes === b.bytes;

export const describeDigest = (digest: FileDigest): string =>
  `sha256 ${digest.sha256} (${digest.bytes} bytes)`;
