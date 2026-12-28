# Atari STFM Demo Development Environment

## Engineering specification for an AI-assisted, hardware-faithful PAL demo

**Status:** Initial engineering specification\
**Target:** Atari 1040 STFM, PAL\
**Primary execution environment:** Hatari\
**Distribution target:** Bootable 720 KB floppy disk image\
**Primary implementation language:** Motorola 68000 assembly\
**Document purpose:** Give a coding agent a concrete plan for building
the development environment, validating a border-removal proof of
concept, and establishing a reusable foundation for a complete Atari ST
demo.

------------------------------------------------------------------------

## 1. Project objective

Build an AI-assisted development environment and reusable demo engine
for producing a technically ambitious Atari ST demo that runs within the
capabilities of an original, unexpanded Atari 1040 STFM.

The project should use modern development tools, automation,
asset-generation workflows and coding models, but the demo itself must
execute on the emulated Atari hardware. The host computer may be used to
generate assets, calculate lookup tables, assemble and link code, run
the emulator, capture output and analyse results. It must not perform
real-time rendering or audio generation on behalf of the demo.

The initial engineering objective is not to create a complete demo. It
is to prove that the toolchain can produce a bootable floppy image which
starts directly into custom code, takes control of the machine, and
displays a stable borderless PAL image in Hatari's original-ST
configuration.

The project should then grow into a reusable engine and a collection of
independently testable effects.

### 1.1 Guiding principles

1.  **Hardware fidelity over convenience.** Do not use STe, Mega ST, TT,
    Falcon, accelerator, extended-memory or emulator-only capabilities.
2.  **Hatari is the reference platform.** There is no physical STFM
    available for validation. Hatari compatibility is therefore the
    acceptance authority for this project, while physical-hardware
    compatibility remains an unverified goal.
3.  **Assembly where timing and hardware control matter.** Use 68000
    assembly for startup, interrupts, raster effects, video timing,
    low-level sound and performance-critical rendering.
4.  **Host-side tools are permitted for offline work.** Graphics
    conversion, texture generation, lookup-table generation, music
    compilation and binary packaging may run on the development machine.
5.  **Every effect must have a measurable budget.** Track CPU time,
    memory use, frame rate, disk footprint and any hardware assumptions.
6.  **Build reproducibly.** A clean checkout must be able to produce the
    same disk image from the same source and toolchain versions.
7.  **No speculative hardware behaviour.** Experimental techniques must
    be isolated, documented and tested independently before being used
    in a production effect.

------------------------------------------------------------------------

## 2. Fixed target hardware

The initial target profile is deliberately narrow.

  Component          Required target
  ------------------ -------------------------------------------------------
  Machine            Atari 1040 STFM
  CPU                Motorola 68000, nominally 8 MHz
  RAM                1 MiB
  Video              Original ST Shifter
  Video timing       PAL, approximately 50 Hz
  Sound              YM2149 PSG
  Floppy             Standard double-sided, double-density 3.5-inch format
  Disk capacity      720 KB, 80 tracks, 2 sides, 9 sectors per track
  Operating system   TOS ROM supplied by the emulator configuration
  Expansions         None
  Accelerator        None
  Blitter            Do not assume one
  DMA sample audio   Not available; do not use STe DMA audio

The STFM has the YM2149 sound generator and the ST's standard video
hardware. Do not assume STe features such as the enhanced palette,
hardware scrolling, DMA sample playback or additional video modes.

### 2.1 PAL baseline

PAL is the initial and mandatory development baseline. The demo should
target a 50 Hz presentation cadence.

The engine must distinguish between: - the video refresh cadence; - the
logical effect update cadence; - the music player's tick cadence; and -
any raster-synchronised code running within a frame.

Do not assume that an effect gets the entire frame's CPU time. Interrupt
handlers, music playback, screen copying, effect updates and raster
routines all consume the same CPU budget.

