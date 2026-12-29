/** Reads the assembler's listing. Pure. */

export type ListingLine = {
  /** Undefined for lines that produce no bytes, such as labels on their own. */
  readonly address?: number;
  /** Nominal 68000 cycles; undefined for data. */
  readonly cycles?: number;
  readonly source: string;
};

/**
 * Where the source text starts: address, cycles, pairing and opcodes come before it. The column
 * of the opcodes is as wide as the longest of them, so the heading has to say.
 */
const sourceColumnOf = (lines: readonly string[]): number => {
  const column = lines.find((line) => line.startsWith('  addr'))?.indexOf('source') ?? -1;
  if (column < 0) throw new Error('This is not a listing of the assembler: it has no heading.');
  return column;
};

export const parseListing = (text: string): readonly ListingLine[] => {
  const lines = text.split('\n');
  const sourceColumn = sourceColumnOf(lines);
  return lines
    .filter((line) => line.length > sourceColumn && !line.startsWith('  ─') && !line.startsWith('  addr'))
    .map((line) => {
      const [, address, cycles] = /^ {2}([0-9A-F]{8})(?: +(\d+) )?/.exec(line) ?? [];
      return {
        source: line.slice(sourceColumn).trim(),
        ...(address === undefined ? {} : { address: Number.parseInt(address, 16) }),
        ...(cycles === undefined ? {} : { cycles: Number(cycles) }),
      };
    });
};
