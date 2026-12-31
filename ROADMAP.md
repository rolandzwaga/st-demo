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
the next one does not start before that. Phase 9 is the one exception: it
depends only on phase 2, and no other phase waits for it. This follows the spec's own rule that
the first meaningful result is a stable, bootable, borderless test pattern and
not a collection of effects (spec section 21).

Last updated: 2026-12-29.

## Overview

| Phase | Goal | Spec | Research | Status |
|---|---|---|---|---|
| 0 | Toolchain and development environment | M0 | R0 | Done, with three open points |
| 1 | Bootable floppy | M1 | R1 | Done |
| 2 | Standard low-resolution screen | M2 | R2 | Done |
| 3 | Timing and interrupts | part of M2/M3 | R3 | Done |
| 4 | Border removal (the first technical gate) | M3, section 8 | R4 | Done |
| 5 | Engine foundation | M4 | R5 | Done |
| 6 | Graphics and sound pipeline | M5 | R6 | Done |
| 7 | A dubstep track on the YM2149 (experiment) | - | - | Done |
| 8 | Demo production | M6 | R7 | Done |
| 9 | Demo in the browser | - | - | Published |
| 10 | A faster music player | - | - | Done |
| 11 | Sampled bass and drums | - | - | Done |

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
      would have to be supplied by its owner. The integration tests can be run
      with one, and pass with TOS 1.00 and 1.04 UK (`docs/hatari-testing.md`).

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
      payload in fixed sectors. It refuses invalid input and checks the finished
      image.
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

Work, done on 2026-12-28:

- [x] VBL handler with a frame counter: `src/engine/interrupts.s`.
- [x] Take over and restore the vector and the MFP state. The machine survives
      both returning to the ROM and a reset, soft or hard.
- [x] Timing measurement tool: `npm run measure`.
- [x] First cycle budget: one interrupt per scanline with one colour change takes
      158 of the 512 cycles (research gap 5).
- [ ] A timer experiment (Timer B or similar): left out, because nothing needs it
      yet. Phase 4 did not need it either.

Exit criteria, all met in Hatari:

- The frame counter matches the emulator's frame count over a ten-minute run.
- A measured cycle count can be produced for any routine by one command.
- Entering and leaving a test leaves the machine in a working state.

Two results phase 4 has to take into account: an interrupt alone places a colour
change only to within 20 cycles, and no two boots start the demo at exactly the
same cycle. Details: `docs/timing.md`.

## Phase 4: border removal

Goal: the spec's proof of concept (its section 8), the project's first
technical gate: a bootable test pattern on the largest stable display area
Hatari reproduces.

Work, done on 2026-12-28:

- [x] Known ST overscan routines studied; Alien's and Flix's serve as the basis
      (research gap 1).
- [x] Top, bottom, left and right border, each as a standalone experiment
      (research gap 2: Hatari reproduces the timing consistently).
- [x] Combined overscan, with the diagnostic pattern covering the whole area.
- [x] Raster palette changes at known positions: a bar with a colour per line.
- [x] Everything repeated in each of the four GLUE/MMU wake-up states. A real STF
      powers on in one of them at random and the states shift border timings.
      Neither planning document mentions this. One and the same code works in all.
- [x] Registers, timing assumptions, synchronisation, budget, margins and the
      dependence on Hatari recorded.
- [x] Resulting display size measured: 412 x 274 visible pixels in Hatari.
- [x] The disk boots into it.
- [x] CI keeps every built image, and makes a release after a merge to `main` if the
      image has changed (added on 2026-12-28).

Exit criteria (spec section 8.3), each covered by a test in Hatari:

- [x] The image is valid and boots from cold without desktop interaction.
- [x] The test pattern is stable and correctly positioned.
- [x] Border removal behaves the same across 20 cold boots, started in different
      seconds (`docs/timing.md`).
- [x] A ten-minute run shows no crash, lockup or visible timing drift.
- [x] Captures match their golden frames.
- [x] All registers and timing assumptions are documented, as are the limitations
      specific to Hatari.

One of these limitations matters for real hardware: Hatari does not show what the
stabiliser is for, so whether it does its work is untested. Details:
`docs/borders.md`.

## Phase 5: engine foundation

Goal: the reusable base for effects. The research recommends freezing the video
interface only now, after the border experiments have shown what it must
support.

Work, done on 2026-12-28:

- [x] Memory map with build-time reports. An effect gets one block of memory of a
      size known at build time, so no address is fixed and no allocator is needed.
- [x] Safe memory reclaim after boot (research gap 7): the ROM's screen is taken,
      its low memory is left alone until somebody needs it.
