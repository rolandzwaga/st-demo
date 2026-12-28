# Toolchain

What this project is built with, how it gets onto a machine, and how the
assembler is used. The emulator side is in `hatari-testing.md`.

## Principles

- **Pinned.** Every external tool has one exact version, recorded with its
  checksums in `tools/toolchain/pins.ts`. The tooling takes versions from
  nowhere else.
- **Verified.** A download is checked against its pin before it is used. A
  tool whose version or checksum differs is an error, never a fallback.
- **Outside the checkout.** The toolchain lives in its own directory, so
  `git clean` or a second worktree does not lose a build that takes minutes.
- **Addressed by path.** Tools are run by their full path, never found on
  `PATH`, so another version installed on the host cannot be picked up.
- **No build step for the tooling.** The host tools are TypeScript that Node
  runs directly. They are written as pure planning functions (what to run)
  with thin shells around them that do the running.

## Requirements

- Linux on x86-64. Tested on Ubuntu 24.04 only. The installer refuses other
  hosts: the pinned assembler is the Linux x86-64 build, and Hatari is built
  with the host's compiler.
- Node.js 22.18 or newer.
- To build Hatari: git, cmake, a C compiler, make, curl, unzip, pkg-config, and
  the development files of SDL2, libpng, zlib and readline.

## Commands

| Command | What it does |
|---|---|
| `npm ci` | Installs the development dependencies: TypeScript, `pngjs` for the captures, and type definitions. |
| `npm run toolchain:install` | Installs the pinned toolchain. Does nothing if it is already there. |
| `npm run doctor` | Verifies that the installed toolchain is exactly the pinned one. |
| `npm run build` | Builds the bootable floppy image `build/demo.st`. See `boot-process.md`. |
| `npm run build:site` | Builds the web site in `build/site`. See `web-page.md`. |
| `npm run asm -- <file.s> -o <out>` | Assembles one source file. |
| `npm run hatari -- [options]` | Runs the emulated machine. See `hatari-testing.md`. |
| `npm run measure -- <routine> <file.s>` | Measures what a routine costs in the emulated machine. See `timing.md`. |
| `npm run convert -- <image.png> -o <name>` | Converts an image for the ST. See `graphics.md`. |
| `npm run check` | Type-checks the host tools and tests. |
| `npm test` | Unit tests of the planning code. Need no toolchain. |
| `npm run test:integration` | Runs the real assembler and emulator. Needs the toolchain. Takes about a minute, most of it a ten-minute run of the emulated machine. |

On Debian or Ubuntu, `npm run toolchain:install -- --system-packages` also
installs the build requirements with apt. It needs to be root, or able to use
sudo without a password.

The first installation takes about two minutes, nearly all of it the Hatari
build.

## Where it is installed

In `~/.local/share/st-demo-toolchain`, or in `$ST_TOOLCHAIN_DIR` if that is
set. Each component has a directory named after its version:

```text
st-demo-toolchain/
├── hatari-2.6.1/      bin/hatari, share/
├── emutos-1.4/        etos192uk.img
├── neost-0.7.9/       index.js, index.wasm, licenses/
└── rg-asm-0.14.35/    rg-asm, README.md (its manual), RELEASE-NOTES.md, licences
```

Each directory contains `pin.json`, a copy of the pin it was installed from. A
component counts as installed only if that copy equals the current pin, so
after a pin changes the installer adds the new version beside the old one.
A component is built in `<name>.partial` and renamed into place when complete.

## Components

| Tool | Version | Licence | Source | How it is verified |
|---|---|---|---|---|
| Hatari | 2.6.1 | GPL 2 or later | `github.com/hatari/hatari`, tag `v2.6.1`, built from source | The tag must resolve to the pinned commit |
| EmuTOS | 1.4, 192 KB UK image | GPL 2 | SourceForge, `emutos-192k-1.4.zip` | SHA-256 of the archive and of the ROM image |
| rg-asm | 0.14.35, Linux x86-64 | MIT or Apache 2.0 | The vendor's download bucket | SHA-256 of the archive and of the executable |
| NeoST | 0.7.9, WebAssembly | GPL 3 or later | Its GitHub release, `NeoST-0.7.9-web-wasm.zip` | SHA-256 of the archive |

Notes:

- **Hatari** is built from source because distributions lag (Ubuntu 24.04 has
  2.4.1) and the emulator's version decides timing. The source is fetched from
  `github.com/hatari/hatari`. The project's home repository is on
  framagit.org, which could not be reached while this was set up, so the tag
  was not compared with it; the pinned commit is the one titled "New release
  2.6.1" and tagged `v2.6.1`. The build switches off the optional libraries
  Hatari would otherwise link if the host happens to have them, so every build
  has the same features, and it must find libpng or it fails, because captures
  are PNG files.
