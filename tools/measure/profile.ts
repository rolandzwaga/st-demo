/** Reads the table Hatari's CPU profiler prints. Pure. */

export type ProfileLine = {
  readonly address: number;
  /** How often the instruction ran. */
  readonly count: number;
  /** Cycles it took in all those times together. */
  readonly cycles: number;
};

export const parseProfile = (log: string): readonly ProfileLine[] =>
  [...log.matchAll(/^([0-9a-f]{8}) .*% \((\d+), (\d+), \d+, \d+\)$/gm)].map(
    ([, address = '', count = '', cycles = '']) => ({
      address: Number.parseInt(address, 16),
      count: Number(count),
      cycles: Number(cycles),
    }),
  );