NTSC compatibility is explicitly out of scope for the first release. The
architecture should avoid unnecessary PAL-specific assumptions outside
the timing layer, but PAL is the only acceptance target.

------------------------------------------------------------------------

## 3. Definition of borderless

"Borderless" means removing the normal ST display borders so that the
visible picture occupies the maximum stable display area obtainable
using the original ST video hardware and the selected Hatari ST
configuration.

This is not equivalent to changing the host emulator window to
fullscreen. The demo must manipulate the emulated ST video hardware.

The work should be split into independently testable stages:

1.  **Normal low-resolution baseline:** Verify stable 320 × 200,
    16-colour output.
2.  **Top-border removal:** Establish a stable picture extending into
    the top border.
3.  **Bottom-border removal:** Extend the picture into the lower border.
4.  **Horizontal border removal:** Investigate left and right border
    removal.
5.  **Combined overscan:** Integrate the techniques and establish a
    stable expanded display.
6.  **Raster palette control:** Add palette changes at known horizontal
    or vertical positions, only after the underlying display timing is
    reliable.

The precise pixel dimensions and usable display area must be measured
and documented from the actual Hatari configuration and implementation.
Do not hard-code an assumed overscan resolution before the proof of
concept has established it.

### 3.1 Border-removal caution

ST border removal is timing-sensitive and can rely on undocumented or
model-dependent behaviour. The implementation must not assume that a
technique works merely because it is described in an old article or
works in a different emulator configuration.

For every technique: - record the hardware registers involved; - record
the timing assumptions; - identify any synchronisation loop or interrupt
dependency; - measure the execution budget; - test repeatability over
long runs; - record whether Hatari requires a particular compatibility
or cycle-exact setting.

If Hatari does not reproduce a particular behaviour reliably, isolate
the technique and document the limitation rather than silently
compensating with emulator-specific code.

------------------------------------------------------------------------

## 4. Development architecture

Use a modular repository with a small low-level engine and independently
buildable effects.

Suggested initial layout:

``` text
atari-st-demo/
├── README.md
├── SPEC.md
├── LICENSE
├── docs/
│   ├── hardware-profile.md
│   ├── toolchain.md
│   ├── boot-process.md
│   ├── video-timing.md
│   ├── border-removal.md
│   ├── memory-map.md
│   ├── hatari-testing.md
│   └── effect-interface.md
├── src/
│   ├── boot/
│   │   ├── bootsector.s
│   │   └── loader.s
│   ├── engine/
│   │   ├── startup.s
│   │   ├── shutdown.s
│   │   ├── memory.s
│   │   ├── video.s
│   │   ├── palette.s
│   │   ├── interrupts.s
│   │   ├── timing.s
│   │   ├── input.s
│   │   └── sound/
│   ├── effects/
│   │   ├── test-pattern/
│   │   ├── plasma/
│   │   ├── tunnel/
│   │   ├── vector/
│   │   ├── rotozoom/
│   │   ├── scroller/
│   │   └── raster/
│   └── demo/
│       ├── sequence.s
│       └── main.s
├── assets/
│   ├── graphics/
│   ├── fonts/
│   ├── textures/
│   └── music/
├── tools/
│   ├── asset-converter/
│   ├── table-generator/
│   ├── disk-builder/
│   ├── emulator/
│   └── capture/
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── golden-frames/
│   └── manifests/
├── build/
└── scripts/
```

The structure may be adjusted when implementation begins, but keep
hardware-specific code separate from effects and host-side tooling.

### 4.1 Execution layers

The architecture should have five layers:

1.  **Boot layer:** Starts from the floppy and loads the main program.
2.  **Machine layer:** Owns CPU state, vectors, interrupts, video
    registers, PSG access and memory layout.
3.  **Engine layer:** Provides frame timing, effect scheduling,
    transitions, asset access and sound coordination.
4.  **Effect layer:** Implements individual visual or audio effects.
5.  **Host tooling layer:** Builds assets and binaries, constructs the
    disk image, launches Hatari, captures output and runs regression
    checks.

