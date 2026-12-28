# Atari 1040 STFM Demo: Technical Research Notes

**Companion to:** `atari_stfm_demo_development_spec.md`\
**Target:** Atari 1040 STFM, PAL, 1 MiB, original ST chipset\
**Reference emulator:** Hatari\
**Research date:** 7 December 2026

## 1. Executive summary

The initial engineering specification is a good project outline, but
several details need to be made more precise before implementation.
Research confirms that the project is viable and that Hatari is a strong
reference environment: its documentation lists cycle-exact 68000
emulation, ST Shifter support, overscan effects for all borders in
colour modes, the 512-colour ST palette, YM2149 emulation,
debugger/profiler facilities, screenshots, audio recording and host
control through a FIFO or socket.

The most important conclusions:

1.  Use Hatari's `st` machine, 1 MiB RAM, 8 MHz 68000, PAL and colour
    monitor. Explicitly disable the optional ST blitter.
2.  The boot sector is executed by TOS after TOS has loaded it and
    checked its checksum. It is not the first code executed after
    power-on.
3.  An executable Atari boot sector has a 16-bit word checksum over the
    512-byte sector equal to `$1234`. It must be position-independent
    because TOS can load it at a variable address. The conventional
    Atari loader layout uses the OEM identifier `Loader` in bytes 2--7
    and documented loader fields.
4.  A 720 KiB double-sided floppy has 1,440 sectors: 80 tracks × 2 sides
    × 9 sectors × 512 bytes = 737,280 bytes.
5.  Standard ST low resolution is 320×200, four bitplanes, 16
    simultaneous palette entries selected from 512 possible RGB colours.
    Screen words are interleaved by plane; the four planes are not
    stored as four contiguous bitmaps.
6.  A nominal PAL low-resolution frame has 313 scanlines and 512 8 MHz
    CPU clock periods per scanline: 160,256 nominal clock periods per
    frame. This is not a usable render budget; memory contention,
    interrupts, music and raster code consume time.
7.  Hatari explicitly supports overscan effects on all borders in colour
    modes. It is a credible environment for the borderless proof of
    concept, but that does not prove that every physical-machine timing
    trick is reproduced identically.
8.  The proposed effect interface is a useful conceptual model, but
    should not become a rigid ABI before calling conventions, register
    clobbers, stack rules, interrupt ownership and hardware-state
    ownership are decided.
9.  Build a bootable diagnostic screen first, then test border removal
    independently. Avoid debugging the loader and raster timing at the
    same time.

The project can proceed without a physical STFM. The release must state
that it was tested in Hatari and not physically validated.

------------------------------------------------------------------------

## 2. Target profile: what "1040 STFM" means

### 2.1 Hardware profile

The Atari hardware specification describes the ST as an 8 MHz MC68000
system with 512 KiB or 1 MiB RAM, 32 KiB bitmap display memory, three
standard video modes and a YM2149 sound generator. The STFM adds
RF-modulator/composite-video circuitry to the standard colour ST family;
it does not add STe DMA audio or the STe's expanded palette.

  Item                      Project setting
  ------------------------- --------------------------------------
  Hatari machine            `st`
  CPU                       MC68000
  CPU clock                 8 MHz
  RAM                       1 MiB
  Monitor                   RGB / colour
  Video standard            PAL
  Video refresh             Approximately 50 Hz
  Shifter                   Original ST Shifter
  Palette                   16 registers; 512 selectable colours
  PSG                       YM2149
  Blitter                   Disabled
  STe DMA audio             Not present / not used
  STe 4096-colour palette   Not present / not used
  STe hardware scrolling    Not present / not used
  Falcon DSP / Videl        Not present / not used

Hatari's hardware feature matrix distinguishes ST from STe: standard ST
has 512 colour grades and a 16-entry maximum palette; STe has 4096
colour grades and stereo DMA audio. Hatari lists the ST blitter as an
optional add-on, not stock hardware. Disable it explicitly.

The STFM's RF modulator is irrelevant to a demo intended for the RGB
colour display path. Hatari's `st` profile models the standard ST family
rather than the analogue RF circuitry as a software feature.

Sources: - Atari Corporation, *Engineering Hardware Specification of the
Atari ST Computer System* (7 January 1986):
https://www.cpcwiki.eu/imgs/b/b1/Atari_ST\_-\_Hardware_Specification.pdf -
Hatari User's Manual: https://hatari.frama.io/doc/manual.html

