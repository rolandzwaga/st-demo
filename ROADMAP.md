# Roadmap

This roadmap orders the plans in the two planning documents:

- `atari_stfm_demo_development_spec.md`, the engineering specification
  ("the spec"), with milestones M0 to M6 in its section 19;
- `atari_stfm_technical_research.md`, the research notes ("the research"),
  which review the spec and propose a revised order, R0 to R7, in section 12.

Where the two disagree, the research wins, because it was written as a review
of the spec. The main consequences are that timing and interrupts get a phase
of their own before any border work, and that audio waits until boot and video
are stable.

The phases are ordered by gates, not dates. Neither document sets a schedule,
and none is invented here: a phase is done when its exit criteria are met, and
the next one does not start before that. Phase 8 is the one exception: it
depends only on phase 2, and no other phase waits for it. This follows the spec's own rule that
the first meaningful result is a stable, bootable, borderless test pattern and
not a collection of effects (spec section 21).

Last updated: 2026-12-28.

## Overview

| Phase | Goal | Spec | Research | Status |
|---|---|---|---|---|
| 0 | Toolchain and development environment | M0 | R0 | Done, with three open points |
| 1 | Bootable floppy | M1 | R1 | Done |
| 2 | Standard low-resolution screen | M2 | R2 | Done |
| 3 | Timing and interrupts | part of M2/M3 | R3 | Next |
| 4 | Border removal (the first technical gate) | M3, section 8 | R4 | Not started |
| 5 | Engine foundation | M4 | R5 | Not started |
| 6 | Graphics and sound pipeline | M5 | R6 | Not started |
| 7 | Demo production | M6 | R7 | Not started |
| 8 | Demo in the browser | - | - | Not started; can start now |

The spec's numbered agent tasks (section 15.2) map onto the phases as follows:
tasks 1 to 3 are phase 0, tasks 4 to 6 are phase 1, task 7 is phase 2, task 8
is phase 3 and tasks 9 to 11 are phase 4.

## Phase 0: toolchain and development environment

Goal: a pinned, verified toolchain and a way to build and run 68000 code on the
reference machine, repeatably, with nothing depending on personal settings.

Done:

- [x] Hatari 2.6.1 pinned and built from source at the tagged commit.
- [x] TOS ROM pinned: EmuTOS 1.4, the 192 KB UK image, which boots in PAL.
- [x] Assembler chosen and pinned: rg-asm 0.14.35 (decided 2026-12-28), one
      dialect, fixed options that forbid instruction rewriting and turn every
      warning into an error.
- [x] One checked-in Hatari machine profile for the PAL 1040 STFM.
- [x] Host-side runner: starts Hatari from the profile, headless or in a
      window, inserts a floppy or starts a program, stops after a set number of
      frames, captures the display at exact frames, runs debugger commands, and
      keeps the log, the effective configuration and the exact invocation.
- [x] A minimal 68000 program is assembled to a GEMDOS program and to a raw
      binary, and the program runs in Hatari under the profile. This happens
      in the integration tests; the repository has no Atari-side sources yet.
- [x] Builds and captures are repeatable: same bytes on every run.
- [x] The assembler acceptance checklist of research section 7.1 is an
      automated test suite.

Open:

- [ ] **68000-only output is not fully enforced by the assembler.** rg-asm
      0.14.35 rejects every later-CPU instruction that was tried except four:
      `extb.l`, `move ccr,<ea>`, `link.l` and `chk.l` are assembled without a
      diagnostic. A test marked as expected-to-fail tracks this. The emulated
      CPU raises an illegal-instruction exception on all four, but the ROM
      quietly emulates `move ccr,<ea>`, so code that leaves the exception
      vectors to the ROM runs through it with no sign of trouble. To close
      the gap: report it to the authors and move the pin once fixed, or add
      an independent opcode check to the build.