No host-side component may substitute for an Atari-side effect at
runtime.

------------------------------------------------------------------------

## 5. Boot and floppy strategy

The final deliverable must be a bootable floppy image, not merely a PRG
that is manually launched from the TOS desktop.

### 5.1 Disk format

Initial target: - 3.5-inch double-sided, double-density floppy image; -
80 tracks; - 2 sides; - 9 sectors per track; - 512 bytes per sector; -
nominal capacity 720 KB.

The disk image should be mountable by Hatari as a normal ST floppy. The
disk builder must validate its geometry and boot-sector contents.

### 5.2 Boot flow

Implement a small boot sector whose job is to establish a controlled
startup and load the main demo payload.

Expected flow:

1.  TOS ROM performs its normal reset and boot-device discovery.
2.  The floppy boot sector is loaded and accepted by the Atari boot
    process.
3.  Boot-sector code executes.
4.  The loader reads the remaining demo payload from the floppy.
5.  The loader validates the payload and transfers control to the demo
    entry point.
6.  The demo establishes its own stack, saves the machine state it needs
    to restore, installs its vectors and takes control of video and
    sound.
7.  The first screen is displayed.

The boot sector is size-constrained. Keep it minimal. Put disk loading,
error handling and payload validation in a second-stage loader if
required.

### 5.3 Boot-sector requirements

-   Follow the Atari ST boot-sector structure and checksum requirements.
-   Include a valid boot flag and checksum as required by the target
    boot process.
-   Avoid relying on undocumented boot-ROM behaviour.
-   Handle a failed or incomplete payload load cleanly where practical.
-   Do not overwrite memory used by the loader before it is no longer
    needed.
-   Document the exact memory addresses and assumptions used during
    startup.
-   Make the disk image reproducible.

The implementation agent must verify boot-sector details against
reliable Atari ST technical documentation before coding. Do not guess
checksum algorithms, sector ordering or BIOS/DOS call semantics.

### 5.4 Disk loading

For the initial proof of concept, a simple sector-based loader is
acceptable. A filesystem-aware loader is not required if the disk image
layout is fixed and documented.

The loader must: - know the payload's disk location and length; - load
the payload into a documented memory region; - detect read errors; -
avoid overwriting the stack, vectors, system variables or loader code
while they are still needed; - transfer control only after a successful
load.

The disk builder should generate a manifest containing payload size,
sector allocation, load address and entry address.

------------------------------------------------------------------------

## 6. Toolchain

Use a deterministic cross-development toolchain. The coding agent must
verify current availability, supported output formats and command-line
behaviour before committing the build system.

### 6.1 Assembly

Preferred direction: - VASM with a Motorola 68000 backend, using one
explicitly selected syntax dialect; - VLINK or another compatible linker
if the chosen output pipeline needs it; - a small, documented packaging
step to produce the Atari executable or raw payload.

Do not mix assembler dialects. Pick one dialect and enforce it
throughout the repository.

Assembly should be the authoritative implementation for: - boot and
startup code; - interrupt and exception handlers; - video register
manipulation; - raster synchronisation; - border removal; -
timing-critical rendering; - YM2149 access and timing-critical playback.

### 6.2 C compiler

A C cross-compiler targeting the Atari ST may be added for non-critical
tools or higher-level logic. It is optional and must not become a
dependency of the first border-removal proof of concept.

If C is introduced: - verify that the generated code targets a plain
68000; - verify ABI, calling convention and object format
compatibility; - inspect generated assembly for performance-critical
routines; - do not assume modern compiler defaults are compatible with
the target; - avoid runtime libraries that consume excessive memory or
require unsupported OS services.

### 6.3 Build outputs

The build system should produce: - standalone test PRGs where useful; -
raw binary payloads for the custom loader; - a bootable floppy image; -
map and symbol files; - disassembly listings; - size reports; - build
metadata including tool versions and source revision.