### 2.2 PAL timing

The ST Video Modes reference gives standard PAL low/medium mode timing
as 313 scanlines per frame, 512 CPU clock periods per scanline at the
nominal 8 MHz clock, approximately 50 Hz frame rate and approximately
15.666 kHz horizontal sync.

`313 × 512 = 160,256` nominal CPU clock periods per frame.

This is consistent with the nominal 8 MHz clock and 50 Hz refresh. Do
not copy the earlier specification's rounded 160,000 as an exact frame
budget. More importantly, this product is not an available effect
budget. The Shifter and memory controller share RAM access with the CPU.
Display fetches and hardware timing affect memory access. Interrupt
code, music and raster code also consume cycles.

Recommended initial timing model: - VBL is the frame-level scheduling
boundary. - MFP Timer B / HBL-related techniques are experimental raster
mechanisms, not the default frame scheduler. - Use deterministic
VBL-driven timing for the first video program. - Measure or statically
estimate individual routines and retain a safety margin.

Sources: - Atari Wiki, *ST Video Modes*:
https://www.atari-wiki.com/index.php?title=ST_Video_Modes - Atari
Corporation hardware specification:
https://www.cpcwiki.eu/imgs/b/b1/Atari_ST\_-\_Hardware_Specification.pdf

------------------------------------------------------------------------

## 3. Boot process and floppy image

### 3.1 What executes the boot sector

On a normal ST with TOS in ROM, ROM-resident TOS performs initialisation
and floppy boot handling. It reads the boot sector, checks whether it is
executable, and transfers control to the sector's code when the checksum
is valid.

The boot sector is therefore not the first code executed after power-on.
It is the first custom code in the disk's boot path, after the ROM/TOS
boot process.

Consequences: - We do not need to replace reset vectors or write a
complete disk boot ROM. - The demo can still appear to boot directly,
without displaying the desktop. - TOS ROM version and boot behaviour
remain part of the emulator configuration. - The boot-sector code is
entered under the TOS boot process, so the exact startup state must be
measured and documented.

Sources: - *The Concise Atari ST Reference Guide*, Boot Sectors:
https://www.atarimania.com/documents/The_Concise_Atari_ST_68K_Prog_Ref_Guide.pdf -
Retrovirology, *How Atari bootsectors work?*:
https://www.retrovirology.ca/pages/HowBootsectorsWork-en.html

### 3.2 Boot-sector structure and checksum

A standard ST boot sector is 512 bytes. Its first part includes a
DOS-compatible BIOS Parameter Block (BPB). Atari-specific boot code and
loader parameters occupy the remaining area.

Relevant facts: - The boot sector must be position-independent because
the OS can load it into a buffer whose address is not fixed. - The
executable-sector checksum is the sum of the 256 16-bit words in the
sector, modulo 65536, equal to `$1234`. - The last word at offsets
`$1FE–$1FF` is the checksum correction word. - The conventional Atari
boot-loader layout uses the OEM identifier `Loader` at offsets
`$02–$07`. - The conventional loader fields include execution flag, load
mode, starting sector, sector count, load address and filename fields.

Do not confuse the BPB's little-endian DOS fields with the 68000's
native big-endian instruction/data representation. The disk BPB is
DOS-compatible and its multi-byte fields are little-endian.

The implementation should use a known-good boot-sector template or
verified documentation and unit tests. Do not invent a vague "boot flag"
field. The bootability mechanism is the executable boot-sector
convention and checksum; the OEM string and loader fields are part of
the conventional Atari loader layout.

Sources: -
https://www.retrovirology.ca/pages/HowBootsectorsWork-en.html -
https://www.atarimania.com/documents/The_Concise_Atari_ST_68K_Prog_Ref_Guide.pdf -
https://www.atarimania.com/documents/Atari-ST-Internals.pdf

### 3.3 720 KiB floppy geometry

The specified image geometry is correct:

-   80 tracks;
-   2 sides;
-   9 sectors per track;
-   512 bytes per sector;
-   1,440 sectors total;
-   737,280 bytes total (720 KiB).

Common BPB values documented for the standard double-sided format
include: - bytes per sector: 512; - sectors per cluster: 2; - reserved
sectors: 1; - FAT count: 2; - root directory entries: 112; - total
sectors: 1,440; - sectors per FAT: 5; - sectors per track: 9; - sides:
2.

