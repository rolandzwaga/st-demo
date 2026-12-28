/** What Hatari recorded: taking the sound out of its AVI files, and measuring it. Pure. */

export type Recording = {
  /** Samples per second. */
  readonly rate: number;
  /** The left channel, -32768 to 32767. The ST has only one. */
  readonly samples: Int16Array;
};

type Chunk = { readonly id: string; readonly start: number; readonly end: number };

/**
 * RIFF: an identifier, a length in Intel byte order, the content. Hatari does not pad
 * it to an even length, and fills in the lengths of the outer lists when a recording
 * is stopped. Switching the machine off does not do that: they are 0 then.
 */
const chunksIn = (file: Buffer, from: number, to: number): readonly Chunk[] => {
  const chunks: Chunk[] = [];
  for (let at = from; at + 8 <= to; ) {
    const id = file.toString('latin1', at, at + 4);
    const length = file.readUInt32LE(at + 4);
    const isList = id === 'RIFF' || id === 'LIST';
    const end = isList && length === 0 ? to : at + 8 + length;
    if (isList) chunks.push(...chunksIn(file, at + 12, Math.min(end, to)));
    else chunks.push({ id, start: at + 8, end: Math.min(end, to) });
    at = end;
  }
  return chunks;
};

/** The sound of an AVI file with 16-bit stereo sound in its second stream. */
export const soundOfAvi = (file: Buffer): Recording => {
  const chunks = chunksIn(file, 0, file.length);
  const format = chunks.filter(({ id }) => id === 'strf')[1];
  if (format === undefined) throw new Error('the file has no sound');
  const [coding, channels, rate, bits] = [
    file.readUInt16LE(format.start),
    file.readUInt16LE(format.start + 2),
    file.readUInt32LE(format.start + 4),
    file.readUInt16LE(format.start + 14),
  ];
  if (coding !== 1 || channels !== 2 || bits !== 16) {
    throw new Error(`unexpected sound: coding ${coding}, ${channels} channels, ${bits} bits`);
  }
  const data = Buffer.concat(
    chunks.filter(({ id }) => id === '01wb').map(({ start, end }) => file.subarray(start, end)),
  );
  return {
    rate,
    samples: Int16Array.from({ length: Math.floor(data.length / 4) }, (_, index) =>
      data.readInt16LE(index * 4),
    ),
  };
};

/** The part between two times in seconds. */
export const between = ({ rate, samples }: Recording, from: number, to: number): Recording => ({
  rate,
  samples: samples.subarray(Math.round(from * rate), Math.round(to * rate)),
});

const mean = (values: Int16Array): number =>
  values.reduce((total, value) => total + value, 0) / values.length;

/** Root mean square around the average, in sample units. */
export const loudness = ({ samples }: Recording): number => {
  const middle = mean(samples);
  return Math.sqrt(
    samples.reduce((total, value) => total + (value - middle) ** 2, 0) / samples.length,
  );
};

/** Upward crossings of the average, per second: the frequency, if it is one steady tone. */
export const crossingsPerSecond = ({ rate, samples }: Recording): number => {
  const middle = mean(samples);
  const count = samples.reduce(
    (total, value, index) =>
      index > 0 && (samples[index - 1] ?? 0) < middle && value >= middle ? total + 1 : total,
    0,
  );
  return (count * rate) / samples.length;
};

/** The recording as a WAV file, in mono. */
export const toWav = ({ rate, samples }: Recording): Buffer => {
  const header = Buffer.alloc(44);
  const bytes = samples.length * 2;
  header.write('RIFF', 0, 'latin1');
  header.writeUInt32LE(36 + bytes, 4);
  header.write('WAVEfmt ', 8, 'latin1');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'latin1');
  header.writeUInt32LE(bytes, 40);
  return Buffer.concat([
    header,
    Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength),
  ]);
};