### 6.4 Reproducibility

Pin tool versions or record exact versions and checksums. Build scripts
must fail on missing tools rather than silently choosing a different
assembler or linker.

A clean build should: 1. generate offline assets and lookup tables; 2.
assemble and link code; 3. validate binary sizes and addresses; 4.
construct the floppy image; 5. validate disk geometry and boot-sector
checksum; 6. emit a manifest and checksums.

------------------------------------------------------------------------

## 7. Hatari configuration and automation

Hatari is the project's reference execution environment because no
physical STFM is available.

### 7.1 Machine profile

Create one checked-in Hatari configuration profile representing:

-   machine: ST;
-   CPU: 68000;
-   memory: 1 MiB;
-   video: PAL;
-   no blitter assumption;
-   no STe, Mega ST, TT or Falcon features;
-   no CPU accelerator;
-   floppy A: the generated 720 KB disk image.

Use Hatari's documented configuration options. The build scripts should
not depend on a developer's personal Hatari preferences.

The project should record the Hatari version used for acceptance
testing. If a new Hatari version changes output or timing, run the
complete regression suite before adopting it.

### 7.2 Automation interface

Provide scripts or a small host-side runner capable of:

-   launching Hatari with the checked-in machine profile;
-   inserting the generated floppy image;
-   starting from a cold reset;
-   running for a specified number of frames or a specified duration;
-   capturing screenshots or video;
-   capturing audio where supported;
-   collecting emulator logs;
-   terminating the emulator cleanly;
-   reporting timeout or crash conditions.

Prefer documented Hatari command-line and control facilities. Avoid
brittle GUI automation where a supported command-line or remote-control
interface exists.

### 7.3 Capture conventions

For repeatable image comparison: - capture at known frame counts after
boot; - record the emulator version and configuration with each
capture; - preserve the raw capture; - avoid rescaling before
comparison; - keep a separate normalised copy for image-analysis tools
if needed; - account for host window borders and emulator overlays when
extracting the ST display.

The capture pipeline must not mistake the host emulator window for the
emulated display.

------------------------------------------------------------------------

## 8. Proof of concept: bootable border-removal test

This is the first major deliverable and the project's initial technical
gate.

### 8.1 Scope

Create a bootable floppy image that: 1. cold-boots in Hatari; 2.
executes the custom boot sector and loader; 3. enters the demo code
without showing the TOS desktop; 4. establishes a stable PAL video mode;
5. removes the top and bottom borders; 6. attempts left and right border
removal; 7. displays a deterministic test pattern across the resulting
display; 8. remains stable for at least ten minutes in Hatari; 9. can be
restarted repeatedly without requiring a manual emulator reset beyond a
normal cold boot.

### 8.2 Test pattern

Use a deliberately diagnostic image rather than an artistic effect.

The pattern should include: - distinct colour bands at each edge; -
horizontal and vertical markers; - alternating pixel patterns; - a
visible frame counter or changing marker, if it can be added without
disturbing raster timing; - colour regions that reveal incorrect palette
writes; - edge markers that make clipping and border instability
obvious.

Do not use a complex plasma or texture effect as the first border test.
The first objective is to prove stable video timing and display
geometry.

### 8.3 Acceptance criteria

The proof of concept is accepted when all of the following are true:

-   The disk image is a valid 720 KB, double-sided ST floppy image.
-   Hatari recognises it as bootable.
-   The demo starts from a cold boot without desktop interaction.
-   The test pattern is stable and correctly positioned.
-   The border-removal behaviour is repeatable across at least 20 cold
    boots.
-   It runs for at least ten minutes without a crash, lockup or visible
    timing drift.
-   The capture pipeline produces repeatable reference images.
-   The code documents all hardware registers and timing assumptions.
-   The project records any limitations specific to Hatari.

If full four-sided border removal proves unreliable in the selected
Hatari configuration, do not claim success. Record which borders are
removed, isolate the failing technique, and continue investigating.

