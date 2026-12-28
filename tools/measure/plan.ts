/**
 * Measuring a routine: the program that runs it, and what the emulator's
 * profile of that program says about it. Pure.
 */

import type { ListingLine } from './listing.ts';
import type { ProfileLine } from './profile.ts';

export type HarnessSpec = {
  /** The label to measure. */
  readonly routine: string;
  /** Absolute paths of the sources that define it and whatever it needs. */
  readonly sources: readonly string[];
  /** Instructions to run before every call, such as loading its parameters. */
  readonly setup: readonly string[];
  readonly calls: number;
  /** An interrupt handler: entered with an exception frame, ends in `rte`. */
  readonly handler: boolean;
  /** Frame on the ROM's counter at which the calls start. */
  readonly startFrame: number;
};

export const maxCalls = 32_768;

export const harnessProblems = ({ routine, calls, setup }: HarnessSpec): readonly string[] => [
  ...(/^[A-Za-z_][\w$]*$/.test(routine) ? [] : [`"${routine}" is not a global label`]),
  ...(Number.isInteger(calls) && calls >= 1 && calls <= maxCalls
    ? []
    : [`calls must be a whole number from 1 to ${maxCalls}`]),
  ...(setup.some((line) => line.includes('\n')) ? ['a setup instruction spans several lines'] : []),
];

/** Marks the end of the harness; everything after it is the measured code. */
const endLabel = 'measure_harness_end';
const doneLabel = 'measure_done';

/**
 * The calls run with interrupts off, so that nothing else is counted. Until
 * then the frames are counted without the ROM, whose interrupt handlers would
 * otherwise be in the profile. The call counter is on the stack: a routine and
 * its setup may use every register.
 */
export const harnessSource = (spec: HarnessSpec, supportSources: readonly string[]): string => {
  const call = spec.handler
    ? ['        pea     measure_return', '        move.w  sr,-(sp)', `        jmp     ${spec.routine}`]
    : [`        jsr     ${spec.routine}`];
  const includes = [...new Set([...supportSources, ...spec.sources])];
  return [
    '        include "atari.i"',
    '        org     LOAD_ADDRESS',
    '        bra.w   measure_main',
    '        include "crash_record.s"',
    'measure_main:',
    '        lea     measure_stack,sp',
    '        bsr.w   exceptions_install',
    '        move.w  #$2700,sr',
    '        move.b  #0,mfp_mask_a.w',
    '        move.b  #0,mfp_mask_b.w',
    '        move.l  #measure_vbl,vbl_vector.w',
    '        move.w  #$2300,sr',
    `.wait:  cmpi.l  #${spec.startFrame},_frclock.w`,
    '        blt.s   .wait',
    '        move.w  #$2700,sr',
    `        move.w  #${spec.calls - 1},-(sp)`,
    'measure_loop:',
    ...spec.setup.map((line) => `        ${line}`),
    ...call,
    'measure_return:',
    '        subq.w  #1,(sp)',
    '        bpl.w   measure_loop',
    `        move.w  #1,${doneLabel}`,
    'measure_stay:',
    '        bra.s   measure_stay',
    'measure_vbl:',
    '        addq.l  #1,_frclock.w',
    '        rte',
    `${doneLabel}:`,
    '        dc.w    0',
    '        ds.b    1024',
    'measure_stack:',
    `${endLabel}:`,
    ...includes.map((path) => `        include "${path}"`),
    '',
  ].join('\n');
};

export type HarnessAddresses = { readonly done: number; readonly end: number };

export const harnessAddresses = (listing: readonly ListingLine[]): HarnessAddresses => {
  const addressAfter = (label: string): number => {
    const at = listing.findIndex(({ source }) => source.startsWith(`${label}:`));
    const next = at < 0 ? undefined : listing.slice(at).find((line) => line.address !== undefined);
    if (next?.address === undefined) throw new Error(`the listing does not show ${label}`);
    return next.address;
  };
  return { done: addressAfter(doneLabel), end: addressAfter(endLabel) };
};

export type MeasuredLine = {
  readonly address: number;
  /** As written in the source; undefined for code that is not in the listing, such as the ROM's. */
  readonly source?: string;
  readonly timesPerCall: number;
  /** Average cycles each time. */
  readonly cycles: number;
  readonly nominal?: number;
};

export type Measurement = {
  readonly calls: number;
  /** Up to and including the `rts` or `rte`, without the call itself. */
  readonly cyclesPerCall: number;
  /** The sum of the listing's figures; undefined if the listing lacks one. */
  readonly nominalPerCall?: number;
  readonly lines: readonly MeasuredLine[];
};

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);

export const measurementFrom = (
  profile: readonly ProfileLine[],
  listing: readonly ListingLine[],
  harness: { readonly start: number; readonly end: number },
  calls: number,
): Measurement => {
  const listed = new Map(listing.flatMap((line) => (line.address === undefined ? [] : [[line.address, line]])));
  const lines = profile
    .filter(({ address }) => address < harness.start || address >= harness.end)
    .map(({ address, count, cycles }): MeasuredLine => {
      const { source, cycles: nominal } = listed.get(address) ?? {};
      return {
        address,
        timesPerCall: count / calls,
        cycles: cycles / count,
        ...(source === undefined ? {} : { source }),
        ...(nominal === undefined ? {} : { nominal }),
      };
    });
  const nominals = lines.flatMap(({ nominal, timesPerCall }) =>
    nominal === undefined ? [] : [nominal * timesPerCall],
  );
  return {
    calls,
    cyclesPerCall: sum(lines.map((line) => line.cycles * line.timesPerCall)),
    ...(nominals.length === lines.length ? { nominalPerCall: sum(nominals) } : {}),
    lines,
  };
};

const rounded = (value: number): string => String(Math.round(value * 100) / 100);

export const cyclesPerFrame = 160_256;

/** The measurement as text, for a person. */
export const report = (routine: string, measurement: Measurement): readonly string[] => {
  const { calls, cyclesPerCall, nominalPerCall, lines } = measurement;
  const row = (cells: readonly string[], source: string): string =>
    `${cells.map((cell) => cell.padStart(10)).join('')}  ${source}`;
  return [
    `${routine}: ${rounded(cyclesPerCall)} cycles per call, ${rounded((cyclesPerCall / cyclesPerFrame) * 100)}% of a PAL frame`,
    `Measured in Hatari, average of ${calls} calls, interrupts off, without the call itself.`,
    `The listing's nominal figures add up to ${nominalPerCall === undefined ? 'nothing: some are missing' : rounded(nominalPerCall)}.`,
    '',
    row(['times', 'cycles', 'nominal'], 'instruction'),
    ...lines.map(({ address, source, timesPerCall, cycles, nominal }) =>
      row(
        [rounded(timesPerCall), rounded(cycles), nominal === undefined ? '-' : rounded(nominal)],
        source ?? `at $${address.toString(16)}`,
      ),
    ),
  ];
};