- **EmuTOS** is the only TOS that may be downloaded freely. The 192 KB build
  is the one for a plain 68000 ST, and the UK image starts in PAL. Hatari
  2.6.1 is itself released with a ROM from EmuTOS 1.4. The archive checksum
  equals the one the FreeBSD port of EmuTOS records.
- **rg-asm** is distributed as a binary; no public source repository is known.
  The vendor publishes checksums only inside the archive, so the archive pin
  is trust on first use. The archive carries MIT and Apache 2.0 licence texts.
- **NeoST** is used by the web page only (`web-page.md`), never for building or
  testing. Its archive pin is trust on first use too.

## Changing a pin

1. Edit `tools/toolchain/pins.ts`: version, URL or tag, and checksums.
2. `npm run toolchain:install`, then `npm run doctor`.
3. Run both test suites. A new Hatari can change timing and captures; a new
   assembler can change the bytes it emits. Golden frames and expected bytes
   that change must be understood, not just regenerated.

## Assembling

All assembly goes through one command, or its function `assemble` in
`tools/asm/assemble.ts`:

```bash
npm run asm -- src/thing.s -o build/THING.PRG
```

```bash
npm run asm -- src/boot.s -o build/boot.bin --raw --pic --listing build/boot.lst
```

| Option | Meaning |
|---|---|
| `-o <file>` | Output file. Required. Missing directories are created. |
| `--raw` | Bare bytes with no header, as a boot sector needs. Without it the output is a GEMDOS program. |
| `--pic` | Refuse every absolute address reference. For code that runs wherever it is loaded. |
| `-I <dir>` | Search directory for `include` and `incbin`. Repeatable. |
| `-D <NAME[=VALUE]>` | Assembly-time constant. Repeatable. |
| `--listing <file>` | Write the listing with cycle counts. |
| `--symbols` | Put every label into the program's symbol table, for the Hatari debugger. |

A source file is one `.s` file that pulls in the rest with `include`. A raw
binary must keep all its content in one section.

### The fixed options

rg-asm is never called any other way, because its defaults are made for
porting old sources and not for this project. These options are always passed
(`tools/asm/plan.ts`):

| Option | Why |
|---|---|
| `--cpu=68000` | The STFM's CPU. |
| `--dialect=vasm`, `--strict-dialect` | One syntax for the whole repository: Motorola syntax in rg-asm's `vasm` dialect, without the extensions it would otherwise accept from other assemblers. |
| `--no-opt-size`, `--no-opt-reorder` | By default rg-asm replaces instructions with shorter ones: `move.l #0,d1` becomes `moveq`, `jsr` to a near label becomes `bsr.s`, a `bra` to the next line becomes `nop`. The size and duration of an instruction are part of a cycle-counted program, so what is written is what is emitted. |
| `--warn-level=strict`, `-Werror` | By default an instruction the 68000 does not have is only a warning, and a short branch that cannot reach is quietly widened to a word branch. Both are errors here, as is every other warning. |

Consequences for writing code:

- Write sizes explicitly: `bra.s`, `bsr.w`, `$ffff8240.w`. Nothing is
  shortened for you. An unsized branch is a word branch and an unsized
  absolute address is a long one.
- Declare what you reference. An unknown symbol is an error, not an external.

The manual for exactly the pinned version is installed next to the executable,
as `README.md` in the `rg-asm-0.14.35` directory. Read that one, not the
website, which describes the latest release.

### Symbols in the debugger

Assemble with `--symbols`, then load the program's symbol table in Hatari's
debugger with `symbols prg`. After that, labels work in expressions and show
up in disassembly. In a scripted run this has to be done explicitly: Hatari
2.6.1 did not load the symbols by itself there.

Hatari keeps one name per address. The first label of a section has the same
address as the symbol the linker adds for that section (`__data`, `__bss`), so
it may be missing; give a label an address of its own if the debugger has to
find it by name.

## How rg-asm did against the research checklist

Research section 7.1 lists what to test before relying on rg-asm. Each point is
covered by the integration tests. Results for 0.14.35 with the fixed options:

| Point | Result |
|---|---|
| 68000-only instruction acceptance | **Incomplete.** See below. |
| Branch range handling | Passes. An out-of-range short or word branch is an error. |
| Relocations | Passes. A program with absolute references to its data and BSS runs correctly after the ROM has loaded and relocated it. |
| Raw binary output | Passes. |
| PRG output | Passes. Header, sections and symbol table are correct. |
| Include and incbin | Passes. |
| Macros and conditionals | Passes. |
| Symbol and listing output | Passes. Hatari reads the symbol table. |
| Cycle report correctness | **Nominal figures only.** See below. |

Identical input gives identical output bytes.

### Known gap: four instructions the 68000 does not have

Twenty later-CPU instructions and addressing modes were tried and correctly
rejected. Four forms are assembled without any diagnostic:

| Written | Needs |
|---|---|
| `extb.l d0` | 68020 |
| `move.w ccr,d0` | 68010 |
| `link.l a6,#-4` | 68020 |
| `chk.l d0,d1` | 68020 |

