/**
 * Turns a description of an emulator run into the exact Hatari invocation.
 * Pure: nothing here touches the file system or starts a process.
 */

import { join, resolve } from 'node:path';

/** What is put into the emulated machine before power-on. */
export type Media =
  /** Nothing: the ROM boots to its desktop. */
  | { readonly kind: 'none' }
  /** A floppy image in drive A, booted the way a real machine would. */
  | { readonly kind: 'floppy'; readonly image: string }
  /**
   * A TOS program started by the ROM from an emulated hard-disk directory.
   * A development shortcut only: it is not a boot test.
   */
  | { readonly kind: 'program'; readonly path: string };

/** Something to do when the emulated machine reaches a given frame. */
export type FrameAction = {
  /** VBL count since power-on, or since the moment the run counts from. */
  readonly frame: number;
  /** Save the emulated display as this PNG file in the run's output directory. */
  readonly screenshot?: string;
  /** Hatari debugger commands to run; their output goes to the run's log. */
  readonly debuggerCommands?: readonly string[];
};

/**
 * How the GLUE's and the MMU's clocks happen to be aligned. A real STF powers on
 * in one of four states at random; it shifts what the GLUE does by up to 3 cycles.
 */
export const wakeUpStates = [1, 2, 3, 4] as const;
export type WakeUpState = (typeof wakeUpStates)[number];

export type RunSpec = {
  readonly media: Media;
  /** `headless` needs no display, runs at full speed and reads no personal Hatari settings. */
  readonly display: 'headless' | 'window';
  /** Power off after this many VBLs. Required for a headless run. */
  readonly frames?: number;
  /**
   * Count `frames` and those of the actions from when this first holds, not from power-on:
   * a condition of Hatari's `breakpoint` command, such as `pc = $10000`. How long the machine
   * takes to get anywhere depends on the ROM. The actions may then include one at frame 0.
   */
  readonly after?: string;
  readonly actions?: readonly FrameAction[];
  /** Default: the one in the machine profile. */
  readonly wakeUpState?: WakeUpState;
  /** Record picture and sound from power-on to this AVI file in the run's output directory. */
  readonly movie?: string;
};

export type RunFiles = {
  readonly hatari: string;
  readonly tosRom: string;
  /** The machine profile, a Hatari configuration file. */
  readonly profile: string;
  readonly outDir: string;
};

export type ScriptFile = {
  readonly path: string;
  readonly content: string;
};

export type RunPlan = {
  readonly command: string;
  readonly args: readonly string[];
  /** Variables to set on top of the caller's environment. */
  readonly env: Readonly<Record<string, string>>;
  /** Hatari debugger scripts to write before starting. */
  readonly scripts: readonly ScriptFile[];
  /** The screenshots the run should leave behind. */
  readonly screenshots: readonly string[];
  readonly movie?: string;
};

/** The TOS image to run with: the pinned one, unless ST_TOS_ROM names another. */
export const tosRomFor = (env: Readonly<Record<string, string | undefined>>, pinned: string): string => {
  const own = env['ST_TOS_ROM'];
  return own === undefined || own === '' ? pinned : resolve(own);
};

/** A run whose moment to count from has not come by this frame since power-on gives up. */
export const longestWait = 3000;

/** Hatari says this when that moment comes. The breakpoints of the actions are quiet. */
export const cameToMoment = (log: string): boolean => /^1\. CPU breakpoint condition\(s\) matched/m.test(log);

const firstTosWithAutostart = 0x0104;

/**
 * Whether Hatari can have this ROM start a program: any EmuTOS, and TOS from 1.04 on.
 * The version is the word at 2. EmuTOS has its name at $2c (Hatari 2.6.1, src/tos.c).
 */
export const startsPrograms = (rom: Buffer): boolean =>
  rom.toString('latin1', 0x2c, 0x30) === 'ETOS' || rom.readUInt16BE(2) >= firstTosWithAutostart;