------------------------------------------------------------------------

## 9. Memory management

The machine has 1 MiB of RAM, but not all of it is automatically
available to the demo. TOS, system variables, the boot process, screen
memory and any resident OS structures must be considered.

The demo should establish and document an explicit memory map after
startup.

The memory map must account for: - low-memory system structures; -
interrupt and exception vectors; - stack; - boot loader and temporary
loading buffers; - code and read-only data; - writable data and BSS; -
screen buffers; - effect-specific working memory; - music data and
player state; - generated lookup tables; - safety margin.

Do not assume the entire 1 MiB can be overwritten without consequence.
The startup code must decide whether to retain or reclaim
operating-system memory, and document the decision.

### 9.1 Screen buffers

The original ST screen memory layout and alignment requirements must be
respected. Screen addresses must be aligned as required by the Shifter.

The engine should initially use the simplest reliable screen
arrangement. Double buffering is optional and must be justified against
the available RAM and copy cost. Some raster effects may require direct
rendering or specialised buffer arrangements.

### 9.2 Memory reports

Every build should report: - code size; - data size; - BSS size; -
screen-buffer allocation; - music allocation; - effect working-memory
requirements; - peak estimated memory use; - remaining safety margin.

------------------------------------------------------------------------

## 10. Engine interfaces

The engine should support independent effects without forcing every
effect into an unsuitable abstraction.

A conceptual effect interface is:

``` c
effect_init(context);
effect_update(frame_or_tick);
effect_render(context);
effect_shutdown(context);
```

This is a design contract, not a requirement to implement the interface
in C. The final ABI may use assembly entry points and registers.

Each effect must declare: - required memory; - supported video mode; -
whether it owns the screen; - whether it uses interrupts; - whether it
performs raster synchronisation; - whether it uses the PSG; - expected
frame cost; - any required lookup tables; - whether it can be
interrupted or transitioned out safely.

### 10.1 Effect lifecycle

The engine should provide: - initialisation; - per-frame or per-tick
update; - rendering; - optional transition-in and transition-out; -
shutdown and resource release.

Effects must not silently leave altered interrupt vectors, palette
state, sound state or video registers behind. The engine should either
restore state between effects or explicitly transfer ownership to the
next effect.

### 10.2 Sequencing

A demo sequence should be data-driven where practical. It should
define: - effect order; - start and end conditions; - music position or
cue; - transition type; - any effect-specific parameters.

Avoid making the first engine depend on a complex scripting language. A
compact table of effect descriptors is sufficient.

------------------------------------------------------------------------

## 11. Video subsystem

The video subsystem should begin with a reliable standard ST
low-resolution mode and then add advanced behaviour behind explicit
interfaces.

### 11.1 Initial responsibilities

-   set and restore video mode;
-   configure screen base address;
-   initialise palette;
-   provide stable vertical synchronisation;
-   expose frame timing;
-   support test-pattern rendering;
-   coordinate raster routines;
-   record the active display geometry.

### 11.2 Advanced techniques to investigate

In increasing order of risk: 1. Palette cycling and per-frame palette
animation. 2. Vertical palette changes. 3. Horizontal raster palette
changes. 4. Top and bottom border removal. 5. Left and right border
removal. 6. Combined overscan. 7. Multiple raster bands and resolution
changes. 8. More exotic Shifter timing tricks.

Every advanced technique must have a standalone test program and a
documented Hatari result before it is integrated into the engine.

### 11.3 Palette and colour handling

The asset pipeline must understand the ST palette representation and the
actual colour precision available on the target. Host-side images must
be quantised deliberately rather than relying on arbitrary conversion.

For each converted asset, retain: - source image; - target dimensions; -
target palette; - quantisation method; - dithering method, if any; -
generated planar data; - conversion metadata.

------------------------------------------------------------------------

## 12. Graphics and asset pipeline

