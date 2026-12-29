/**
 * Weaving: fits work into the gaps between instructions that have to run at fixed cycles,
 * such as the switches that open the borders, so that no cycle is lost. Pure.
 *
 * The work is many equal jobs. A job is a row of steps that have to stay in order, and it
 * needs a register of its own from its first step to its last. Several jobs run at once,
 * which leaves a choice of steps of different lengths for every place in a gap.
 *
 * On the ST an instruction that ends with 2 cycles inside the CPU, such as `or.l`, only takes
 * a multiple of 4 because the next one then waits for memory. A switch does not: it begins by
 * writing to a chip, and would come 2 cycles early. So such a step cannot be the last of a gap.
 */

/** Step `step` of the job that has register `register`. */
export type Step = { readonly register: number; readonly step: number };

export type Work = {
  /** Of each step of a job: its cycles, a multiple of 4, and whether a switch can follow it. */
  readonly steps: readonly { readonly cycles: number; readonly last: boolean }[];
  readonly jobs: number;
  readonly registers: number;
};

/** What is in each gap: the steps in their order, and behind them the cycles nothing was found for. */
export type Woven = readonly { readonly steps: readonly Step[]; readonly idle: number }[];

/** Which step each register comes to next; `undefined` if it is free. */
type Registers = readonly (number | undefined)[];
type State = { readonly registers: Registers; readonly waiting: number };
type Filled = { readonly steps: readonly Step[]; readonly state: State };

/** The search for one gap is given up after so many tries, and 4 cycles are left idle. */
const maxTries = 20_000;

const replaced = <T>(list: readonly T[], at: number, value: T): readonly T[] =>
  list.map((each, index) => (index === at ? value : each));

/**
 * The steps that could come next, those of the furthest job first: a job that is done soon
 * makes room for the next one.
 */
const choices = ({ registers, waiting }: State): readonly Step[] => {
  const running = registers
    .flatMap((step, register) => (step === undefined ? [] : [{ register, step }]))
    .sort((a, b) => b.step - a.step);
  const free = registers.indexOf(undefined);
  return waiting > 0 && free >= 0 ? [...running, { register: free, step: 0 }] : running;
};

const taken = ({ registers, waiting }: State, { register, step }: Step, count: number): State => ({
  registers: replaced(registers, register, step + 1 === count ? undefined : step + 1),
  waiting: step === 0 ? waiting - 1 : waiting,
});

/** Fills a gap to the last cycle, or finds that it cannot. */
const fill = (
  steps: Work['steps'],
  cycles: number,
  thenSwitch: boolean,
  from: State,
): Filled | undefined => {
  let tries = 0;
  const search = (left: number, state: State): Filled | undefined => {
    if (left === 0) return { steps: [], state };
    if (++tries > maxTries) return undefined;
    // Two jobs at the same step are the same choice.
    const seen = new Set<number>();
    for (const choice of choices(state)) {
      const { cycles: length, last } = steps[choice.step] ?? { cycles: Infinity, last: false };
      if (length > left || seen.has(choice.step)) continue;
      if (length === left && thenSwitch && !last) continue;
      seen.add(choice.step);
      const rest = search(left - length, taken(state, choice, steps.length));
      if (rest) return { steps: [choice, ...rest.steps], state: rest.state };
    }
    return undefined;
  };
  return search(cycles, from);
};

/** Throws if the gaps are too short for all of it. */
export const weave = (gaps: readonly number[], { steps, jobs, registers }: Work): Woven => {
  let state: State = { registers: Array.from({ length: registers }, () => undefined), waiting: jobs };
  const woven = gaps.map((gap) => {
    for (let idle = 0; idle <= gap; idle += 4) {
      const filled = fill(steps, gap - idle, idle === 0, state);
      if (filled) {
        state = filled.state;
        return { steps: filled.steps, idle };
      }
    }
    throw new Error(`A gap of ${gap} cycles is not a multiple of 4`);
  });
  if (state.waiting > 0 || state.registers.some((step) => step !== undefined)) {
    throw new Error(`The gaps are too short: ${state.waiting} of ${jobs} jobs were not begun`);
  }
  return woven;
};
