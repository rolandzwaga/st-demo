/** Reads what the emulator's debugger printed. Pure. */

/** The values of memory evaluations, `e ($address).size`, in the order they were asked for. */
export const debuggerValues = (log: string): readonly number[] =>
  [...log.matchAll(/^ {2}value at \(\$[0-9a-f]+\)\.[bwl] = \$([0-9a-f]+)$/gm)].map((match) =>
    Number.parseInt(match[1] ?? '', 16),
  );