Host-side asset generation is encouraged. Runtime rendering must happen
on the emulated ST.

### 12.1 Supported asset classes

The initial converter should eventually support: - ST low-resolution
planar pictures; - fonts and scroller character sets; - tiles and
texture strips; - sprite-like graphics; - palette data; - precomputed
animation frames where memory permits; - lookup tables for mathematical
effects.

### 12.2 Conversion requirements

The converter must: - produce correct ST planar bitplane layout; -
respect target dimensions and palette limits; - provide deterministic
output; - support palette optimisation; - offer configurable
dithering; - report output size; - validate alignment and dimensions; -
include unit tests with known patterns.

Do not assume chunky pixel data can be copied directly to screen memory.
Implement and test the planar conversion independently.

### 12.3 Offline computation

It is acceptable to precompute expensive mathematical data on the
host: - sine and cosine tables; - perspective tables; - texture
coordinate tables; - palette cycles; - polygon edge data; - animation
sequences; - fixed-point constants.

The target must still perform the actual effect playback and any
required per-frame transformations.

Every precomputed table must have a documented numeric format, range,
precision and memory cost.

------------------------------------------------------------------------

## 13. Sound subsystem

The sound target is the STFM's YM2149 PSG.

Do not use STe DMA audio or assume hardware sample playback.

### 13.1 Initial sound objectives

-   establish safe PSG register access;
-   provide a deterministic initialisation and shutdown sequence;
-   support music playback;
-   synchronise music position and visual effect cues;
-   prevent effects from accidentally corrupting music playback state.

### 13.2 Music player

The music player should be selected or developed only after
confirming: - YM2149 compatibility; - plain ST compatibility; - 68000
compatibility; - memory footprint; - interrupt or timer requirements; -
CPU cost; - licensing and redistribution terms.

The engine should provide a small interface for music start, stop, tick
and position/cue queries.

### 13.3 Sample playback

Software sample playback through the PSG may be investigated as an
optional advanced technique. It must be treated as a CPU-intensive
technique with significant sound-quality and timing trade-offs, not as
equivalent to STe DMA audio.

The first proof of concept does not require music.

------------------------------------------------------------------------

## 14. Performance and timing discipline

The 68000 is responsible for all runtime effects. The engine must
measure and budget work rather than assume that an effect will fit.

### 14.1 Frame budget

At 8 MHz and approximately 50 frames per second, the theoretical CPU
time is approximately 160,000 clock cycles per video frame. This is only
a rough upper bound. Actual usable time is lower once display timing,
interrupts, music playback, synchronisation and other engine work are
accounted for.

Do not treat 160,000 cycles as an available rendering budget.

### 14.2 Measurement

For each effect: - measure or estimate cycles per frame; - identify
worst-case paths; - record memory bandwidth and screen writes; - account
for interrupt execution; - test with music enabled; - test transitions
and peak-load frames; - record missed-frame or timing failures.

Where possible, use emulator debugging and profiling facilities,
supplemented by static instruction-cycle analysis. Emulator profiling
results must be labelled as emulator measurements, not proof of physical
hardware timing.

### 14.3 Fixed-point arithmetic

Prefer fixed-point arithmetic for runtime mathematical effects unless
floating-point emulation is demonstrably affordable. Define fixed-point
formats explicitly and test overflow, rounding and range behaviour.

------------------------------------------------------------------------

## 15. Coding-agent workflow

The project is intended to be developed with a coding model or agent.
The repository must make it difficult for the agent to produce code that
violates the hardware target.

### 15.1 Agent rules

The agent must: - treat the hardware profile in this document as
authoritative; - use only the 68000 instruction set; - never introduce
STe, TT or Falcon registers or features; - avoid undocumented
assumptions unless they are isolated as experiments; - keep
timing-sensitive code in assembly; - document register clobbers and
calling conventions; - document memory use; - build and run tests after
changes; - provide disassembly or cycle analysis for critical
routines; - never claim physical-hardware validation.

