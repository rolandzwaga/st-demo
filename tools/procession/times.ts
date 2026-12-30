/** When the procession comes, and what happens in it, for the pictures and for the music. Pure. */

/** The bars of the tune, behind the face in the dark. */
export const [processionBar, processionBars] = [93, 15] as const;
export const processionBegins = processionBar * (256 / 3);

/** A step takes half a bar: 3 bars are 256 frames. */
export const stepFrames = 128 / 3;
export const walkedSteps = 14;

/** Frames of the tune from there on. */
export const processionTimes = {
  /** It is prepared by then, and gets bright. */
  appears: 128,
  bright: 200,
  /** They stand. */
  stops: Math.ceil(walkedSteps * stepFrames),
  /** The hoods come up, a picture every so many frames. */
  lifts: 646,
  each: 6,
  /** From here on two planes are for the eyes. The first ones open. */
  watches: 690,
  opens: 716,
  /** The light goes, and is gone. */
  dims: 828,
  dark: 900,
  /** All eyes blink, go out from the back on, and in the end one pair is left. */
  blinks: 935,
  out: 1110,
  last: 1166,
  /** The wall begins to prepare itself. */
  ends: 1188,
} as const;
