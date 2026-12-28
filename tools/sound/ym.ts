/**
 * Reads recordings of the sound chip in the formats YM3! and YM3b (Leonard of
 * Oxygene's description). All values of register 0 come first, then those of
 * register 1, and so on, up to 13. Pure.
 */

import type { SoundFrame, Tune } from './tune.ts';

const registerCount = 14;
const usedBits = [0xff, 0x0f, 0xff, 0x0f, 0xff, 0x0f, 0x1f, 0x3f, 0x1f, 0x1f, 0x1f, 0xff, 0xff];

/** Register 13 was not written in that frame. */
const noShape = 0xff;

export type YmOptions = {
  /** Frames between two beats; the format does not know. */
  readonly beatFrames?: number;
};

export const readYm = (file: Buffer, options: YmOptions = {}): Tune => {
  const format = file.toString('latin1', 0, 4);
  if (format !== 'YM3!' && format !== 'YM3b') {
    const packed = file.toString('latin1', 2, 5) === '-lh';
    throw new Error(
      packed ? 'this YM file is packed: unpack it with an LHA tool first' : 'not a YM3 file',
    );
  }
  const loops = format === 'YM3b';
  const data = file.subarray(4, loops ? file.length - 4 : file.length);
  const length = data.length / registerCount;
  if (!Number.isInteger(length) || length === 0) {
    throw new Error(`${data.length} bytes are not a whole number of frames`);
  }
  const frames = Array.from({ length }, (_, frame): SoundFrame => {
    const shape = data[(registerCount - 1) * length + frame] ?? noShape;
    return {
      registers: usedBits.map((bits, register) => (data[register * length + frame] ?? 0) & bits),
      ...(shape === noShape ? {} : { shape: shape & 0x0f }),
    };
  });
  const { beatFrames } = options;
  return {
    frames,
    loop: loops ? file.readUInt32BE(file.length - 4) : 0,
    beats:
      beatFrames === undefined
        ? []
        : Array.from({ length: Math.ceil(length / beatFrames) }, (_, beat) => beat * beatFrames),
  };
};