- [ ] **The assembler's cycle counts are not Atari ST timings.** Its listing
      gives nominal 68000 figures. Measured in Hatari, a 19-instruction probe
      loop took 436 cycles where the listing's total said 416. Timing work
      must therefore measure in Hatari (phase 3 builds the tool for that).
- [ ] **Reference ROM** (research gap 3). EmuTOS is the only ROM that can be
      downloaded freely, so it is the working reference. Whether an original
      Atari TOS is added as a second reference is undecided; such an image
      would have to be supplied by its owner.

Dropped: the side-by-side comparison of rg-asm and vasm (research decision 3
and gap 4). The assembler was chosen directly; vasm is not installed.

Moved to phase 1, where there is first something to build: the disk-image
tool that M0 lists, and the build pipeline with its size reports, manifest and
build metadata (spec sections 6.3 and 6.4). No linker is needed: rg-asm writes
GEMDOS programs and raw binaries itself.

Details: `docs/toolchain.md` and `docs/hatari-testing.md`.

## Phase 1: bootable floppy

Goal: a 720 KiB floppy image that Hatari cold-boots into our own code, with no
desktop interaction (spec section 5, research section 3).

Done:

- [x] Boot-sector format verified before writing code: BIOS parameters, the
      `$1234` checksum and the conventional loader fields, from the references
      the research cites and from the source of the pinned ROM. All agree.
- [x] Disk-image builder: a standard 80-track double-sided FAT12 disk with the
      payload in a fixed, contiguous sector range. It refuses invalid input
      and checks the finished image.
- [x] Boot sector in position-independent assembly. It uses the conventional
      loader layout and the ROM's `Floprd`; a custom FDC loader is not needed
      (research decision 2). One correction to the research: the ROM does not
      act on the loader fields. The sector's own code has to do the loading.
- [x] No second-stage loader: loading, retries, error handling and payload
      validation fit into the boot sector with more than half of it free.
- [x] Manifest per image, with checksums, addresses, sizes, tool versions and
      source revision.
- [x] One build command, `npm run build`, from sources to image.
- [x] Machine state at entry measured and documented (input to research gap 7).
- [x] Failures are visible: a solid colour for each way loading can fail, and
      exception handlers of our own that leave a record of any crash.
- [x] Continuous integration: a GitHub Actions workflow that installs the
      pinned toolchain, runs the build and both test suites, and so boots the
      image in Hatari, for every pull request and every push to `main`.

Exit criteria, each covered by a test:

- [x] The image is a valid 720 KiB double-sided ST floppy, and its geometry and
      checksum are checked by tests.
- [x] A cold boot in Hatari reaches the custom entry point and shows it
      visibly, without the desktop appearing and without any input.
- [x] Repeated cold boots behave identically, and two builds from the same
      sources give the same image, byte for byte.

Details: `docs/boot-process.md`.

## Phase 2: standard low-resolution screen

Goal: a stable, ordinary 320 x 200, 16-colour display under our control, and
the image-comparison tooling every later phase relies on.

Done:

- [x] Low resolution, 50 Hz, an explicitly chosen screen base and all 16
      palette entries set by our own code. The change-over is timed with the
      ROM's frame counter; phase 3 replaces that with a VBL handler of our own.
- [x] Diagnostic test screen: colour bars, single planes, one-pixel patterns,
      diagonals, rulers, and a colour of its own for each edge. The host
      converts it to interleaved bitplanes, with unit tests for the patterns
      research section 4.2 lists.
- [x] Golden frames (spec section 16.2): captures are decoded and compared
      exactly, whole or by region. On failure the capture is kept and a
      difference image written.
- [x] Boot test from the floppy with a capture at a fixed frame, compared with
      its golden frame.

Exit criteria, each covered by a test:

- [x] The capture at the chosen frame matches its golden frame on every run.
- [x] A ten-minute run (30,000 frames) shows no instability: captures taken
      every 1,000 frames are identical.

Details: `docs/hatari-testing.md`, "Golden frames".

## Phase 3: timing and interrupts