The media descriptor is commonly shown as `$F9` for the standard
80-track, double-sided, 9-sector format. Confirm the exact BPB against
the chosen formatter and TOS version.

The earlier specification correctly calculated 720 KB geometry, but
should state 1,440 sectors / 737,280 bytes and include the BPB fields.
Use "720 KiB" when referring to the exact byte count.

### 3.4 Recommended loader design

Two approaches are viable.

**A. Conventional Atari boot-loader layout.** Populate the documented
loader fields so the conventional boot mechanism loads a fixed
contiguous sector range into a chosen address. This is the simplest
route if the format's constraints fit the payload.

**B. Custom position-independent sector loader.** Put a small program in
the 512-byte sector which uses boot-time disk services or direct
floppy-controller routines to load a second stage. This provides more
control but creates more code and more failure modes.

Recommendation: start with A if possible. It reduces custom floppy I/O
code and keeps the first proof of concept focused on video. Use B only
if the conventional mechanism cannot satisfy the payload layout or
startup requirements.

The loader must not overwrite its own code, stack, boot parameters or
destination buffer while loading. The final demo may reclaim OS memory,
but it should do so only after required TOS services and startup
structures are no longer needed.

------------------------------------------------------------------------

## 4. Memory and display layout

### 4.1 Standard ST video modes

The official Atari hardware specification defines:

  Mode          Resolution   Planes   Simultaneous palette entries
  ----------- ------------ -------- ------------------------------
  ST low         320 × 200        4                             16
  ST medium      640 × 200        2                              4
  ST high        640 × 400        1                     Monochrome

The palette has 16 registers. Each entry contains 3 bits each of red,
green and blue, giving 8 × 8 × 8 = 512 selectable colours. This is not a
512-colour simultaneous display mode.

### 4.2 Screen memory is interleaved planar data

The official hardware specification says display memory is configured as
logical planes interwoven by 16-bit words. In low resolution, the words
are interleaved in plane order. This is a key asset-pipeline detail.

Do not implement the low-resolution screen as four contiguous 8,000-byte
bitplanes. The physical ST layout is word-interleaved: - word for plane
0; - word for plane 1; - word for plane 2; - word for plane 3; - repeat
for the next group of 16 pixels.

The 32 KiB display allocation corresponds to the standard screen storage
size. A standard low-resolution line occupies 160 bytes, and the
200-line image occupies 32,000 bytes. The Atari hardware specification
describes the physical display-memory allocation as 32 KiB and the
active bitmap data as `0x7d00` bytes.

The converter should have unit tests using known pixel patterns: - one
pixel in each of the 16 palette indices; - horizontal colour bands; -
alternating pixels; - plane-isolation patterns; - first and last pixel
of a line; - first and last scanline.

Sources: - Atari Corporation hardware specification, §§3.1--3.2:
https://www.cpcwiki.eu/imgs/b/b1/Atari_ST\_-\_Hardware_Specification.pdf -
*Computes Technical Reference Guide*, low-resolution screen memory:
https://www.atarimania.com/documents/Computes_Technical_Ref_Guide_Atari_ST_Vol_one.pdf

### 4.3 Screen base alignment and memory ownership

The official hardware specification says display memory starts on a
256-byte half-page boundary in RAM. The exact base-address register
write sequence and address bit layout must be taken from hardware
register documentation and tested.

Do not hard-code the assumption that `$10000–$20000` is a permanently
reserved screen region. That is not a universal allocation contract for
a custom booted demo. The demo should choose and document its own screen
buffers after it has established which memory is safe to use.

The first 2 KiB of ST RAM is reserved for exception vectors and
supervisor stack/system use in the hardware memory map. TOS memory
variables expose physical top-of-memory and allocation information. If
the demo takes over the machine, it must make an explicit memory
ownership decision rather than overwrite low memory casually.

Sources: - Atari Corporation hardware specification, memory map:
https://www.cpcwiki.eu/imgs/b/b1/Atari_ST\_-\_Hardware_Specification.pdf -
Atari interrupt/system-variable reference:
https://www.atari-wiki.com/index.php?title=Pl2_INTERRUP.DOC

------------------------------------------------------------------------

## 5. Hardware registers and interrupts

### 5.1 Relevant hardware regions