const startupScript = 'debugger.ini';
const momentScript = 'moment.ini';
const endScript = 'end.ini';
const actionScript = (frame: number): string => `frame-${frame}.ini`;

const isPositiveInteger = (value: number): boolean => Number.isInteger(value) && value > 0;

const isPlainPngName = (name: string): boolean => /^[A-Za-z0-9._-]+\.png$/.test(name);
const isPlainAviName = (name: string): boolean => /^[A-Za-z0-9._-]+\.avi$/.test(name);

const actionProblems =
  ({ frames, after }: RunSpec) =>
  (action: FrameAction): readonly string[] => [
    ...(isPositiveInteger(action.frame) || (after !== undefined && action.frame === 0)
      ? []
      : [`action frame ${action.frame} is not a positive whole number`]),
    ...(frames !== undefined && action.frame >= frames
      ? [`action at frame ${action.frame} would never run: the machine stops at frame ${frames}`]
      : []),
    ...(action.screenshot !== undefined && !isPlainPngName(action.screenshot)
      ? [`screenshot name "${action.screenshot}" must be a plain file name ending in .png`]
      : []),
    ...(action.debuggerCommands ?? [])
      .filter((command) => command.includes('\n'))
      .map((command) => `debugger command spans several lines: ${JSON.stringify(command)}`),
  ];

const duplicates = (values: readonly number[]): readonly number[] => [
  ...new Set(values.filter((value, index) => values.indexOf(value) !== index)),
];

/** Everything that is wrong with a run description; empty when it can be run. */
export const specProblems = (spec: RunSpec): readonly string[] => {
  const actions = spec.actions ?? [];
  return [
    ...(spec.frames !== undefined && !isPositiveInteger(spec.frames)
      ? [`frames ${spec.frames} is not a positive whole number`]
      : []),
    ...(spec.display === 'headless' && spec.frames === undefined
      ? ['a headless run needs a frame count, or it would never end']
      : []),
    ...(spec.movie !== undefined && !isPlainAviName(spec.movie)
      ? [`movie name "${spec.movie}" must be a plain file name ending in .avi`]
      : []),
    ...(spec.after !== undefined && !/^[^\n:]+$/.test(spec.after)
      ? [`the moment to count from must be a plain condition: ${JSON.stringify(spec.after)}`]
      : []),
    ...actions.flatMap(actionProblems(spec)),
    ...duplicates(actions.map((action) => action.frame)).map(
      (frame) => `more than one action at frame ${frame}`,
    ),
  ];
};

/**
 * The scripts use bare file names on purpose: Hatari runs a debugger script
 * with its directory as the current one, so everything lands beside it.
 *
 * Each frame's script sets the breakpoint for the next. Hatari checks every
 * breakpoint after every instruction, so setting them all at the start would slow
 * a long run down several times.
 */