Goal: know where in the frame the CPU is, and be able to measure what code
costs, before anything depends on it. The research adds this phase; the spec
folds it into its video work.

Work:

- [ ] VBL handler with a frame counter; verify the cadence against Hatari's own
      VBL count over a long run.
- [ ] Take over and restore vectors and MFP state cleanly; confirm the machine
      survives leaving the test and resetting (research section 5.3).
- [ ] A timer experiment (Timer B or similar), only if a later phase needs it.
- [ ] Timing measurement tool: run a routine in Hatari with its profiler and
      report the measured cycles per instruction and per routine, next to the
      assembler's nominal figures. Results are emulator measurements and are
      labelled as such (spec section 14.2).
- [ ] First cycle budget: measure a concrete raster routine including its
      interrupt overhead (research gap 5).

Exit criteria:

- The frame counter matches the emulator's frame count over a ten-minute run.
- A measured cycle count can be produced for any routine by one command.
- Entering and leaving a test leaves the machine in a working state.

## Phase 4: border removal

Goal: the spec's proof of concept (its section 8), the project's first
technical gate: a bootable test pattern on the largest stable display area
Hatari reproduces.

Work, each step as a standalone experiment that is not built into an engine
until it has repeatable results (research decision 5):

- [ ] Study known ST overscan routines and pick candidates for Hatari 2.6.x
      (research gap 1).
- [ ] Top border. Then bottom border.
- [ ] Left border. Then right border (research gap 2: does Hatari reproduce
      the chosen timing consistently?).
- [ ] Combined overscan, with the diagnostic pattern covering the whole area.
- [ ] Raster palette changes at known positions, once the display is stable.
- [ ] Repeat every experiment in each of the four GLUE/MMU wake-up states.
      A real STF powers on in one of them at random and the states shift
      border timings; Hatari defaults to state 3, which the profile pins.
      Neither planning document mentions this.
- [ ] For each technique, record the registers involved, the timing
      assumptions, the synchronisation method, the measured budget, and any
      Hatari setting it depends on (spec section 3.1).
- [ ] Measure and document the resulting display size. No overscan resolution
      is assumed beforehand.

Exit criteria (spec section 8.3):

- The image is valid and boots from cold without desktop interaction.
- The test pattern is stable and correctly positioned.
- Border removal behaves the same across at least 20 cold boots.
- A ten-minute run shows no crash, lockup or visible timing drift.
- Captures match their golden frames.
- All registers and timing assumptions are documented, as are the limitations
  specific to Hatari.

If some border cannot be removed reliably, that is recorded as the result: which
borders are open, which technique fails and why. Success is not claimed, and no
emulator-specific compensation is added (spec sections 3.1 and 8.3).

## Phase 5: engine foundation

Goal: the reusable base for effects. The research recommends freezing the video
interface only now, after the border experiments have shown what it must
support.

Work:

- [ ] Memory map with build-time reports; screen buffers chosen explicitly at
      run time rather than at fixed addresses (research section 10).
- [ ] Safe memory reclaim after boot (research gap 7).
- [ ] Startup and shutdown: stack, saved machine state, vectors.
- [ ] Effect contract before any effect API: register clobbers, stack rules,
      interrupt ownership, resource ownership (research section 10).
- [ ] Frame scheduler, effect lifecycle, basic sequencing.
- [ ] Screen and palette services, built on the phase 4 results.

Exit criterion: at least two standalone effects run one after the other without
corrupting machine state (spec M4).

## Phase 6: graphics and sound pipeline

Goal: assets and music can get into the demo, and their cost is known.

Work:

- [ ] Image converter to the interleaved planar format; palette tools.
- [ ] Font and texture pipeline; lookup-table generator.
- [ ] YM2149 register test as a small, independent program (research
      decision 6), with audio capture for regression checks.
- [ ] Choose a music player by quality, CPU cost and redistribution terms, and
      benchmark its worst case (research gap 6).