### 15.2 Incremental tasks

The agent should work in small, verifiable tasks: 1. toolchain discovery
and pinned setup; 2. minimal 68000 program; 3. Hatari machine profile;
4. disk-image builder; 5. boot-sector validation; 6. second-stage
loader; 7. bootable test pattern; 8. vertical timing and palette test;
9. top and bottom border experiments; 10. horizontal border experiments;
11. integrated border-removal proof of concept.

Each task should have a test and an explicit acceptance result.

### 15.3 Code review expectations

For low-level code, require: - source comments describing hardware
interactions; - register and memory side-effect documentation; - stack
usage; - interrupt safety; - cycle estimates for critical paths; -
explicit assumptions about PAL timing; - a corresponding test where
practical.

AI-generated assembly must be reviewed through build output,
disassembly, emulator execution and regression tests. Compilation alone
is not validation.

------------------------------------------------------------------------

## 16. Automated testing and regression

### 16.1 Test categories

**Build tests** - clean build succeeds; - no unresolved symbols; -
output sizes remain within limits; - disk image geometry is valid; -
boot-sector checksum is valid.

**Boot tests** - cold boot succeeds; - loader reaches the demo entry
point; - no desktop interaction is required; - repeated boots behave
consistently.

**Visual tests** - expected display mode is active; - border test
markers appear in expected positions; - no unexpected blanking or
clipping; - reference captures remain stable.

**Timing tests** - no lockups during long runs; - frame cadence is
stable; - raster effects remain aligned; - music and effects do not
cause timing regressions.

**Audio tests** - PSG is initialised correctly; - audio output is
present where expected; - music playback does not destabilise video; -
capture output is repeatable enough for regression checks.

### 16.2 Golden frames

Store reference captures for deterministic milestones. Compare new
captures against the references using: - exact comparison where output
should be deterministic; - per-pixel difference metrics where minor
capture variation is expected; - region-based comparison for border and
palette tests; - visual inspection for changes that cannot be reliably
classified automatically.

A failed comparison should retain the new capture and generate a
difference image.

### 16.3 Long-run tests

The border-removal proof of concept must run for at least ten minutes.
Later production builds should have longer soak tests, including
transitions and music playback.

------------------------------------------------------------------------

## 17. Future demo effects

These are candidate effects, not commitments. Prioritise them based on
visual impact, feasibility and measured performance on the target.

### 17.1 Initial candidates

-   plasma;
-   sine scroller and custom bitmap fonts;
-   rotating wireframe objects;
-   filled vector polygons;
-   tunnel effects;
-   rotozoom;
-   palette-cycled images;
-   raster bars and copper-like palette effects;
-   landscape or starfield effects;
-   fullscreen still pictures with carefully optimised palette use.

### 17.2 More ambitious candidates

-   texture-mapped or shaded polygon effects;
-   high-colour apparent imagery using raster palette manipulation;
-   complex overscan scenes;
-   multiple independently animated raster regions;
-   fast transitions between display modes;
-   tightly synchronised visual sequences and YM2149 music.

Do not promise a particular effect until a standalone prototype
demonstrates acceptable quality and speed.

------------------------------------------------------------------------

## 18. Risks and mitigations

  -----------------------------------------------------------------------
  Risk                    Impact                  Mitigation
  ----------------------- ----------------------- -----------------------
  Hatari differs from     Hardware compatibility  Use conservative
  physical STFM behaviour cannot be guaranteed    techniques, document
                                                  emulator assumptions,
                                                  avoid claims of
                                                  physical validation

  Border removal is       Unstable or clipped     Develop isolated tests,
  timing-sensitive        display                 use cycle analysis, pin
                                                  Hatari version

  Boot-sector size is     Loader becomes fragile  Use a minimal first
  insufficient                                    stage and second-stage
                                                  loader

  Memory is overcommitted Corruption or crashes   Maintain a memory map
                                                  and build-time reports

  AI generates invalid or Incorrect output or     Assemble, disassemble,
  inefficient assembly    missed timing           inspect and benchmark
                                                  every critical routine

  Toolchain output        Non-reproducible builds Pin versions and record
  changes                                         checksums

  Emulator automation is  Unreliable regression   Prefer documented
  brittle                 tests                   command-line/control
                                                  interfaces

  Effect integration      Later effects break     Define lifecycle and
  causes state leakage                            hardware-state
                                                  ownership

  Music consumes too much Visual timing failures  Profile player
  CPU                                             independently and
                                                  budget its worst-case
                                                  cost
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 19. Deliverables and milestones

