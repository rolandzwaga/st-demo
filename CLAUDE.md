# st-demo

A demo for the Atari 1040 STFM (PAL), written in 68000 assembly, delivered as a
bootable 720 KiB floppy image, developed and accepted in the Hatari emulator.

Read before working:

- `atari_stfm_demo_development_spec.md`: the specification. Its hardware
  profile is authoritative.
- `atari_stfm_technical_research.md`: research notes that review and correct
  the specification. Where they disagree, the research wins.
- `ROADMAP.md`: the phases, their exit criteria and what is open.
- `docs/toolchain.md`, `docs/hatari-testing.md`: how to build and run.
- `docs/boot-process.md`: the disk, the boot sector, the machine state the demo
  starts in, and what the solid colours on the screen mean.
- `docs/timing.md`: who serves the interrupts, how to measure a routine, and the
  first cycle budget.
- `docs/borders.md`: how the borders are opened, what that needs, and the picture's
  layout in memory.
- `docs/engine.md`: the contract between the engine and an effect, and the memory
  map. Read it before writing an effect.
- `docs/effects.md`: what the demo shows, how each effect works, and what it costs.
- `docs/ending.md`: the last part, after which nothing comes: what happens in it, and how it is done.
- `docs/landscape.md`: the flight over a landscape: how it is drawn, and how the ST computes the land.
- `docs/packing.md`: how the demo is packed on the disk, and what the format is.
- `docs/graphics.md`: converting images, fonts, textures and tables.
- `docs/sound.md`: how music is played, its format and its limits.
- `docs/web-page.md`: the browser version, the releases, and how they are published.

## The target

- MC68000 at 8 MHz. Only 68000 instructions and addressing modes.
- 1 MiB RAM, original ST Shifter, YM2149, one floppy drive.
- PAL, 50 Hz: 313 lines of 512 CPU cycles, 160,256 cycles per frame. That is
  the frame's length, not a rendering budget.
- Nothing from an STE, Mega ST, TT or Falcon: no blitter, no hardware
  scrolling, no DMA sound, no extended palette, no extra registers.

No physical machine is available. Never write or imply that something was
validated on real hardware; results are Hatari measurements and are named so.

## Commands

```bash
npm run doctor
```

```bash
npm run build
```

```bash
npm run build:site
```

```bash
npm run asm -- <file.s> -o <output> [--raw] [--pic] [--listing <file>] [--symbols]
```

```bash
npm run hatari -- [--floppy <image> | --program <file>] [--headless --frames <n>] [--screenshot-at <n,...>]
```

```bash
npm run measure -- <routine> <file.s>... [--setup <instruction>] [--calls <n>] [--handler]
```

```bash
npm run convert -- <image.png> -o <name> [--colours <n>] [--dither <method>]
```

```bash
npm run sculpt
```

(only after a change in `tools/face`; it writes `assets/face.bin`)

```bash
npm run sculpt:procession
```

(the same for `tools/procession` and `assets/procession.bin`)

```bash
npm run sculpt:wall
```

(the same for `tools/wall`, also after a change in `tools/face/light.ts`, and `assets/wall.bin`)

```bash
npm run sculpt:ending
```

(the same for `tools/ending` and `assets/ending.bin`)

```bash
npm run check && npm test && npm run build && npm run test:integration
```

If the doctor reports a missing tool, run `npm run toolchain:install`.

## Rules for assembly

- Assemble only through `npm run asm` or `assemble()`. Never call rg-asm
  directly and never weaken the fixed options in `tools/asm/plan.ts`.
- Nothing is optimised or resized for you. Write `bra.s`, `bsr.w`,
  `$ffff8240.w` and so on explicitly.
- The assembler does not reject `extb.l`, `link.l`, `chk.l` or
  `move ccr,<ea>`, although the 68000 lacks them. Do not use them. The ROM
  silently emulates the last one, so a test run will not show the mistake.
- Cycle counts in the assembler's listing are nominal 68000 figures, not ST
  timings. Where timing matters, use `npm run measure` (`docs/timing.md`) and say
  that it was measured.
- No two boots reach the demo at the same cycle. Synchronise; never rely on it.
- `music_tick` must always take the same number of cycles: `borders_vbl` counts on it.
- The border code is right in one 4-cycle slot only. After touching
  `src/engine/borders.s`, run `tests/integration/borders.test.ts`. The CPU must be in
  `stop` when the vertical blank interrupt comes.
- The manual for the pinned assembler is `README.md` in the rg-asm directory
  of the toolchain (the doctor prints the path). Use it, not the website.
- For every routine: document the registers it changes, its stack use, the
  memory it touches and whether it is safe under interrupts. For
  timing-critical routines add the measured cycles and the PAL assumptions.
- Hardware facts (register addresses, bit meanings, boot-sector layout,
  timings) come from the references the research notes cite, never from
  memory. Mark anything unverified as an experiment.

## Rules for the emulator

- Run Hatari only through `npm run hatari` or `runHatari()`.
- `config/hatari/stfm-pal.cfg` defines the machine. Do not change it to make
  something work.
- Starting a program with `--program` is a shortcut for experiments. Only a
  boot from the floppy image counts as a boot test.
- A run that exits cleanly proves little: a crashed ST program does not stop
  Hatari. Assert on what must be visible or readable.

- Golden frames are in `tests/golden/`. Replace one only for an intended change,
  and only after looking at the new capture.

- NeoST only shows the demo on the web page. Never use it as evidence, and never
  change the demo to suit it.

## Working method

- Small steps, each with a test and a stated acceptance result. Assembling
  without errors is not validation.
- After a change: type-check, unit tests, integration tests.
- Keep experiments (border tricks above all) standalone until they give
  repeatable results; only then build on them.
- Do not start effects, music or the demo sequence before the roadmap's
  earlier phases have met their exit criteria.

## Host tooling

- TypeScript, run directly by Node 22.18 or newer: no build step, so only
  syntax that Node can strip (no enums, namespaces or parameter properties).
- Functional style: pure functions that decide what to do (`plan.ts`), thin
  functions that do it. Immutable data, no classes.
- Versions and checksums of external tools are defined only in
  `tools/toolchain/pins.ts`; code and tests read them from there.
- Generated files go under `build/`, which is not committed.
