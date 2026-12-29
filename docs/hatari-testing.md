# Running and testing in Hatari

Hatari is this project's reference machine: no physical STFM is available, so
"it works" means "it works in the pinned Hatari under the checked-in profile".
Nothing measured here is proof of how real hardware behaves.

## The machine

`config/hatari/stfm-pal.cfg` is the one machine everything runs on. It is
written for Hatari 2.6.1 and sets every option that changes what the emulated
machine does or what a capture contains, so a developer's own Hatari settings
cannot leak in.

| Aspect | Setting |
|---|---|
| Machine | Plain ST, no blitter, no STE/TT/Falcon hardware |
| CPU | 68000 at 8 MHz, cycle-exact, with accurate prefetch |
| Memory | 1 MiB |
| Display | RGB colour monitor, borders shown |
| Video timing | GLUE/MMU wake-up state 3 (see below) |
| Floppy | One double-sided drive A, accurate (slow) FDC timing, write-protected |
| Other drives | None |
| Boot | No fast-boot patch, no Timer D patch |
| Sound | YM2149 with the ST mixing table |

PAL comes from the ROM: the UK EmuTOS image sets 50 Hz. A test asserts it
(`Refresh rate : 50 Hz`, sync mode register `$ff820a` = 2, low resolution).

Per run, and therefore not in the profile: the TOS ROM path, what is in the
drive, and whether there is a window and sound.

**Wake-up states.** Hatari's manual says that an STF picks one of four
MMU/GLUE "wake-up states" at random when it is powered on, and that the state
shifts the timings at which border removal and other video tricks have to be
made. Hatari emulates all four and defaults to state 3, which the profile pins
(`VideoTiming = 3`). Code that only works in one state is fragile, so the border
tests repeat every run in all four, with `wakeUpState` in the run description of
`runHatari`. The profile stays as it is.

Do not change the profile to make something pass. It is the definition of the
target.

## Running

```bash
npm run hatari
```

opens a window on the ROM's desktop, at real-time speed with sound. A window
needs a display; where there is none, as in a cloud session, use `--headless`.

```bash
npm run hatari -- --floppy build/demo.st
```

boots a floppy image from drive A, as a real machine would.

```bash
npm run hatari -- --program build/TEST.PRG
```

lets the ROM start a GEMDOS program from an emulated hard-disk directory. This
is a development shortcut and never a boot test.

```bash
npm run hatari -- --floppy build/demo.st --headless --frames 3000 --screenshot-at 1500,2900
```

runs without a display, as fast as the host allows, switches the machine off
after 3,000 frames and captures two frames on the way.

| Option | Meaning |
|---|---|
| `--floppy <image>` | Floppy image for drive A. |
| `--program <file>` | GEMDOS program for the ROM to start. |
| `--headless` | No window, no sound output, full speed, no personal Hatari settings. Needs `--frames`. |
| `--frames <n>` | Switch off after n frames. |
| `--screenshot-at <n,n,...>` | Frames to capture. Frame 1500 is saved as `frame-001500.png`. |
| `--out <dir>` | Output directory. Default `build/hatari-run`. |

From TypeScript, `runHatari` in `tools/hatari/run.ts` does the same and also
takes debugger commands for any frame. The tests use it that way.

### With a TOS image of your own

EmuTOS is the ROM everything is developed and accepted with. To see what an original
TOS does, give the path of an image you have, such as one dumped from your own ST:

```bash
ST_TOS_ROM=~/roms/tos.img npm run test:integration
```

`npm run hatari` and `npm run measure` follow the variable too. The web page does not: it
always has EmuTOS. A run's record names the digest of the image that was used.

Use an image of 192 KB for PAL. TOS is copyrighted, so the project does not download it, and
`.gitignore` keeps `*.img` out of the repository.

Tried with two, in Hatari as everything here:

| ROM | SHA-256 | Integration tests |
|---|---|---|
| TOS 1.00 UK, 1985 | `5771f9fd1391...` | Pass, but for three that are skipped: they have the ROM start a program, and Hatari can do that with EmuTOS or from TOS 1.04 on only |
| TOS 1.04 UK, 1989 | `c005b0ae8ccd...` | Pass, all of them |

The ROMs differ in how long they take to reach the demo (`boot-process.md`). From the frame in
which the demo takes the interrupts, there is no difference. So tests count from there.

### Headless and window runs are the same machine

A headless run differs only on the host side: SDL's dummy video and audio
drivers, an empty home directory so that no personal Hatari configuration is
read, sound output off, and no waiting for real time. Verified with 2.6.1:

- the capture of a given frame is byte-identical between a headless run and a
  window run;
- it is byte-identical with and without fast-forward;
- it is byte-identical from one run to the next.

Headless runs are fast: where this was set up, about 800 frames per second,
so that a ten-minute soak run (30,000 frames) took 38 seconds. Breakpoints
cost time, because Hatari checks each of them after every instruction. So the
script for one frame sets the breakpoint for the next, and there is never more
than one. With 40 at once the same run took four times as long.

### Counting from a moment

When something happens in frames since power-on depends on the ROM, and a little on the boot. So
let a run count from a moment instead, with `after`: a condition of the debugger's `breakpoint`
command. `frames` and the frames of all actions are then counted from when it first holds, and an
action may be at frame 0.

```ts
{ media, display: 'headless', frames: 110, after: 'pc = $18ebe', actions: [{ frame: 100, screenshot: 'title.png' }] }
```

`tests/integration/moments.ts` makes such conditions from labels. `takeover` is the usual one: the
demo takes the interrupts, and from then on every boot is the same, frame by frame. A condition
can also look at memory, such as `($10450).l > 11674`.

