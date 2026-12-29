/** The data of src/engine/fade.s: colours at 6 degrees of darkness. Pure. */

/** Level 7 is the colour itself, 0 would be black. So the brightest component, 7, loses 1 per level. */
export const fullLevel = 7;
/** Frames at each level. */
export const framesPerLevel = 3;

const component = (value: number, level: number): number => Math.round((value * level) / fullLevel);

/** An ST colour, $0RGB, at this level. */
export const faded = (colour: number, level: number): number =>
  [8, 4, 0].reduce((word, shift) => word | (component((colour >> shift) & 7, level) << shift), 0);

/** The level in a frame of an effect, from 0, that has `left` frames to go, this one included. */
export const levelAt = (frame: number, left: number): number =>
  Math.min(fullLevel, 1 + Math.floor(Math.min(frame, left - 1) / framesPerLevel));

/** For levels 1 to 6, the lower byte of every colour: green and blue. The first 8 serve for red. */
export const fadeTable = (): Buffer =>
  Buffer.from(
    Array.from({ length: (fullLevel - 1) * 128 }, (_, index) => faded(index & 0x77, Math.floor(index / 128) + 1)),
  );
