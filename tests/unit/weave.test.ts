/** The weaver: gaps filled to the last cycle with the steps of many jobs, in the right order. */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { weave } from '../../tools/weave/weave.ts';
import type { Work } from '../../tools/weave/weave.ts';

const [short, long] = [{ cycles: 16, last: true }, { cycles: 20, last: false }];
const work: Work = { steps: [short, long, short], jobs: 12, registers: 4 };

test('every step of every job is there once, in order, and in its own register', () => {
  const gaps = [100, 52, 48, 88, 104, 52, 84, 72, 36, 200];
  const woven = weave(gaps, work);
  const steps = woven.flatMap(({ steps }) => steps);
  assert.equal(steps.length, 12 * 3);
  const next = new Map<number, number>();
  steps.forEach(({ register, step }) => {
    assert.equal(step, next.get(register) ?? 0);
    next.set(register, (step + 1) % 3);
  });
  assert.ok([...next.values()].every((step) => step === 0));
  assert.ok(Math.max(...next.keys()) < 4);
});

test('the gaps are filled to the cycle, and what a switch cannot follow is not at their end', () => {
  const gaps = [68, 72, 52, 88, 200, 68, 200];
  weave(gaps, work).forEach(({ steps, idle }, index) => {
    const cycles = steps.reduce((sum, { step }) => sum + (work.steps[step]?.cycles ?? 0), 0);
    assert.equal(cycles + idle, gaps[index]);
    assert.ok(idle > 0 || steps.length === 0 || work.steps[steps.at(-1)?.step ?? 1]?.last);
  });
});

test('gaps that are too short for the work are refused, and so are odd ones', () => {
  assert.throws(() => weave([100, 100], work), /too short/);
  assert.throws(() => weave([18, 1000], work), /not a multiple of 4/);
});