If the moment has not come after 3,000 frames, the run ends and counts as failed.

## What a run leaves behind

In the output directory:

| File | Content |
|---|---|
| `hatari.cfg` | A copy of the machine profile, which is what Hatari was actually given. |
| `hatari.log` | Everything Hatari and its debugger printed. The first line names the Hatari version. |
| `run.json` | What was asked for, the checksums of the floppy image or program and of the TOS image, the exact command line, the toolchain pins, and the outcome. |
| `frame-001500.png` | A capture, here of frame 1500. |
| `debugger.ini`, `frame-1500.ini` | The generated debugger scripts: one that sets the first breakpoint, and one per frame with its commands. |
| `moment.ini`, `end.ini` | With `after` only: what is done when the moment comes, and at the end. |
| `home/` | The empty home directory of a headless run. |

Together these record the emulator version, its configuration and what was
run with every capture, as the spec's capture conventions (section 7.3) and
research decision 7 require.

A run counts as failed if Hatari exits with an error, runs out of time, never comes
to the moment it should count from, or a requested capture is missing. Captures left by an earlier run are deleted
first, so an old file can never pass for a new one.

## Captures

- A frame number is Hatari's VBL count since power-on, or since the moment the run counts from.
- A capture is the emulated display only: 416 x 276 pixels, one pixel per ST
  low-resolution pixel, covering the whole overscan area Hatari shows for PAL,
  with no status bar or overlay. It is never rescaled. The window may be
  larger; that is host-side scaling and does not reach the capture.
- With the pinned ROM, the desktop is up by frame 1500, and a program given
  with `--program` is running by frame 800. With TOS 1.04 and no disk it is up at about
  3000, and a program is running by 1750.

- The 320 x 200 display starts at (48, 29) in a capture. A colour component of
  the ST palette, 0 to 7, becomes that value times 34.

## Golden frames

A golden frame is a capture that somebody looked at, found right and committed
to `tests/golden/`. Tests compare new captures with it, pixel for pixel, with
`checkGolden` in `tools/frames/golden.ts`; a region can be given to compare
only part of the frame. There is no tolerance, because captures are repeatable.

When a capture differs, the test says how many pixels do and where, and leaves
two files in `build/golden-failures/`:

| File | Content |
|---|---|
| `<name>.actual.png` | The new capture |
| `<name>.difference.png` | The golden frame in dark grey, with every differing pixel in red |

If the change was intended, look at the new capture and copy it over the golden
frame by hand. There is no command for it on purpose.

| Golden frame | Shows |
|---|---|
| `overscan.png` | The demo's diagnostic picture with all borders open. A unit test also draws the pattern directly from its description and expects the same picture, so this one does not rest on inspection alone. |

## The debugger from a script

A frame action can carry Hatari debugger commands. Their output goes to the
log, where a test can match it. Useful ones:

| Command | Gives |
|---|---|
| `info video` | Video base address, VBL counter, current line, vertical overscan state, refresh rate. |
| `e ($ff8240).w` | The value at an address: here palette entry 0. |
| `symbols prg` | Loads the running program's symbol table, after which labels can be used. |
| `d start` | Disassembly from a label or address. |
| `r` | CPU registers. |

At a frame breakpoint the CPU has just entered the VBL interrupt, so the
program counter is in the interrupt handler and says little about what the
program itself was doing.

Numbers in debugger scripts are decimal unless written with `$`.

## Measuring time

Hatari's profiler counts the cycles each instruction actually took in the
emulated machine, which the assembler's listing cannot know (see
`toolchain.md`). For one routine, `npm run measure` does all of this
(`timing.md`). For anything else, such as a whole program with its interrupts,
give the debugger these commands:

1. at one frame: `symbols prg`, then `profile on`;
2. at a later frame: `profile save profile.txt`, then `profile off`.

The log then has one line for every address that was executed:

```text
00013834 42a7            clr.l -(a7) == $000f7ff4 [000f7fc6] 5.26% (18378, 441072, 0, 0)
```

The first two numbers in the brackets are how often the instruction ran and
how many cycles that took in total: here 441,072 / 18,378 = 24 cycles each
time. With Hatari 2.6.1 this table goes to the log; the saved file gets only
the header and the number of calls per label.

If interrupts are on, their handlers show up in the table as well, and the
cycles of entering one are added to the instruction it interrupted.

The profiler agrees with the frame length this project works with: over 50
frames it counted 8,012,808 cycles, and 50 x 160,256 is 8,012,800.

These are emulator measurements. They are the best available evidence and
still not proof of physical hardware timing.

## Limits to keep in mind

- **A crashed ST program does not stop Hatari.** A panic screen or a hung
  program still ends in a clean exit after the requested frames. A test must
  check for what it expects to see; a successful run alone proves little.
- **The ROM hides one kind of mistake.** EmuTOS emulates `move ccr,<ea>`, an
  instruction the 68000 does not have and the assembler does not reject, so a
  program that leaves the illegal-instruction vector to the ROM runs through
  it without any sign of trouble. See `toolchain.md`.
- **`--program` skips the boot path.** It proves code, not the floppy.
- **Boots differ by a few cycles**, depending on the second they are started in.
  See `timing.md`.
- **Only the border tests go through all four wake-up states.** Everything else runs
  in state 3.
- **Hatari's own `--zoom` option must not be used.** It doubles the emulated
  display and with it every capture. The profile enlarges only the window.
- Hatari prints its version with `--version` and then exits with status 1.
  The installer and the doctor read the text and ignore the status.
- The log line `NVRAM not found` is harmless; an ST has no NVRAM.
