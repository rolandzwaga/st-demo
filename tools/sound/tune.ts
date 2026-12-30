/**
 * Music as the demo plays it: the sound chip's registers, worked out for every
 * frame (docs/sound.md, src/engine/music.s). Pure.
 */

export const framesPerSecond = 50;

/** The YM2149's clock in the ST. (Research notes, section 9.1.) */
export const chipClock = 2_000_000;

/** What the chip is told in one frame. */
export type SoundFrame = {
  /** Registers 0 to 12. Of register 7 only the six mixer bits. */
  readonly registers: readonly number[];
  /** Register 13. Writing it restarts the envelope, so it is there only when that is wanted. */
  readonly shape?: number;
  /**
   * What voices A and B play instead of tones, one sample per line: from where on the tape
   * (tools/sound/tapes.ts), and how far the bass is open, 0 to 15, for effects that follow it.
   * Backwards only between two effects, and then `from` is behind the first sample.
   */
  readonly samples?: { readonly from: number; readonly wobble: number; readonly isBackwards?: boolean };
};

export type Tune = {
  readonly frames: readonly SoundFrame[];
  /** The frame to go on with after the last one. */
  readonly loop: number;
  /** Frames on which a beat falls, for effects that move to the music. */
  readonly beats: readonly number[];
};

/** Bits each register has. */
const registerBits = [8, 4, 8, 4, 8, 4, 5, 6, 5, 5, 5, 8, 8] as const;
const shapeBits = 4;

const headerBytes = 8;
const recordBytes = 16;
const longestCount = 255;

/** The value of a tone's period registers for a frequency in Hz. */
export const tonePeriod = (frequency: number): number => {
  const period = Math.round(chipClock / (16 * frequency));
  if (period < 1 || period > 4095) throw new Error(`${frequency} Hz is out of the chip's range`);
  return period;
};

const fits = (value: number, bits: number): boolean =>
  Number.isInteger(value) && value >= 0 && value < 1 << bits;

const checkFrame = ({ registers, shape, samples }: SoundFrame, index: number): void => {
  if (registers.length !== registerBits.length) {
    throw new Error(`frame ${index} has ${registers.length} registers, not ${registerBits.length}`);
  }
  registerBits.forEach((bits, register) => {
    const value = registers[register] ?? -1;
    if (!fits(value, bits)) throw new Error(`frame ${index}: ${value} in register ${register}`);
  });
  if (samples !== undefined) {
    if (!fits(samples.from, 16) || !fits(samples.wobble, 4)) {
      throw new Error(`frame ${index}: samples from ${samples.from}, wobble ${samples.wobble}`);
    }
    if (((registers[7] ?? 0) & 0b011011) !== 0b011011) {
      throw new Error(`frame ${index}: samples need voices A and B without tone and noise`);
    }
  }
  if (shape !== undefined && !fits(shape, shapeBits)) {
    throw new Error(`frame ${index}: envelope shape ${shape}`);
  }
};

/** Frames since the latest beat, for every frame; before the first beat, the largest count. */
const sinceBeat = (length: number, beats: readonly number[]): readonly number[] => {
  const onBeat = new Set(beats);
  return Array.from({ length }).reduce<readonly number[]>(
    (counts, _, frame) => [
      ...counts,
      onBeat.has(frame) ? 0 : Math.min((counts.at(-1) ?? longestCount) + 1, longestCount),
    ],
    [],
  );
};

const long = (value: number): readonly number[] => [
  (value >>> 24) & 0xff,
  (value >>> 16) & 0xff,
  (value >>> 8) & 0xff,
  value & 0xff,
];

/** The bit of the mixer's value that tells music_expand that a frame has samples. */
const sampledBit = 0x40;

/**
 * The registers as they are in the record. A frame with samples uses no tone of voices A and B, so
 * what it needs is in their periods: the place on the tape in registers 0 and 1, whether it goes
 * backwards in 2, the wobble in 3.
 */
const heldRegisters = ({ registers, samples }: SoundFrame): readonly number[] =>
  samples === undefined
    ? registers
    : registers.map((value, register) => {
        if (register === 0) return samples.from >> 8;
        if (register === 1) return samples.from & 0xff;
        if (register === 2) return samples.isBackwards === true ? 1 : 0;
        if (register === 3) return samples.wobble;
        return register === 7 ? value | sampledBit : value;
      });

/** The bytes that music_expand takes. */
export const encodeTune = ({ frames, loop, beats }: Tune): Buffer => {
  if (frames.length === 0) throw new Error('a tune needs at least one frame');
  if (!Number.isInteger(loop) || loop < 0 || loop >= frames.length) {
    throw new Error(`the tune cannot go on with frame ${loop} of ${frames.length}`);
  }
  frames.forEach(checkFrame);
  const counts = sinceBeat(frames.length, beats);
  return Buffer.from([
    ...long(frames.length),
    ...long(loop),
    ...frames.flatMap((frame, index) => [
      ...heldRegisters(frame),
      ...(frame.shape === undefined ? [12, frame.registers[12] ?? 0] : [13, frame.shape]),
      counts[index] ?? longestCount,
    ]),
  ]);
};

export const tuneBytes = (frames: number): number => headerBytes + frames * recordBytes;