- [ ] Synchronise music and effects.

Exit criterion: a short sequence of effects runs with music and meets its
timing requirements (spec M5).

## Phase 7: demo production

Goal: the demo itself.

Work:

- [ ] Choose effects from the candidate lists (spec section 17). An effect is
      promised only after a standalone prototype has shown acceptable quality
      and measured speed.
- [ ] Graphics, fonts, music, transitions, final sequencing.
- [ ] Soak tests longer than ten minutes, covering transitions and music.
- [ ] Release package (spec section 20): sources, build scripts, asset tools,
      pinned toolchain information, Hatari configuration, the floppy image,
      checksums, hardware assumptions, test results, known limitations.

Exit criteria: the complete demo boots from the floppy in Hatari and runs from
beginning to end without intervention (spec M6), and the release states:

> Tested in Hatari using the documented Atari 1040 STFM PAL configuration.
> Physical Atari STFM hardware testing was not performed.

## Phase 8: demo in the browser

Goal: find out whether the compiled demo can be published on this repository's
GitHub Pages, running in the browser in NeoST
(<https://github.com/habib256/neost>), an Atari ST emulator with a WebAssembly
build, and publish it if so. Neither planning document has this; it was added
on 2026-12-28.

It had to wait for phase 2, so that there is an actual test screen to show. That
is there now. NeoST has not been looked into yet.

Research first:

- [ ] Can its WebAssembly build be embedded in a page of ours and start our
      floppy image by itself?
- [ ] Does the test screen boot in it and look the same as in Hatari? How
      accurate is its video timing, which the border removal of phase 4 will
      depend on?
- [ ] Which ROM does it need, and may we redistribute that ROM and the
      emulator itself?
- [ ] Does it run on GitHub Pages, which serves static files only and does not
      let a site set its own HTTP headers?
- [ ] Decide whether to go ahead, and record why.

Then, only if the answer is yes:

- [ ] A page that runs the image, with the emulator pinned like the other tools.
- [ ] Publish it from GitHub Actions, using the image built from `main`.

Exit criteria: either the published page boots the image and shows the test
screen, or the reason it cannot is recorded here.

Hatari remains the reference. How the demo behaves in the browser is not a test
result, and nothing is changed in the demo to suit another emulator.

## Research gaps

The seven gaps of research section 13, and where each is settled:

| # | Gap | Settled in | State |
|---|---|---|---|
| 1 | Which border-removal routines suit Hatari 2.6.x | Phase 4 | Open |
| 2 | Does Hatari reproduce left/right border timing consistently | Phase 4 | Open |
| 3 | Which TOS ROM is the reference | Phase 0 | EmuTOS 1.4 UK in use; second ROM undecided |
| 4 | Which assembler gives the best agent experience | Phase 0 | Closed: rg-asm chosen, comparison dropped |
| 5 | Usable cycle budget for the first raster routine | Phase 3 | Open |
| 6 | Which YM2149 player | Phase 6 | Open |
| 7 | Safest way to reclaim memory after boot | Phase 5 | Open; the state at entry is measured |

Found while building the environment, and not in either document:

| Finding | Affects | Handled in |
|---|---|---|
| Four 68010/68020 instruction forms pass the assembler unflagged, and the ROM hides one of them at run time | All assembly | Phase 0, open |
| The assembler's cycle figures are nominal, not ST bus timings | All timing work | Phase 3 |
| GLUE/MMU wake-up states shift border timings | Border removal | Phase 4 |

## Risks

The spec's risk table (its section 18) stands. Two risks weigh more now that
the toolchain is known:

- **A young assembler.** rg-asm changes fast: three releases on 2026-12-28
  alone. The pin and the acceptance tests protect the build; every new version
  has to pass the whole suite before the pin moves. Older releases have so far
  stayed downloadable, but that is the vendor's choice.
- **Hatari is the only judge.** Every timing result is an emulator
  measurement. Nothing in this project may be described as validated on
  physical hardware.