const scriptsFor = (spec: RunSpec, outDir: string): readonly ScriptFile[] => {
  const inOrder = (spec.actions ?? []).toSorted((a, b) => a.frame - b.frame);
  const script = (name: string, lines: readonly string[]): ScriptFile => ({
    path: join(outDir, name),
    content: lines.map((line) => `${line}\n`).join(''),
  });
  const breakpoint = (frame: string, file: string): string =>
    `breakpoint VBL = ${frame} :once :trace :quiet :file ${file}`;
  const commandsOf = (action: FrameAction | undefined): readonly string[] => [
    ...(action?.screenshot === undefined ? [] : [`screenshot ${action.screenshot}`]),
    ...(action?.debuggerCommands ?? []),
  ];

  if (spec.after === undefined) {
    const breakpointFor = (action: FrameAction | undefined): readonly string[] =>
      action === undefined ? [] : [breakpoint(String(action.frame), actionScript(action.frame))];
    return inOrder.length === 0
      ? []
      : [
          script(startupScript, breakpointFor(inOrder[0])),
          ...inOrder.map((action, index) =>
            script(actionScript(action.frame), [...breakpointFor(inOrder[index + 1]), ...commandsOf(action)]),
          ),
        ];
  }

  // Which frame the moment is in only Hatari knows. It works out what is in quotes.
  const later = inOrder.filter(({ frame }) => frame > 0);
  const breakpointFrom = (frame: number, next: FrameAction | undefined): readonly string[] =>
    next !== undefined
      ? [breakpoint(`"VBL + ${next.frame - frame}"`, actionScript(next.frame))]
      : spec.frames !== undefined
        ? [breakpoint(`"VBL + ${spec.frames - frame}"`, endScript)]
        : [];
  return [
    script(startupScript, [`breakpoint ${spec.after} :once :trace :file ${momentScript}`]),
    script(momentScript, [
      ...breakpointFrom(0, later[0]),
      ...commandsOf(inOrder.find(({ frame }) => frame === 0)),
    ]),
    ...later.map((action, index) =>
      script(actionScript(action.frame), [...breakpointFrom(action.frame, later[index + 1]), ...commandsOf(action)]),
    ),
    ...(spec.frames === undefined ? [] : [script(endScript, ['quit'])]),
  ];
};

/** Frames since power-on after which the machine stops in any case. */
export const lastFrame = ({ frames, after }: RunSpec): number | undefined =>
  frames === undefined || after === undefined ? frames : longestWait + frames;

const mediaArgs = (media: Media): readonly string[] => {
  switch (media.kind) {
    case 'none':
      return [];
    case 'floppy':
      return ['--disk-a', media.image];
    case 'program':
      // A program path must come last: Hatari then mounts its directory as C: and starts it.
      return [media.path];
  }
};

const displayArgs = ({ display, movie }: RunSpec): readonly string[] =>
  display === 'headless'
    ? // Emulated time is unaffected by fast-forward; only the host stops waiting for it.
      [...(movie === undefined ? ['--sound', 'off'] : []), '--fast-forward', 'true']
    : // A window run is the profile as it stands: real time, with sound.
      [];

const displayEnv = (display: RunSpec['display'], outDir: string): Readonly<Record<string, string>> =>
  display === 'headless'
    ? {
        SDL_VIDEODRIVER: 'dummy',
        SDL_AUDIODRIVER: 'dummy',
        // Hatari reads its per-user settings from $HOME; give it an empty one.
        HOME: join(outDir, 'home'),
      }
    : {};

/** The Hatari invocation for a run. Call `specProblems` first. */
export const planRun = (spec: RunSpec, files: RunFiles): RunPlan => {
  const actions = spec.actions ?? [];
  const scripts = scriptsFor(spec, files.outDir);
  const last = lastFrame(spec);
  const movie = spec.movie === undefined ? undefined : join(files.outDir, spec.movie);
  return {
    command: files.hatari,
    args: [
      // The profile goes first so that the options after it win.
      '--configfile',
      files.profile,
      '--tos',
      files.tosRom,
      ...displayArgs(spec),
      ...(spec.wakeUpState === undefined ? [] : ['--video-timing', `ws${spec.wakeUpState}`]),
      ...(last === undefined ? [] : ['--run-vbls', String(last)]),
      ...(movie === undefined
        ? []
        : ['--avi-vcodec', 'png', '--png-level', '1', '--avi-file', movie, '--avirecord']),
      ...(scripts.length === 0 ? [] : ['--parse', join(files.outDir, startupScript)]),
      ...mediaArgs(spec.media),
    ],
    env: {
      // Makes Hatari skip its system-wide configuration file.
      HATARI_TEST: 'st-demo',
      ...displayEnv(spec.display, files.outDir),
    },
    scripts,
    screenshots: actions.flatMap(({ screenshot }) =>
      screenshot === undefined ? [] : [join(files.outDir, screenshot)],
    ),
    ...(movie === undefined ? {} : { movie }),
  };
};