The official hardware reference identifies these principal I/O regions:

  Address region     Function
  ------------------ -------------------------
  `$FF8000`          Configuration registers
  `$FF8200`          Display registers
  `$FF8400`          Reserved
  `$FF8600`          DMA / disk registers
  `$FF8800`          Sound registers
  `$FFFA00` onward   MFP 68901 registers
  `$FFFC00` onward   ACIA registers

These are memory-mapped hardware registers. Access width, byte lane and
alignment matter. The MFP's registers are byte-wide and appear at odd
addresses.

### 5.2 MFP interrupt model

The MC68901 MFP provides interrupt control and four timers. The Atari ST
uses the MFP for several system functions, including horizontal blank
counting and serial I/O.

The commonly documented ST timer assignments are: - Timer A:
general-purpose/end-user use in common configurations; - Timer B:
horizontal blank counter; - Timer C: 200 Hz system timer; - Timer D:
serial baud-rate generator.

This is a useful starting model, but exact timer ownership depends on
system software and how the demo takes over the machine. A demo that
replaces vectors or reprograms MFP registers must save the prior state
if it intends to restore the machine.

The MFP's interrupt sources are internally prioritised, while the MFP
presents an interrupt to the 68000 at level 6. The 68000 also has
separate autovector levels for VBL and HBL-related signals. Do not treat
all raster events as ordinary MFP interrupts.

### 5.3 Recommended interrupt strategy

For the initial engine: - use a simple VBL-driven frame counter; - do
not install Timer B or repeated HBL handlers until the basic video
program is stable; - keep interrupt handlers short; - avoid DOS/TOS
calls from interrupt handlers; - document which vectors and MFP bits are
owned; - save and restore state if the program exits to TOS (even if the
production demo normally resets).

For border removal and palette effects, add raster handlers only in
dedicated experiments. A missed or late raster event can shift the
display or corrupt later timing.

Sources: - Atari Corporation hardware specification, interrupt table:
https://www.cpcwiki.eu/imgs/b/b1/Atari_ST\_-\_Hardware_Specification.pdf -
*The Concise Atari ST Reference Guide*, MFP interrupt configuration:
https://www.atarimania.com/documents/The_Concise_Atari_ST_68K_Prog_Ref_Guide.pdf -
Atari Wiki, *Pl2 INTERRUP.DOC*:
https://www.atari-wiki.com/index.php?title=Pl2_INTERRUP.DOC

------------------------------------------------------------------------

## 6. Border removal and overscan

### 6.1 Feasibility in Hatari

Hatari's manual explicitly lists: - ST Shifter emulation; - overscan
effects for all borders in colour resolutions; - ST palette support; -
Spec512 mode support; - many raster effects.

It also provides a `--borders` option controlling whether ST/STE/Falcon
screen borders are shown for low/medium-resolution overscan demos.

This is strong evidence that Hatari is suitable for the project's
border-removal experiments. It is not proof that every physical-machine
overscan trick is modelled exactly. Hatari's own manual says its goal is
close hardware emulation, not a guarantee of perfect behaviour for every
undocumented timing sequence.

**Critical test setting:** Do not accidentally hide the emulated border
in Hatari's host display settings and mistake that for border removal.
For overscan development, enable the emulator's border display
(`--borders true`) so the output includes the border area that the demo
is attempting to convert into picture.

Sources: - Hatari User's Manual: https://hatari.frama.io/doc/manual.html

### 6.2 Recommended experimental decomposition

Build one test program per technique:

1.  Standard low-resolution colour screen with visible border.
2.  Stable VBL timing and colour marker.
3.  Top-border opening.
4.  Bottom-border opening.
5.  Left-border opening.
6.  Right-border opening.
7.  Combined overscan.
8.  Raster palette updates after border opening.
9.  Resolution changes during a scanline, if required by the chosen
    method.

For each test: - keep the code minimal; - document the register
sequence; - document cycle counts and synchronisation assumptions; -
capture multiple consecutive frames; - run for several minutes; - repeat
after cold boot; - compare Hatari versions if timing-sensitive behaviour
changes.

Do not start with a full-screen effect. A static edge-marker pattern
makes it much easier to see whether a border is actually being opened
and whether the Shifter fetch timing is stable.

### 6.3 Shifter pipeline and border output

The ST display is produced by a timed interaction between GLUE, memory
controller and Shifter. The Shifter fetches words and shifts pixel data
after a small pipeline delay. Border colour is not merely an unused
framebuffer area that can be painted with ordinary memory writes.

