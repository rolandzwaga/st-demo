/**
 * Moments for the frames of a run to be counted from (`after` in tools/hatari/plan.ts). How long
 * the ROM takes to start, and to read the disk, differs between ROMs and a little between boots.
 * From these moments on it no longer matters.
 */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { labelAddresses } from '../../tools/build/memory.ts';
import { parseListing } from '../../tools/measure/listing.ts';

/** The labels of the payload that was built into this directory, or of the part that unpacks it. */
export const labelsOf = async (
  outDir: string,
  listing: 'payload.lst' | 'packed.lst' = 'payload.lst',
): Promise<ReadonlyMap<string, number>> =>
  labelAddresses(parseListing(await readFile(join(outDir, listing), 'utf8')));

/** When the CPU first comes to this label. */
export const reaching = (labels: ReadonlyMap<string, number>, label: string): string => {
  const address = labels.get(label);
  if (address === undefined) throw new Error(`no label ${label}`);
  return `pc = $${address.toString(16)}`;
};

/**
 * When the payload takes the interrupts: all is loaded, and the drive has stopped. From here
 * on the ROM has no part in what happens, and every boot is the same, frame by frame.
 */
export const takeover = async (outDir: string): Promise<string> =>
  reaching(await labelsOf(outDir), 'interrupts_take');
