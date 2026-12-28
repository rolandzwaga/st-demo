# st-demo

A demo for the Atari 1040 STFM, written in 68000 assembly and delivered as a
bootable floppy disk, the way it would have been in the late 1980s.

**[Run it in the browser](https://rolandzwaga.github.io/st-demo/)** or
**[download the floppy image](https://github.com/rolandzwaga/st-demo/releases)**

![The diagnostic picture, with all four borders open](tests/golden/overscan.png)

It is at an early stage. The floppy boots straight into our own code, which runs
two test effects in turn: a diagnostic picture with all four screen borders open,
and a moving box, to a dubstep track for the ST's sound chip. The real effects and
graphics are still to come.

## The idea

- **The real machine's limits.** A 68000 at 8 MHz, 1 MiB of memory, 16 colours
  out of 512, a YM2149 sound chip and one floppy drive. Nothing that only later
  models had, such as a blitter or hardware scrolling.
- **Borderless.** The ST normally surrounds its picture with a wide border.
  Removing it takes code that is timed to the processor cycle. It was the first
  big technical goal, and works in the emulator.
- **Built with AI.** The code is written with an AI coding agent, working from a
  specification. So everything is built to be checked: pinned tools, repeatable
  builds, and tests that boot the floppy and compare the screen pixel by pixel.
- **Honest about evidence.** There is no physical ST here. The reference is the
  [Hatari](https://github.com/hatari/hatari) emulator, and no result is claimed for
  real hardware.

## Where it stands

| Phase | Goal | Status |
|---|---|---|
| 0 | Toolchain and development environment | Done, with three open points |
| 1 | Bootable floppy | Done |
| 2 | Standard low-resolution screen | Done |
| 3 | Timing and interrupts | Done |
| 4 | Border removal | Done |
| 5 | Engine foundation | Done |
| 6 | Graphics and sound pipeline | Done |
| 7 | A dubstep track on the YM2149 (experiment) | Done |
| 8 | Demo production | Next |
| 9 | Demo in the browser | Published |
| 10 | A faster music player | Done |

[ROADMAP.md](ROADMAP.md) has the details of each phase.

## Building it

You need Linux on x86-64 (tested on Ubuntu 24.04) and Node.js 22.18 or newer.

```bash
npm ci
```

```bash
npm run toolchain:install -- --system-packages
```

```bash
npm run build
```

The second command installs the assembler, the emulators and the ROM, and needs
root or sudo for the system packages. The floppy image is then `build/demo.st`.
To boot it in Hatari:

```bash
npm run hatari -- --floppy build/demo.st
```

## Finding your way

| Where | What |
|---|---|
| `src/` | The demo itself, in 68000 assembly |
| `tools/` | Build, disk image, graphics conversion and test tools, in TypeScript |
| `web/` | The page that runs the demo in the browser |
| `tests/` | Unit and integration tests, and the golden frames |
| [docs/toolchain.md](docs/toolchain.md) | The tools, how they are pinned, and how to assemble |
| [docs/boot-process.md](docs/boot-process.md) | From power-on to the demo |
| [docs/hatari-testing.md](docs/hatari-testing.md) | Running, testing and measuring in Hatari |
| [docs/timing.md](docs/timing.md) | Interrupts, measuring routines, and the first cycle budget |
| [docs/borders.md](docs/borders.md) | How the borders are opened, and what that relies on |
| [docs/engine.md](docs/engine.md) | How effects are run, what they may do, and the memory map |
| [docs/graphics.md](docs/graphics.md) | Converting images, fonts, textures and tables |
| [docs/sound.md](docs/sound.md) | How music is played, and what it costs |
| [docs/web-page.md](docs/web-page.md) | The browser version, the releases, and how they are published |
| [The specification](atari_stfm_demo_development_spec.md) and [research notes](atari_stfm_technical_research.md) | What the project set out to do, and what is known about the hardware |

## Licence

The sources are under the [MIT licence](LICENSE). The tools they are built and
run with have their own licences; the web page includes NeoST and EmuTOS, both
under the GPL.
