/** Reads the assembler's listing. Pure. */

export type ListingLine = {
  /** Undefined for lines that produce no bytes, such as labels on their own. */
  readonly address?: number;
  /** Nominal 68000 cycles; undefined for data. */
  readonly cycles?: number;
  readonly source: string;
};

/** Where the source text starts: address, cycles, pairing and opcodes come before it. */
const sourceColumn = 50;

export const parseListing = (text: string): readonly ListingLine[] =>
  text
    .split('\n')
    .filter((line) => line.length > sourceColumn && !line.startsWith('  ─') && !line.startsWith('  addr'))
    .map((line) => {
      const [, address, cycles] = /^ {2}([0-9A-F]{8})(?: +(\d+) )?/.exec(line) ?? [];
      return {
        source: line.slice(sourceColumn).trim(),
        ...(address === undefined ? {} : { address: Number.parseInt(address, 16) }),
        ...(cycles === undefined ? {} : { cycles: Number(cycles) }),
      };
    });