- [x] Startup: stack, vectors, saved interrupt state. There is no shutdown: the
      demo runs until the machine is switched off or reset. Giving the interrupts
      back still works and is tested (phase 3).
- [x] Effect contract: registers, stack, interrupts, who owns what.
- [x] Frame scheduler that notices missed frames, effect lifecycle, and a sequence
      in a table.
- [x] Screen and palette services. Borders are open by choosing the interrupt
      handler; one set of open borders per program so far.

Exit criterion, met in Hatari and covered by a test: two standalone effects run one
after the other for ten minutes without corrupting machine state (spec M4). In
twenty rounds vectors, interrupt masks and video mode stay the same, no frame is
missed, and every capture is exactly as computed.

Details: `docs/engine.md`.

## Phase 6: graphics and sound pipeline

Goal: assets and music can get into the demo, and their cost is known.

Work:

- [x] Image converter to the interleaved planar format; palette tools.
- [x] Font and texture pipeline; lookup-table generator.
- [x] YM2149 register test as a small, independent program (research
      decision 6), with audio capture for regression checks.
- [x] Choose a music player by quality, CPU cost and redistribution terms, and
      benchmark its worst case (research gap 6): our own, then 612 cycles in every
      frame. Others were compared by what their authors say, not measured.
- [x] Synchronise music and effects.

Exit criterion, met in Hatari on 2026-12-28 and covered by a test: a short sequence
of effects runs with music and meets its timing requirements (spec M5). In twenty
rounds of the tune the effects stay on the same frame of it, and none is missed.

Details: `docs/graphics.md` and `docs/sound.md`.

## Phase 7: a dubstep track on the YM2149

Goal: find out whether a convincing dubstep track can be made on this chip. An
experiment, added on 2026-12-28; neither planning document has it.

The style lives on what the YM2149 lacks: deep, moving bass and heavy drums. The
chip has three square waves, one noise source and one envelope.

Work:

- [x] Try out the sounds on their own first: a wobble bass (volume, pitch and
      the envelope as a second oscillator), sub bass, kick, snare, hi-hats.
- [x] Find out how far one set of register values per frame gets: far enough, so
      timer effects were not tried. A timer interrupt could not be served while the
      borders are open.
- [x] Compose the track: about 140 beats a minute, half-time drums, a build-up
      and a drop. Original, so that it can be published with the demo.
- [x] Play it in the demo, recorded from Hatari for listening.
- [x] A person has listened to it: it stays.

Exit criterion, met on 2026-12-28: the track plays from the floppy in Hatari with
the effects running, without a missed frame, which a test covers, and a person who
has listened to it decides whether it is good enough for the demo. It is.

Details: `docs/sound.md`.

## Phase 8: demo production

Goal: the demo itself.

Work:

- [x] Choose effects from the candidate lists (spec section 17): a title with two moving lights and a
      sine scroller, two tunnels, a starfield with a cross in it, and a plasma with a new
      palette in every line and a text as its shadow. All have all borders open. Each was measured
      before it went in.
- [x] Graphics, fonts, music, transitions, final sequencing. The sequence follows the
      tune of phase 7. The parts fade out and in.
- [x] The letters of the title are beamed onto it, in the time that was left before the first line.
- [x] After the cross in the stars the same cross, solid, 50 pictures a second (`docs/vectors.md`).
- [x] A crash that is none: bombs become crosses, these become pentagrams, and the pentagrams are the pixels of a
      turning cross, 50 pictures a second (`docs/effects.md`).
- [x] A loading screen, shown while the rest loads.
- [x] A flight over a landscape with a river of lava, 25 pictures a second, between the title and the first
      tunnel. The ST computes the land itself, in the dark (`docs/landscape.md`).
- [x] Everything packed, which makes loading more than 8 seconds shorter (`docs/packing.md`).
- [x] A logo and a font for Spirits of Doom, drawn by code. The font is in a style learnt from Tanis of
      The Carebears; the logo was too at first, and is now of folded steel, a design of its own.
- [x] Soak test longer than ten minutes, covering transitions and music: eight
      rounds of the demo, without a lost frame.
- [x] Release package (spec section 20). The sources, build scripts, asset tools, pins
      and Hatari configuration are the repository at the release's commit. The floppy
      image and its checksums are attached to the release. Hardware assumptions and
      known limitations are in `docs/borders.md` and `docs/effects.md`. The test results
      are the CI run of that commit.