The implementation must use the ST hardware model and known
border-removal techniques, not assume a larger linear framebuffer. Some
overscan methods depend on carefully timed changes to display enable,
resolution or synchronisation behaviour.

Hatari's border support is encouraging, but a cycle-by-cycle test is
still required.

### 6.4 Spec512

Spec512 is an established ST technique for displaying more apparent
colours than the standard 16-entry palette by changing palette registers
during display. It does not make the hardware a 512-colour framebuffer.
The result depends on precise raster timing and visual content designed
around the technique.

Treat Spec512 as a later graphics technique, after stable overscan and
raster palette control have been proven.

Sources: - Hatari User's Manual:
https://hatari.frama.io/doc/manual.html - Atari hardware specification,
palette:
https://www.cpcwiki.eu/imgs/b/b1/Atari_ST\_-\_Hardware_Specification.pdf -
Atari Wiki, ST video modes:
https://www.atari-wiki.com/index.php?title=ST_Video_Modes

------------------------------------------------------------------------

## 7. Assembler and build-tool recommendations

### 7.1 `rg-asm` is a strong candidate

The current `rg-asm` project describes itself as a free universal Atari
680x0 assembler. Its documented features include: - compatibility with
several Atari assembler dialects, including VASM and Devpac; - built-in
linking to runnable PRG output; - raw binary output; - object output for
external linkers; - listing generation; - per-function cycle and
byte-cost reporting; - JSON metrics; - a language-server mode for modern
editors.

This makes it especially interesting for an AI-assisted project: cycle
and size reports can be fed into automated checks, and the LSP can help
the coding model navigate assembly source.

However, `rg-asm` is a newer tool than established assemblers. Before
making it the only toolchain dependency, build a small test suite
covering: - 68000-only instruction acceptance; - branch range
handling; - relocations; - raw binary output; - PRG output; -
include/incbin; - macros and conditionals; - symbol/listing output; -
cycle report correctness for the instructions used.

Pin a tested release and verify its published checksums.

Source: https://rg.atari.org/tools/rg-asm/

### 7.2 VASM as an established alternative

VASM remains a sensible fallback because it is a long-standing
Motorola-family assembler commonly used in Atari development workflows.
The initial spec should not imply that VASM is mandatory. Choose one
assembler based on a real build experiment and keep one syntax dialect.

Practical decision: - prototype `rg-asm` and VASM on the same small
68000 test; - compare output, relocation behaviour, diagnostics and
integration; - choose one for the project; - keep the other as a
possible compatibility tool, not a second production assembler.

Do not mix syntax dialects inside the repository.

### 7.3 C compiler

C is optional, not necessary for the first milestones. If introduced
later, use a compiler with a proven Atari 68000 target and inspect
generated assembly for hot paths. A modern compiler's default target
must not silently introduce 68020+ instructions.

The boot, interrupt, raster, Shifter and PSG code should remain assembly
unless a measured reason justifies otherwise.

------------------------------------------------------------------------

## 8. Hatari configuration, debugging and automation

### 8.1 What Hatari provides

Hatari's current manual documents: - machine selection (`st`, `megast`,
`ste`, etc.); - CPU clock selection; - compatible 68000 mode and
cycle-exact CPU emulation; - RAM-size configuration; - monitor type and
TOS resolution; - display border control; - floppy disk images,
including compressed formats; - screenshot capture; - WAV and YM sound
recording; - AVI video capture with sound; - a built-in debugger and
profiler; - host control through a command FIFO or socket.

The debugger manual documents: - debugger command scripts loaded at
startup with `--parse`; - CPU breakpoints; - disassembly; - register
inspection; - memory inspection; - CPU profiling; - screenshot
command; - log and trace facilities.

Sources: - Hatari User's Manual:
https://hatari.frama.io/doc/manual.html - Hatari Debugger User's Manual:
https://hatari.frama.io/doc/debugger.html

### 8.2 Suggested baseline command

The exact command-line option names should be verified against the
pinned Hatari version. The intended configuration is conceptually:

``` sh
hatari \
  --machine st \
  --cpuclock 8 \
  --compatible true \
  --cpu-exact true \
  --memsize 1 \
  --monitor rgb \
  --tos-res low \
  --borders true \
  --blitter false \
  --disk-a build/demo.st
```

PAL should be explicitly selected through the configuration mechanism
supported by the pinned Hatari version. Do not assume a host locale or
default video standard is sufficient. Save the effective Hatari
configuration and version alongside each capture.

