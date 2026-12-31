# st-demo

A demo for the Atari 1040 STFM, written in 68000 assembly and delivered as a
bootable floppy disk, the way it would have been in the late 1980s.

**[Run it in the browser](https://rolandzwaga.github.io/st-demo/)** or
**[download the floppy image](https://github.com/rolandzwaga/st-demo/releases)**

![The title: the logo of Spirits of Doom, and a text waving past below it, with all borders open](tests/golden/title.png)

By Spirits of Doom, back from the grave after almost forty years. A loading screen that
fills with blood, a logo in the manner of the great pixel artists that is beamed onto its seal
line by line, with light moving over it and a text in the opened border, a flight up a river of lava,
two more through a textured tunnel, 2,048 stars
with something in their way, that same thing again, solid and turning, until the whole demo breaks down, or seems to, a plasma over the whole monitor, with 14 new colours in
every line and a text that falls on it as a shadow, and a dive into a pentagram without an end, which comes apart into 666 inverted crosses. They burn, and one flame
is left in the dark, with something that looks back at it. Then come a procession of monks without faces, and a wall that is no wall. All of it to a dubstep track for the
ST's sound chip, with sampled bass and drums: one sample in every line of the screen. And in the end there is a lake of blood, and you do not get out of it: the demo is over, and does not begin again.
[docs/effects.md](docs/effects.md) tells how it works.

> Tested in Hatari using the documented Atari 1040 STFM PAL configuration.
> Physical Atari STFM hardware testing was not performed.

The colours pulse on the beat, a little over twice a second.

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
| 8 | Demo production | Done |
| 9 | Demo in the browser | Published |
| 10 | A faster music player | Done |
| 11 | Sampled bass and drums | Done |
| 12 | The endless pentagram, and the 666 crosses | Done |
| 13 | The face in the dark | Done |
| 14 | The procession, and the wall that is no wall | Done |
| 15 | Every cycle once more: less dark between the parts, less memory, less of the disk | Done |
| 16 | The ending: a lake of blood, and what is left of the logo | Done |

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
| [docs/effects.md](docs/effects.md) | What the demo shows, and how each effect works |
| [docs/ending.md](docs/ending.md) | The last part: what happens, and how it is done |
| [docs/engine.md](docs/engine.md) | How effects are run, what they may do, and the memory map |
| [docs/packing.md](docs/packing.md) | How the demo is packed on the disk |
| [docs/graphics.md](docs/graphics.md) | Converting images, fonts, textures and tables |
| [docs/sound.md](docs/sound.md) | How music is played, and what it costs |
| [docs/vectors.md](docs/vectors.md) | How the solid cross is drawn |
| [docs/landscape.md](docs/landscape.md) | The flight over a landscape: how it is drawn, and how the ST computes the land |
| [docs/web-page.md](docs/web-page.md) | The browser version, the releases, and how they are published |
| [The specification](atari_stfm_demo_development_spec.md) and [research notes](atari_stfm_technical_research.md) | What the project set out to do, and what is known about the hardware |

## Licence

The sources are under the [MIT licence](LICENSE). The tools they are built and
run with have their own licences; the web page includes NeoST and EmuTOS, both
under the GPL.
