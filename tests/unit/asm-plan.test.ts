import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fixedOptions, planAssembly, specProblems } from '../../tools/asm/plan.ts';
import type { AssemblySpec } from '../../tools/asm/plan.ts';

const program: AssemblySpec = { source: 'src/main.s', output: 'build/MAIN.PRG', kind: 'program' };

test('every build starts with the fixed options', () => {
  const { command, args } = planAssembly(program, '/tc/rg-asm');
  assert.equal(command, '/tc/rg-asm');
  assert.deepEqual(args.slice(0, fixedOptions.length), fixedOptions);
  assert.deepEqual(args.slice(fixedOptions.length), ['-o', 'build/MAIN.PRG', 'src/main.s']);
});

test('the fixed options target the 68000 and forbid rewriting and warnings', () => {
  for (const option of ['--cpu=68000', '--no-opt-size', '--warn-level=strict', '-Werror']) {
    assert.ok(fixedOptions.includes(option), option);
  }
});

test('each part of a spec maps to its option', () => {
  const { args } = planAssembly(
    {
      source: 'boot.s',
      output: 'boot.bin',
      kind: 'raw',
      positionIndependent: true,
      includeDirs: ['inc', 'gen'],
      defines: ['DEBUG', 'LINES=200'],
      listing: 'boot.lst',
    },
    '/tc/rg-asm',
  );
  assert.deepEqual(args.slice(fixedOptions.length), [
    '--raw',
    '--pic',
    '-I',
    'inc',
    '-I',
    'gen',
    '-D',
    'DEBUG',
    '-D',
    'LINES=200',
    '--listing=boot.lst',
    '-o',
    'boot.bin',
    'boot.s',
  ]);
});

test('debug symbols ask for every label', () => {
  const { args } = planAssembly({ ...program, debugSymbols: true }, '/tc/rg-asm');
  assert.ok(args.includes('--sym-locals'));
});

test('a well-formed spec has no problems', () => {
  assert.deepEqual(specProblems({ ...program, defines: ['A', 'B=$10'], listing: 'x.lst' }), []);
});

test('a source that is not a .s file is refused', () => {
  assert.equal(specProblems({ ...program, source: 'list' }).length, 1);
});

test('a path that rg-asm would read as an option is refused', () => {
  assert.equal(specProblems({ ...program, output: '-o' }).length, 1);
  assert.equal(specProblems({ ...program, includeDirs: ['--raw'] }).length, 1);
});

test('overwriting the source is refused', () => {
  assert.equal(specProblems({ ...program, output: program.source }).length, 1);
});

test('a malformed definition is refused', () => {
  assert.equal(specProblems({ ...program, defines: ['1BAD', 'X Y'] }).length, 2);
});

test('debug symbols make no sense for a raw binary', () => {
  assert.equal(specProblems({ ...program, kind: 'raw', debugSymbols: true }).length, 1);
});
