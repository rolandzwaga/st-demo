import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planRun, specProblems, tosRomFor } from '../../tools/hatari/plan.ts';
import type { RunFiles, RunSpec } from '../../tools/hatari/plan.ts';

const files: RunFiles = {
  hatari: '/tc/hatari/bin/hatari',
  tosRom: '/tc/emutos/etos192uk.img',
  profile: '/out/hatari.cfg',
  outDir: '/out',
};

const headless: RunSpec = { media: { kind: 'none' }, display: 'headless', frames: 100 };

test('a well-formed run has no problems', () => {
  assert.deepEqual(
    specProblems({ ...headless, actions: [{ frame: 50, screenshot: 'frame.png' }] }),
    [],
  );
});

test('a headless run without a frame count is refused', () => {
  assert.equal(specProblems({ media: { kind: 'none' }, display: 'headless' }).length, 1);
});

test('an action the machine would never reach is refused', () => {
  assert.equal(specProblems({ ...headless, actions: [{ frame: 100 }] }).length, 1);
});

test('a screenshot name that could leave the output directory is refused', () => {
  const problems = specProblems({ ...headless, actions: [{ frame: 1, screenshot: '../x.png' }] });
  assert.equal(problems.length, 1);
});

test('two actions on one frame are refused', () => {
  assert.equal(specProblems({ ...headless, actions: [{ frame: 5 }, { frame: 5 }] }).length, 1);
});

test('a debugger command that would smuggle in a second line is refused', () => {
  const problems = specProblems({
    ...headless,
    actions: [{ frame: 5, debuggerCommands: ['e pc\nquit'] }],
  });
  assert.equal(problems.length, 1);
});

test('the ROM is the pinned one unless another is named', () => {
  assert.equal(tosRomFor({}, files.tosRom), files.tosRom);
  assert.equal(tosRomFor({ ST_TOS_ROM: '' }, files.tosRom), files.tosRom);
  assert.equal(tosRomFor({ ST_TOS_ROM: '/roms/tos.img' }, files.tosRom), '/roms/tos.img');
});

test('the profile and ROM come first so that later options win', () => {
  const { command, args } = planRun(headless, files);
  assert.equal(command, files.hatari);
  assert.deepEqual(args.slice(0, 4), ['--configfile', files.profile, '--tos', files.tosRom]);
  assert.deepEqual(args.slice(-2), ['--run-vbls', '100']);
});

test('a headless run needs no display and reads no personal settings', () => {
  const { args, env } = planRun(headless, files);
  assert.equal(env['SDL_VIDEODRIVER'], 'dummy');
  assert.equal(env['HOME'], '/out/home');
  assert.ok(args.includes('--fast-forward'));
});

test('a window run keeps the user environment and real-time speed', () => {
  const { args, env } = planRun({ media: { kind: 'none' }, display: 'window' }, files);
  assert.equal(env['HOME'], undefined);
  assert.equal(env['SDL_VIDEODRIVER'], undefined);
  assert.ok(!args.includes('--fast-forward'));
  assert.ok(!args.includes('--run-vbls'));
});

test('a wake-up state overrides the one in the profile', () => {
  const { args } = planRun({ ...headless, wakeUpState: 2 }, files);
  assert.ok(args.indexOf('--video-timing') > args.indexOf('--configfile'));
  assert.equal(args[args.indexOf('--video-timing') + 1], 'ws2');
  assert.ok(!planRun(headless, files).args.includes('--video-timing'));
});

test('a floppy goes into drive A', () => {
  const { args } = planRun({ ...headless, media: { kind: 'floppy', image: '/d/demo.st' } }, files);
  assert.deepEqual(args.slice(-2), ['--disk-a', '/d/demo.st']);
});

test('a program path is the last argument', () => {
  const { args } = planRun({ ...headless, media: { kind: 'program', path: '/d/T.PRG' } }, files);
  assert.equal(args.at(-1), '/d/T.PRG');
});

test('actions run in the order of their frames, each setting the breakpoint for the next', () => {
  const plan = planRun(
    {
      ...headless,
      actions: [
        { frame: 20, screenshot: 'b.png', debuggerCommands: ['info video'] },
        { frame: 10, screenshot: 'a.png' },
      ],
    },
    files,
  );
  assert.deepEqual(plan.scripts, [
    {
      path: '/out/debugger.ini',
      content: 'breakpoint VBL = 10 :once :trace :quiet :file frame-10.ini\n',
    },
    {
      path: '/out/frame-10.ini',
      content:
        'breakpoint VBL = 20 :once :trace :quiet :file frame-20.ini\nscreenshot a.png\n',
    },
    { path: '/out/frame-20.ini', content: 'screenshot b.png\ninfo video\n' },
  ]);
  assert.deepEqual(plan.screenshots, ['/out/b.png', '/out/a.png']);
  assert.deepEqual(plan.args.slice(-2), ['--parse', '/out/debugger.ini']);
});

test('a run without actions writes no debugger script', () => {
  const plan = planRun(headless, files);
  assert.deepEqual(plan.scripts, []);
  assert.ok(!plan.args.includes('--parse'));
});