### Milestone 0 --- Toolchain verification

Deliver: - documented assembler, linker and disk-image tools; - pinned
versions; - reproducible minimal build; - Hatari
installation/configuration instructions; - a minimal 68000 executable
that runs in Hatari.

Acceptance: - clean checkout builds the same minimal artifact; - Hatari
starts the artifact under the target machine profile.

### Milestone 1 --- Bootable floppy

Deliver: - boot sector; - second-stage loader if required; - disk-image
builder; - boot manifest; - bootable 720 KB image.

Acceptance: - cold boot reaches custom code in Hatari without desktop
interaction.

### Milestone 2 --- Standard video test

Deliver: - stable standard low-resolution mode; - test-pattern
renderer; - screen and palette setup; - screenshot capture automation.

Acceptance: - repeatable output and no instability during a ten-minute
run.

### Milestone 3 --- Border-removal research

Deliver: - separate top, bottom, left and right border experiments; -
timing documentation; - Hatari configuration notes; - stable combined
implementation where supported.

Acceptance: - reproducible borderless test image in Hatari, with
limitations clearly documented.

### Milestone 4 --- Reusable engine foundation

Deliver: - startup and shutdown; - memory map; - frame scheduler; -
effect lifecycle; - palette and video services; - basic sequencing.

Acceptance: - at least two standalone effects can run sequentially
without corrupting machine state.

### Milestone 5 --- Graphics and sound pipeline

Deliver: - planar asset converter; - palette tools; - lookup-table
generator; - YM2149 player integration; - music/effect synchronisation.

Acceptance: - a short sequence of effects runs with music while meeting
timing requirements.

### Milestone 6 --- Demo production

Deliver: - selected effects; - graphics and fonts; - music; -
transitions; - final sequencing; - bootable disk image.

Acceptance: - complete demo boots from floppy in Hatari and runs from
beginning to end without manual intervention.

------------------------------------------------------------------------

## 20. Definition of done

The project is complete when it produces a reproducible, bootable 720 KB
floppy image for an Atari 1040 STFM PAL configuration, which starts
directly into a polished demo, uses only original STFM capabilities, and
runs reliably in the pinned Hatari reference environment.

The final release must include: - source code; - build scripts; -
asset-conversion tools; - pinned toolchain information; - Hatari
configuration; - bootable floppy image; - checksums; - documentation of
hardware assumptions; - automated test results; - known limitations.

The release must explicitly state:

> Tested in Hatari using the documented Atari 1040 STFM PAL
> configuration. Physical Atari STFM hardware testing was not performed.

------------------------------------------------------------------------

## 21. Immediate implementation instructions

Do not start by implementing a plasma, tunnel, music player or complete
demo sequence.

Start with Milestone 0 and Milestone 1: 1. verify the assembler, linker
and disk-image tooling; 2. create the repository and reproducible build;
3. create a minimal 68000 program; 4. create and validate a boot sector;
5. build a 720 KB floppy image; 6. boot it in Hatari; 7. prove that
control reaches the custom demo entry point.

Then implement the standard video test and begin border-removal
experiments.

**The first meaningful visual achievement is a stable, bootable,
borderless test pattern---not a collection of effects.** Once that is
working, the project has a sound technical foundation on which to build
a genuinely ambitious ST production.