`--compatible` and `--cpu-exact` are not synonyms. The manual describes
compatible 68000 behaviour in terms of prefetch/cycle counting and
`--cpu-exact` as cycle-exact CPU emulation. Use both for the
timing-sensitive reference run if supported by the pinned version, then
separately run a normal-speed development configuration when faster
iteration is useful.

### 8.3 Important emulator caveats

-   `--fast-boot` patches TOS startup and is inappropriate for the
    definitive boot-sector test unless specifically testing a separate
    shortcut path.
-   `--auto` launches a PRG through TOS and is not equivalent to booting
    from a floppy.
-   `--borders false` hides borders in the emulator display; it must not
    be used to validate an overscan demo.
-   Benchmark mode measures emulator throughput, not original Atari
    frame timing.
-   Hatari can emulate an optional ST blitter. Disable it for the 1040
    STFM target.
-   Cycle-exact mode improves fidelity but is not a universal guarantee
    of physical-machine equivalence.

### 8.4 Automation recommendation

Use a host-side runner that launches Hatari with a fixed config and
generated disk image. Prefer the documented control FIFO/socket and
debugger command scripts over GUI automation.

Capture: - screenshot after a known number of VBLs; - screenshot after a
fixed wall-clock interval only as a secondary check; - audio to WAV or
YM where needed; - Hatari version; - effective config; - stdout/stderr
and trace logs; - build ID and disk checksum.

For visual regression, compare the emulated display region, not the
entire SDL window. Keep raw captures and produce separate
cropped/normalised analysis images.

------------------------------------------------------------------------

## 9. YM2149 sound research

### 9.1 Hardware facts

The Atari hardware specification identifies the YM2149 as a 2 MHz
programmable sound generator with three independent channels. It
supports tone generation, noise generation, mixing, fixed or
envelope-controlled amplitude, and envelope shaping.

The PSG is programmed through its register-select and data interface. On
the ST, the common register-select/data addresses are in the `$FFFF8800`
region. Register 7 controls tone/noise mixer enables and I/O port
directions; registers 8--10 control channel amplitudes; registers 11--13
control the envelope.

The PSG also has I/O ports used for system functions. In particular, do
not casually overwrite port A/B state: some PSG I/O lines participate in
floppy selection, printer and serial-related functions. Initialise only
the sound-generation registers the demo owns and preserve or
deliberately set relevant I/O direction/state.

Sources: - Atari Corporation hardware specification, Sound Synthesizer:
https://www.cpcwiki.eu/imgs/b/b1/Atari_ST\_-\_Hardware_Specification.pdf -
Atari Wiki complete memory map:
https://www.atari-wiki.com/index.php?title=Complete_memory_map_listing

### 9.2 Music player selection

Do not choose a music format solely because it is popular. Select a
player after measuring: - 68000 cycle cost per tick; - memory
footprint; - interrupt requirements; - replay rate; - PSG register write
count; - support for STFM; - redistribution licence and source
availability.

The first boot and border-removal tests do not need music. Add a minimal
PSG tone test only after stable video is achieved. Integrate a full
music player later.

### 9.3 Software sample playback

Software sample playback through the PSG is a possible advanced effect,
but it is not equivalent to STe DMA audio. It consumes CPU time and
relies on precise register writes. Treat it as an optional special
effect rather than a baseline audio capability.

------------------------------------------------------------------------