Exit criteria, met on 2026-12-29: the complete demo boots from the floppy in Hatari and
runs from beginning to end without intervention (spec M6), and the release states:

> Tested in Hatari using the documented Atari 1040 STFM PAL configuration.
> Physical Atari STFM hardware testing was not performed.

Details: `docs/effects.md`.

## Phase 9: demo in the browser

Goal: publish the compiled demo on this repository's GitHub Pages, running in
the browser in NeoST (<https://github.com/habib256/neost>), an Atari ST emulator
with a WebAssembly build. Neither planning document has this; it was added on
2026-12-28.

Research, done on 2026-12-28 with NeoST 0.7.9. Decision: go ahead.

- [x] It can be embedded in a page of ours and starts our floppy image by itself.
- [x] The test screen boots in it and is identical to the golden frame, pixel for
      pixel.
- [x] It runs with the pinned EmuTOS ROM, and both may be redistributed (GPL).
- [x] It needs static files only, so GitHub Pages can serve it.
- [x] Its video timing is accurate enough for border removal: it opens all four.

Then:

- [x] A page that runs the image, with the emulator pinned like the other tools.
- [x] A GitHub Actions job that publishes it after every merge to `main`, using
      the image built and tested in the same run.
- [x] First publication, on 2026-12-28.
- [x] The page links to the latest release (phase 4).

Exit criterion: the published page boots the image and shows the test screen.

Hatari remains the reference. How the demo behaves in the browser is not a test
result, and nothing is changed in the demo to suit another emulator.

Details: `docs/web-page.md`.

## Phase 10: a faster music player

Goal: find out whether the player of phase 6 can be made faster. Added on
2026-12-28; neither planning document has it. It depends only on phase 6.

Before: 612 cycles in every frame, of which 472 went to writing the registers: 32
each, and 56 for the mixer. Now: 348, 43% less (both measured).

Work:

- [x] Look for faster ways to write the chip: `movep.l` writes two registers at
      once. It relies on the chip answering at `$8804` and `$8806`, for which
      Hatari's source is the reference.
- [x] See what a record laid out for the player saves, and what it costs in memory:
      32 bytes per frame instead of 16, made on the ST, 128 KiB for this tune.
      (Given back on 2026-12-30: the player puts the frames together from tables, in 732
      cycles, and the tune takes 33 KiB instead of 160. `docs/sound.md`.)
- [x] Measure each candidate with `npm run measure`: four ways to write the chip.

Exit criterion, met on 2026-12-28: the fastest of the versions measured that still
takes the same time in every frame. The border tests pass unchanged. The sound test
checks the same things, and knows the new layout.

Details: `docs/sound.md`.

## Phase 11: sampled bass and drums

Goal: a dubstep track that does not sound like the chip's own square waves. Added on
2026-12-29; neither planning document has it.

Work:

- [x] Find out what others do with this chip: sync-buzzer, SID voices, samples. Most of it needs
      timer interrupts, which cannot be served while the borders are open.
- [x] Compare candidates by ear, in recordings from Hatari: the track as it was, samples on one voice, and
      on two. A person chose two.
- [x] Play a sample in every line, in the tunnels and in the plasma, with all borders open, without
      drawing less.
- [x] Make the bass and the drums, and give the chip's voices what is left.
- [x] A voice before each drop, made from nothing, while the next part is prepared.

Exit criterion, met on 2026-12-29: in Hatari every frame of these effects has 313 samples, one per
line, and they are those that were made. The pictures still equal their models, and no frame is lost in
ten minutes.

Details: `docs/sound.md`.

## Phase 12: a part behind the plasma

Goal: a zoom into a pentagram that never ends, which turns into 666 inverted crosses. Added on 2026-12-30; neither
planning document has it.

- [x] A model on the PC of every frame, to look at before anything was written for the 68000.
- [x] 24 pictures in 12 screens, drawn while the zoom goes on.
- [x] The crosses on 8 screens in turn, and the counter.
- [x] 15 more bars of the tune.

Exit criterion, met on 2026-12-30: in Hatari some 330 frames from all of it equal the model, pixel by pixel, and no
frame is lost in ten minutes of the whole demo.

Details: `docs/effects.md`.

## Phase 13: the face in the dark

Goal: the crosses burn, and the last flame goes past an enormous face of stone, whose eyes open. Added on 2026-12-30; neither
planning document has it.

- [x] A prototype on the PC, with the limits of the ST.
- [x] The crosses burn along the curves in which they came, and the counter goes back.
- [x] The light on the face: 14 new colours in every line and frame, worked out while the line is displayed, with all borders open.
- [x] 18 more bars of the tune: it falls apart, and a heart is left.

Exit criterion, met on 2026-12-30: in Hatari some 360 frames of the face and 450 of the part before it equal their models, pixel by pixel,
and no frame is lost in ten minutes of the whole demo.

Details: `docs/effects.md`, `docs/sound.md`.

## Phase 14: the procession, and the wall that is no wall

Goal: monks without faces come out of a cathedral, and something presses against a wall from behind. Added on 2026-12-30; neither
planning document has it.

- [x] A prototype of both on the PC, with the limits of the ST.
- [x] The procession: a picture of the whole monitor that is new everywhere 14 times a second, with all borders open.
- [x] The wall: hands and a face press through it, with the routine of the face in the dark.
- [x] 30 more bars of the tune, and a player for tunes of up to 16,383 frames.
- [x] What is packed once stays packed in memory until its effect needs it.

Exit criterion, met on 2026-12-30: in Hatari some 330 frames of the procession and 240 of the wall equal their models, pixel by pixel,
and no frame is lost in ten minutes of the whole demo.

Details: `docs/effects.md`, `docs/sound.md`.

## Phase 15: every cycle once more

Goal: the same pictures from less code time, less memory and less of the disk. Added on 2026-12-30.

- [x] The unpacker takes 13 to 17% fewer cycles, and the packer knows what each piece costs it.
- [x] Only the memory that has to be empty is cleared.
- [x] The setups of the title, the tunnels, the stars, the face, the wall and the procession are faster.
- [x] 28 KiB more memory for new parts, 67 sectors fewer on the disk.

| Dark frames before | Were | Are |
|---|---|---|
| The title | 51 | 42 |
| The second tunnel | 50 | 27 |
| The stars | 39 | 36 |
| The face | 76 | 53 |
| The procession | 91 | 72 |
| The two parts of the wall | 62 and 65 | 44 and 46 |

Before the landscape, the first tunnel and the plasma a voice speaks, and before the other two parts there were only 12 and 16.

Tried, and left out: unpacking the monks where they are shown, with the picture before in front of it. That saves 15 more dark frames in a
round of four minutes, but takes 12 KB of memory for good. The routines that run in every frame have no loop left that is worth it: with open borders
every cycle of a line is planned, and the others have at least a seventh of their time to spare.

Exit criterion, met on 2026-12-30: in Hatari every picture that a model or a golden frame describes is the same, pixel by pixel, and no frame is
lost in ten minutes of the whole demo.

Details: `docs/packing.md`, `docs/engine.md`.

## Phase 16: the ending

Goal: the demo ends, and it does not end well. Added on 2026-12-30: "a proper ending. A sinister one, an unhappy one, an ending that results in horrible death", and
the last image is the logo of Spirits of Doom.

- [x] A lake of blood below a moon that is a skull, 320 x 272. Arms come out of it, notice you, and pull you in.
- [x] Below the surface: the moon gets smaller, and past you rise those who went before.
- [x] 666 becomes 667.
- [x] The logo: its blood runs out until only dead iron is left, and it opens its eyes.
- [x] A tune of its own, in which every sound is something that is seen.
- [x] After that nothing: the demo does not begin again.
- [x] Room for it: what the stars and the solid cross need is packed in memory, and what is over is used again.

Exit criterion, met on 2026-12-31: in Hatari, booted from the floppy image, every frame that was looked at is the same as that of the model, in all four wake-up
states. Ten minutes after the end the last picture is still there, and nothing is heard.

Details: `docs/ending.md`.

## Research gaps

The seven gaps of research section 13, and where each is settled:

| # | Gap | Settled in | State |
|---|---|---|---|
| 1 | Which border-removal routines suit Hatari 2.6.x | Phase 4 | Closed: `docs/borders.md` |
| 2 | Does Hatari reproduce left/right border timing consistently | Phase 4 | Closed: yes, in all four wake-up states |
| 3 | Which TOS ROM is the reference | Phase 0 | EmuTOS 1.4 UK in use; second ROM undecided |
| 4 | Which assembler gives the best agent experience | Phase 0 | Closed: rg-asm chosen, comparison dropped |
| 5 | Usable cycle budget for the first raster routine | Phase 3 | Measured: 158 of 512 cycles per scanline for one colour change |
| 6 | Which YM2149 player | Phase 6 | Closed: our own, which plays prepared register values (`docs/sound.md`) |
| 7 | Safest way to reclaim memory after boot | Phase 5 | Closed: the ROM's screen is taken, and its low memory from `$E84` on (`docs/engine.md`) |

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
