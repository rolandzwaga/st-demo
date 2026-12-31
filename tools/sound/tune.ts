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

/** Effects follow a beat for this many frames. */
export const longestGlow = 7;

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

/** Frames since the latest beat, for every frame, as far as effects follow it; before the first beat as well. */
const sinceBeat = (length: number, beats: readonly number[]): readonly number[] => {
  const onBeat = new Set(beats);
  return Array.from({ length }).reduce<readonly number[]>(
    (counts, _, frame) => [
      ...counts,
      onBeat.has(frame) ? 0 : Math.min((counts.at(-1) ?? longestGlow) + 1, longestGlow),
    ],
    [],
  );
};

/** A register and its value, as they go to the chip. */
type Pair = readonly [register: number, value: number];

/**
 * What the chip gets in a frame, but for registers 0 and 1, in four groups. They are put together so that each
 * has as few different contents as possible: 256 is the most. The player (src/engine/music.s) counts on how long they are, on
 * registers 2, 3, 7 and 8 where they are, and the envelope starts when its other registers are set.
 *
 * A frame with samples uses no tone of voices A and B, so what it needs is in their registers: whether it
 * goes backwards in 2, the wobble in 3. Its volumes belong to the samples. A register once more is no harm.
 */
const groupsOf = ({ registers, shape, samples }: SoundFrame): readonly (readonly Pair[])[] => {
  const own = (register: number): Pair => [register, registers[register] ?? 0];
  const volume = (register: number, instead: number): Pair => own(samples === undefined ? register : instead);
  return [
    samples === undefined ? [own(2), own(3)] : [[2, samples.isBackwards === true ? 1 : 0], [3, samples.wobble]],
    [volume(9, 10), own(10)],
    [own(11), own(7), volume(8, 12), own(12)],
    [own(4), own(5), own(6), shape === undefined ? own(6) : [13, shape]],
  ];
};

/** What is different, in the order in which it comes, and for everything which of them it is. */
const numbered = (all: readonly Buffer[]): { readonly different: readonly Buffer[]; readonly order: readonly number[] } => {
  const keys = all.map((one) => one.toString('hex'));
  const numbers = new Map([...new Set(keys)].map((key, number) => [key, number]));
  return {
    different: [...numbers.keys()].map((key) => Buffer.from(key, 'hex')),
    order: keys.map((key) => numbers.get(key) ?? 0),
  };
};

const mostFrames = 0x4000 - 1;
const mostSounds = 0x1000;
const mostInGroup = 0x100;

const headerBytes = 24;

/** The tune as the ST plays it: docs/sound.md. */
export const encodeTune = ({ frames, loop, beats }: Tune): Buffer => {
  if (frames.length === 0) throw new Error('a tune needs at least one frame');
  if (frames.length > mostFrames) throw new Error(`${frames.length} frames are too many`);
  if (loop !== 0) throw new Error(`the player goes on with frame 0, not ${loop}`);
  frames.forEach(checkFrame);

  const contents = frames.map(groupsOf);
  const groups = (contents[0] ?? []).map((_, group) => numbered(contents.map((all) => Buffer.from((all[group] ?? []).flat()))));
  groups.forEach(({ different }, group) => {
    if (different.length > mostInGroup) throw new Error(`group ${group} has ${different.length} different contents`);
  });
  const sounds = numbered(frames.map((_, frame) => Buffer.from(groups.map(({ order }) => order[frame] ?? 0))));
  if (sounds.different.length > mostSounds) throw new Error(`${sounds.different.length} different sounds`);

  const counts = sinceBeat(frames.length, beats);
  const table = Buffer.alloc(frames.length * 4);
  frames.forEach(({ registers, samples }, frame) => {
    // The beat of the frame before, as the player reads this one when that is with the chip.
    table.writeUInt16BE(((counts.at(frame - 1) ?? 0) << 13) | ((sounds.order[frame] ?? 0) << 1), frame * 4);
    table.writeUInt16BE(samples?.from ?? ((registers[0] ?? 0) << 8) | (registers[1] ?? 0), frame * 4 + 2);
  });

  const parts = [table, Buffer.concat(sounds.different), ...groups.map(({ different }) => Buffer.concat(different))];
  const header = Buffer.alloc(headerBytes);
  header.writeUInt16BE(0x10000 - table.length, 0);
  header.writeUInt16BE(groups[2]?.different.length ?? 0, 2);
  parts.slice(1).forEach((_, part) =>
    header.writeUInt32BE(headerBytes + parts.slice(0, part + 1).reduce((sum, { length }) => sum + length, 0), 4 + part * 4));
  return Buffer.concat([header, ...parts]);
};

/** The parts of an encoded tune that pack better as differences: the frames and the sounds, two words each. */
export const tuneTables = (tune: Buffer): readonly { readonly at: number; readonly length: number }[] => {
  const [sounds, groups] = [tune.readUInt32BE(4), tune.readUInt32BE(8)];
  return [{ at: headerBytes, length: sounds - headerBytes }, { at: sounds, length: groups - sounds }];
};

/**
 * An encoded tune the way it packs best: behind the header first the first byte of every four, then all the second ones, and
 * so on, and each as the difference from the one before it. src/effects/lake.s has the way back.
 */
export const tuneColumns = (tune: Buffer): Buffer => {
  const body = tune.subarray(headerBytes);
  const columns = [0, 1, 2, 3].flatMap((column) => [...body].filter((_, index) => index % 4 === column));
  return Buffer.concat([tune.subarray(0, headerBytes), Buffer.from(columns.map((value, index) => (value - (columns[index - 1] ?? 0)) & 0xff))]);
};