## 10. Review of the original specification

  -----------------------------------------------------------------------------
  Original statement / design   Research finding        Recommended change
  ----------------------------- ----------------------- -----------------------
  Boot sector executes as the   TOS ROM initialises and State clearly that the
  first custom step after       invokes the executable  custom sector runs
  power-on                      boot sector             after TOS boot handling

  Boot sector has a "valid boot The important           Remove vague "boot
  flag"                         executable-sector       flag" language; specify
                                convention is the       exact format and
                                `$1234` checksum;       checksum
                                standard loader layout  
                                includes `Loader` OEM   
                                bytes and BPB fields    

  Disk is 720 KB, 80×2×9×512    Correct                 Add 1,440 sectors /
                                                        737,280 bytes and BPB
                                                        values

  Screen memory is a generic 32 Correct size, but       Specify interleaved
  KB buffer                     layout is interleaved   plane layout and unit
                                planar words            tests

  16 colours from a 512-colour  Correct but easy to     Say 16 simultaneous
  palette                       misread                 entries selected from
                                                        512 RGB values

  160,000 cycles per PAL frame  Rounded estimate        Use 313×512 = 160,256
                                                        nominal clock periods
                                                        as reference, not a
                                                        render budget

  Hatari is cycle-exact         Hatari has cycle-exact  Document emulator
                                options, but these do   limits and pin
                                not guarantee every     version/config
                                real-machine trick is   
                                reproduced identically  

  Hatari borders are a display  `--borders` controls    Enable borders during
  preference                    whether the emulator    overscan validation
                                shows borders around    
                                overscan demos          

  Use VASM as the toolchain     `rg-asm` is a current   Benchmark rg-asm
                                Atari-focused option    against VASM before
                                with PRG/raw output and choosing
                                cycle/size metrics      

  Use fixed `$10000–$20000`     This is not a universal Create a runtime memory
  screen area                   memory allocation       map and choose buffers
                                contract                explicitly

  Effect API fixed as           Useful conceptual       Define register
  init/update/render/shutdown   model, but not yet a    clobbers, stack rules,
                                proven ABI              interrupt ownership and
                                                        resource contracts
                                                        first

  Physical compatibility is a   No physical machine is  Hatari is the
  target                        available               acceptance target;
                                                        physical compatibility
                                                        is unverified
  -----------------------------------------------------------------------------

------------------------------------------------------------------------

## 11. Recommended engineering decisions

### Decision 1 --- Machine profile

Use Hatari `st`, 1 MiB RAM, 8 MHz, 68000, PAL, RGB monitor,
low-resolution colour baseline, no blitter, borders enabled.

### Decision 2 --- Boot path

Use a conventional TOS-executable boot sector with a minimal loader.
Prefer the documented Atari loader-sector mechanism for the first test.
Only write a custom FDC loader if the conventional mechanism is
insufficient.

### Decision 3 --- Toolchain

Run a comparative spike for `rg-asm` and VASM. Choose one assembler and
one syntax dialect. `rg-asm` is attractive because of integrated PRG/raw
output and machine-readable cycle/size metrics, but pin and test the
exact release.

### Decision 4 --- Initial video path

Start with ordinary 320×200 low-resolution mode, a known screen base and
a planar test pattern. Prove palette and screen memory first. Add
overscan only after this is stable.

### Decision 5 --- Overscan tests

Keep each border-removal experiment standalone. Do not integrate the
techniques into the demo engine until they have repeatable Hatari
results.

### Decision 6 --- Audio

Defer full music playback until video and boot are stable. Add a simple
PSG register test as a later independent milestone.

### Decision 7 --- Automated validation

Use Hatari's command line, debugger scripts, FIFO/socket control and
capture facilities. Store the effective emulator configuration and
version with every test artifact.

------------------------------------------------------------------------

## 12. Revised milestone order

### R0 --- Toolchain spike

-   Install and pin Hatari.
-   Test `rg-asm` and VASM on the same minimal 68000 program.
-   Produce a raw binary and a TOS PRG.
-   Confirm 68000-only output.
-   Save disassembly, symbol and size reports.

### R1 --- Boot-sector validation

-   Build a known-good 720 KiB FAT floppy image.
-   Generate a 512-byte boot sector.
-   Verify BPB values.
-   Verify `Loader` layout when using the conventional Atari loader
    structure.
-   Verify the 16-bit checksum equals `$1234`.
-   Boot from cold reset in Hatari.
-   Reach a custom entry point and signal success visibly.

### R2 --- Standard screen

-   Set standard low-resolution mode.
-   Set an explicitly chosen screen base.
-   Render planar colour bars and pixel test patterns.
-   Set the 16 palette entries.
-   Capture deterministic screenshots.

### R3 --- Timing and interrupts

-   Add VBL frame counter.
-   Verify frame cadence.
-   Add a timer experiment only if required.
-   Confirm clean shutdown/reset behaviour.

### R4 --- Border experiments

-   Top and bottom separately.
-   Left and right separately.
-   Combined overscan.
-   Raster palette changes.
-   Repeated cold boot and soak testing.

### R5 --- Engine foundation

-   memory map;
-   effect entry-point convention;
-   state ownership;
-   frame sequencing;
-   screen/palette services.

### R6 --- Graphics and sound

-   planar converter;
-   font and texture pipeline;
-   lookup-table generator;
-   YM2149 test;
-   music player benchmark.

### R7 --- Demo production

Only now start building the actual production sequence.

