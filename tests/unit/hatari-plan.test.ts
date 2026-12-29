import assert from 'node:assert/strict';
import { test } from 'node:test';
import { longestWait, planRun, specProblems, startsPrograms, tosRomFor } from '../../tools/hatari/plan.ts';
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

const counted: RunSpec = { ...headless, after: 'pc = $10000' };

test('a run can count from a moment: each action sets the breakpoint for the next, as far from itself as it is', () => {
  const plan = planRun(
    { ...counted, actions: [{ frame: 30, screenshot: 'b.png' }, { frame: 10, debuggerCommands: ['r'] }] },
    files,
  );
  const next = (frames: number, file: string): string =>
    `breakpoint VBL = "VBL + ${frames}" :once :trace :quiet :file ${file}\n`;
  assert.deepEqual(plan.scripts, [
    { path: '/out/debugger.ini', content: 'breakpoint pc = $10000 :once :trace :file moment.ini\n' },
    { path: '/out/moment.ini', content: next(10, 'frame-10.ini') },
    { path: '/out/frame-10.ini', content: `${next(20, 'frame-30.ini')}r\n` },
    { path: '/out/frame-30.ini', content: `${next(70, 'end.ini')}screenshot b.png\n` },
    { path: '/out/end.ini', content: 'quit\n' },
  ]);
});

test('an action at the moment itself is only for a run that counts from one', () => {
  const actions = [{ frame: 0, debuggerCommands: ['r'] }];
  assert.equal(specProblems({ ...headless, actions }).length, 1);
  assert.deepEqual(specProblems({ ...counted, actions }), []);
  const moment = planRun({ ...counted, actions }, files).scripts[1];
  assert.equal(moment?.content, 'breakpoint VBL = "VBL + 100" :once :trace :quiet :file end.ini\nr\n');
});

test('a run that waits for a moment ends even if it never comes', () => {
  assert.deepEqual(planRun(counted, files).args.slice(-4, -2), ['--run-vbls', String(longestWait + 100)]);
});

test('a moment that would smuggle in options or a second line is refused', () => {
  assert.equal(specProblems({ ...headless, after: 'pc = $10000 :file x.ini' }).length, 1);
  assert.equal(specProblems({ ...headless, after: 'pc = $10000\nquit' }).length, 1);
});

test('EmuTOS and TOS from 1.04 on can be given a program to start', () => {
  const rom = (version: number, name = ''): Buffer => {
    const image = Buffer.alloc(0x100);
    image.writeUInt16BE(version, 2);
    image.write(name, 0x2c, 'latin1');
    return image;
  };
  assert.deepEqual([0x0100, 0x0102, 0x0104, 0x0206].map((version) => startsPrograms(rom(version))), [false, false, true, true]);
  assert.ok(startsPrograms(rom(0x0102, 'ETOS')));
});