Do not use them. The test for this is marked as expected to fail, so it shows
up in every test run and will report when a later rg-asm closes the gap. The
list is what was found by trying; it is not proof that there are no others.

What happens when one is executed anyway, tested in Hatari:

- The emulated CPU raises an illegal-instruction exception on each of the
  four. A test checks this with a program that owns that exception vector.
- What then becomes of the exception depends on who owns the vector. Left to
  the pinned ROM, three of the four end in its panic screen. `move ccr,<ea>`
  does not: the ROM's handler emulates it and the program carries on as if
  nothing had happened. (A probe found the whole status register, `$231f`, in
  the destination, not just the condition codes.)

So the emulator does not make the gap harmless: one of the four runs without a
trace as long as the ROM handles exceptions, and would only fail once the demo
has taken the vectors over.

### Known limit: the cycle counts are not ST timings

The listing gives each instruction's nominal 68000 cycle count. Measured in
Hatari, the same instructions often take longer, by amounts that depend on
what surrounds them, and the listing's "pairing" column does not capture that:
for the probe below it lowered the nominal total, while the measured total was
higher.

The probe was a loop of 19 instructions, run with interrupts off and measured
with Hatari's profiler:

| | Cycles per pass |
|---|---|
| Sum of the listing's cycle column | 420 |
| The listing's total for the loop, after "pairing" | 416 |
| Measured in Hatari | 436 |

Twelve of the instructions took exactly the listed count. Seven took more:

| Instruction | Listed | Measured |
|---|---|---|
| `clr.l -(sp)` | 20 | 24 |
| `move.w (a0),d4` | 8 | 10 |
| `add.l (a0),d5` | 14 | 16 |
| `lsl.l #1,d6` | 10 | 12 |
| `add.l (a0),d6` | 14 | 16 |
| `nop` (the last of three) | 4 | 6 |
| `bra.s` (taken) | 10 | 12 |

The other two `nop`s in the loop took the listed 4 cycles. The cost of an
instruction depends on its place, which is why a table cannot replace
measuring.

Use the listing as a first estimate and for spotting expensive instructions.
For anything where the cycle count matters, measure in Hatari: see "Measuring
time" in `hatari-testing.md`. Those are emulator measurements, not proof of
what physical hardware does.

## Why rg-asm, and what else was considered

rg-asm was chosen on 2026-12-28. In its favour: it builds GEMDOS programs and
raw binaries directly with no separate linker, reads the usual Motorola
syntax, produces listings and machine-readable reports, ships a language
server, and has a permissive licence. Against it: it is young and changes
fast (three releases on the day it was pinned), and the two findings above.

- **vasm with vlink** is the established choice and the spec's original
  preference. It was not installed. The licence of the original line permits
  non-commercial use, and redistribution of the unmodified archive only. The
  notes of another project (`github.com/sidick/docker-native-amiga-dev`)
  report that since 2026 there is a second line, the current one, whose
  licence also forbids use for training machine-learning systems and
  discourages use in projects that use generative AI. That could not be
  confirmed: the author's own site was not reachable. The sources here use
  vasm's Motorola syntax, so moving to vasm would mean changing the build,
  not the code.
- **GNU as** for m68k is freely licensed but uses a different syntax and
  produces neither GEMDOS programs nor Atari-style listings by itself.

## Continuous integration

`.github/workflows/ci.yml` runs on every pull request and every push to
`main`: it installs the pinned toolchain, type-checks, builds the floppy image
and runs both test suites, so the image is booted in Hatari there too. The
toolchain is cached under a key made from the files in `tools/toolchain/`; a
changed pin therefore builds a new one.

On a push to `main` a second job then publishes the web page (`web-page.md`).

The actions it uses are pinned to commits, with the release in a comment.

## Cloud sessions

A Claude Code cloud environment can install the toolchain when its container
is built, so that a session starts with everything in place. This is the setup
script for that. It runs from the directory that holds the checkout, and it
never stops a session from starting: if something in it fails, the session
starts anyway and `npm run doctor` shows what is missing.

```bash
#!/bin/bash
# st-demo: development dependencies and the pinned toolchain
# (rg-asm, EmuTOS, and Hatari built from source; about two minutes).
if [ -f st-demo/tools/toolchain/install.ts ]; then
  (
    cd st-demo &&
    npm ci --no-audit --no-fund &&
    node tools/toolchain/install.ts --system-packages
  ) || echo "st-demo: toolchain setup failed; run 'npm run doctor' in the session"
fi
exit 0
```

The downloads come from GitHub, SourceForge, Google Cloud Storage, the npm
registry and the Ubuntu archive, all of which a cloud environment with limited
network access reaches by default. The rg-asm website (`rg.atari.org`,
`www.reservoir-gods.com`) is needed only to read about new releases.