------------------------------------------------------------------------

## 13. Research gaps that still need experiments

1.  **Which border-removal routines are the best fit for Hatari 2.6.x?**
    Locate and study known ST overscan source code and test routines
    directly.
2.  **Does Hatari reproduce the selected left/right border timing
    consistently in cycle-exact mode?** Requires a small executable
    experiment.
3.  **Which TOS ROM version should be the reference?** Hatari supports
    TOS ROM selection and EmuTOS, but the exact ROM affects boot
    behaviour. Select one reference ROM and optionally test a second.
4.  **Which assembler gives the best coding-agent experience?**
    Benchmark rg-asm and VASM with the same test suite.
5.  **What is the usable cycle budget for the first raster routine?**
    Measure a concrete routine, including interrupt overhead and memory
    access patterns.
6.  **Which YM2149 player offers the best quality/cost/redistribution
    balance?** Requires source review and benchmarking.
7.  **What is the safest way to reclaim memory after the TOS boot sector
    transfers control?** Decide from the actual startup state and chosen
    TOS version.

------------------------------------------------------------------------

## 14. Source references

Prefer the official Atari hardware specification and current Hatari
manuals for hardware/emulator facts. Use community references for
established boot-sector and programming conventions, cross-checking them
against primary material where possible.

1.  **Atari Corporation --- Engineering Hardware Specification of the
    Atari ST Computer System (7 January 1986).** Hardware architecture,
    68000/RAM, video modes, planar memory, palette, YM2149, memory map
    and interrupt table.\
    https://www.cpcwiki.eu/imgs/b/b1/Atari_ST\_-\_Hardware_Specification.pdf

2.  **Hatari User's Manual (version 2.6.1, August 2025).** Machine
    configuration, ST/STE differences, CPU modes, overscan support,
    screenshots, sound recording and host control.\
    https://hatari.frama.io/doc/manual.html

3.  **Hatari Debugger User's Manual (version 2.6.1, August 2025).**
    Debugger scripts, breakpoints, disassembly, register inspection,
    profiling, screenshots and tracing.\
    https://hatari.frama.io/doc/debugger.html

4.  **rg-asm --- universal Atari 680x0 assembler.** Dialect
    compatibility, PRG/raw output, object output, listings, cycle/size
    metrics and LSP support.\
    https://rg.atari.org/tools/rg-asm/

5.  **Retrovirology --- How Atari bootsectors work?** Boot-sector
    structure, BPB, `$1234` checksum, position-independent boot code and
    conventional loader fields.\
    https://www.retrovirology.ca/pages/HowBootsectorsWork-en.html

6.  **The Concise Atari ST Reference Guide.** Boot sectors, TOS startup
    and Atari programming reference material.\
    https://www.atarimania.com/documents/The_Concise_Atari_ST_68K_Prog_Ref_Guide.pdf

7.  **Abacus --- Atari ST Internals.** Boot-sector layout, disk geometry
    and hardware/software internals.\
    https://www.atarimania.com/documents/Atari-ST-Internals.pdf

8.  **Atari Wiki --- ST Video Modes.** Standard video mode dimensions
    and PAL/NTSC timing summary.\
    https://www.atari-wiki.com/index.php?title=ST_Video_Modes

9.  **Atari Wiki --- Pl2 INTERRUP.DOC.** MFP registers, timers, system
    variables and interrupt programming background.\
    https://www.atari-wiki.com/index.php?title=Pl2_INTERRUP.DOC

10. **Computes Technical Reference Guide --- Atari ST, Volume One.**
    Low-resolution screen memory and pixel representation.\
    https://www.atarimania.com/documents/Computes_Technical_Ref_Guide_Atari_ST_Vol_one.pdf

------------------------------------------------------------------------

## 15. Final recommendation

The original specification can now be implemented more confidently, but
the first coding-agent task should be narrowed to a small, testable boot
pipeline.

**Build a 720 KiB floppy image with a TOS-executable 512-byte boot
sector, boot it in Hatari's plain ST / 1 MiB / PAL configuration, and
display a standard low-resolution diagnostic pattern.**

Once that is reliable, use separate test programs to establish the exact
border-removal behaviour that Hatari reproduces. Only after those tests
pass should the team freeze the video subsystem interface and start
building the actual demo engine.

The research does not justify claiming that all four borders are already
solved. It does justify treating Hatari as a credible environment in
which to investigate and develop them.
