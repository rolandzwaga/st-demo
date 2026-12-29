# From power-on to the demo

`npm run build` makes `build/demo.st`, a floppy image that boots straight into
our own code. This describes what is on it, what happens at boot, and the state
of the machine at each step. Values marked "measured" are from Hatari 2.6.1
with EmuTOS 1.4 UK under the project's machine profile.

## What happens

1. The ROM starts, reads the floppy's first sector into a buffer of its own and
   adds up its 256 words. If the sum is `$1234`, it calls the sector.
2. The boot sector (`src/boot/bootsector.s`) makes the screen black and checks that
   the range the payload will be loaded to is free memory. It reads the payload with
   the ROM's `Floprd` call, one side of one track at a time and with up to three
   attempts each, and checks the payload's sum. As soon as the loading screen is in
   memory, it shows that.
3. It jumps to the payload's first instruction (`src/demo/packed.s`). From here
   on nothing returns to the ROM.
4. That unpacks the demo and starts it (`packing.md`).
5. The demo (`src/demo/main.s`) takes a stack and the CPU's error exceptions for itself, waits for
   the drive to stop, takes the interrupts and starts its sequence of effects
   (`engine.md`).

| Measured, in frames since power-on | |
|---|---|
| The ROM's own screen, white | until about 340, 7 seconds |
| Black, then the loading screen | about 60 frames later |
| Everything is loaded | about 660, 13 seconds |
| It is unpacked, and the drive has stopped | about 755 |
| The first effect | 800, or 8 frames earlier; it differs from boot to boot |

The white screen is not ours to change. Until the ROM calls the boot sector, none of our
code is in the machine. On a real ST it is the ROM that shows it too.

There is no second-stage loader: what unpacks the demo does not load anything. Loading, the
loading screen, error handling and payload validation fit into the boot sector, with 210
bytes to spare.

The ROM does not load anything beyond the boot sector, and it does not look at
the conventional "Loader" fields in it. Those fields only have the meaning that
the sector's own code gives them. We fill in the ones we use because it is the
documented layout.

## The colours

Everything that can go wrong fills the whole screen with one colour:

| Colour | Value | Meaning |
|---|---|---|
| Yellow | `$770` | The disk could not be read. |
| Magenta | `$707` | The payload arrived damaged: its sum is wrong. |
| Cyan | `$077` | Not enough memory: the load range is not free, there is no room to unpack, or an effect needs more than there is. |
| Orange | `$730` | An effect wrote beyond its memory (`engine.md`). |
| Red | `$700` | A CPU exception. See "Crashes". |

## The disk

80 tracks, 2 sides, 9 sectors of 512 bytes: 1,440 sectors, 737,280 bytes.
`tools/disk/format.ts` has the numbers.

| Sectors | Content |
|---|---|
| 0 | Boot sector |
| 1-5, 6-10 | Two copies of the FAT |
| 11-17 | Root directory, 112 entries |
| 18-1439 | Data. The payload starts at 18 and is contiguous. |

It is a normal TOS disk. The payload is also a file on it, `DEMO.BIN`,
read-only, so that anything that writes to the disk leaves its sectors alone.
The boot sector does not use the file; it goes by sector numbers.

The boot sector:

| Offset | Content | Value |
|---|---|---|
| `$00` | Branch to the code | |
| `$02` | Name | `Loader` |
| `$08` | Serial number, 24 bits | Derived from the payload |
| `$0B`-`$1D` | BIOS parameters, Intel byte order | The standard ones for this format |
| `$1E` | `execflg` | 0, unused |
| `$20` | `ldmode` | 1: load sectors, not a file |
| `$22` | `ssect`, first sector | 18 |
| `$24` | `sectcnt`, number of sectors | |
| `$26` | `ldaddr`, load address | `$10000` |
| `$2A` | `fatbuf` | 0, unused |
| `$2E` | `fname`; only we use it for this | After how many sectors the loading screen is complete, 0 if there is none |
| `$3A` | Code | |
| `$1FE` | Correction that makes the sum `$1234` | |

`fsck.fat` complains about a "dirty bit" and a "label" in this disk. It reads
`$24` and the bytes after it as fields that later versions of MS-DOS put there;
on the ST they are the loader fields.

Sources: *The Concise Atari ST Reference Guide*, pages 2.32 to 2.34; *Atari ST
Internals*, page 179; "How Atari bootsectors work", retrovirology.ca; and the
source code of EmuTOS 1.4 (`bios/blkdev.c`, `bios/floppy.c`). They agree on
everything used here.

## The payload

A raw binary, assembled for the address it is loaded at. The build passes that
address to the assembler (`LOAD_ADDRESS`) and writes it into the boot sector,
so there is one definition: `defaultLoadAddress` in `tools/build/build.ts`. The
first instruction is the entry point.

On the disk it is padded to whole sectors. Its last four bytes make the sum
over all of it come out at a fixed value (`tools/disk/payload.ts`). The sum
depends on the order of the data, so it also notices sectors that were loaded
to the wrong place.

**The loading screen** is at the front, so that it is loaded first:

| Offset | Content |
|---|---|
| `$0` | Branch to the code, and the crash record |
| `$E0` | The picture's 16 colours |
| `$100` | The picture, 32,000 bytes |
| `$7E00` | On the disk the unpacker and the packed rest; once it is unpacked the code, and then all other data |

It is displayed where it was loaded; the boot sector only sets the video address and
the palette. The title effect shows the same picture with longer rays and more around it. A payload that has the label
`loading_picture` gets a loading screen, and the rest is packed. The build fails if the picture is not at this
place. Experiments have none, are not packed, and load behind a black screen.

## State of the machine

When the ROM calls the boot sector (measured):

| | |
|---|---|
| CPU | Supervisor mode, `SR` = `$2300` |
| Boot sector | At `$1004`. Not a fixed address; `_dskbufp` (`$4C6`) points to it. |
| Stack | The ROM's, `SP` = `$F40` |
| Free memory | `_membot` (`$432`) = `$E4F8` to `_memtop` (`$436`) = `$F8000` |
| Screen memory | `$F8000`, low resolution, 50 Hz |
| Boot drive | `_bootdev` (`$446`) = 0 |
| Interrupts | On, and served by the ROM. `Floprd` needs them. |

When the payload is entered: as above, with the payload at `$10000`. The demo
then has:

| | |
|---|---|
| Stack | 1 KiB inside the payload |
| Screen | Low resolution, 50 Hz; bitmap, palette and borders are the running effect's (`engine.md`) |
| Vectors 2 to 11 | Ours |
| Vertical blank interrupt | Ours, once the drive is off, about two seconds after loading (`timing.md`). The first effect starts then. |
| Other interrupts | Masked from then on |
| Traps | Still the ROM's, including its memory below `$E4F8` |

Another ROM will have other values. The boot sector checks `_membot` and
`_memtop` instead of relying on these. What may be reclaimed once the ROM is no
longer needed is decided with the memory map in roadmap phase 5.

## Crashes

`src/engine/exceptions.s` takes vectors 2 (bus error) to 11 (line F). An
exception stops the machine with a red screen and leaves a record at a fixed
place, four bytes after the load address:

| Address | Size | Content |
|---|---|---|
| `$10004` | word | Vector number, 0 if nothing has happened |
| `$10006` | word | Status register |
| `$10008` | long | Program counter |
| `$1000C` | long | Address accessed, for bus and address errors only |
| `$10010` | 16 longs | `D0`-`D7`, `A0`-`A7` |

The program counter is that of the instruction itself for an illegal
instruction. For a bus or address error it can be a few bytes further on.

This also catches `move ccr,<ea>`, which the assembler lets through and the ROM
would have emulated (`toolchain.md`).

If the exception happens while the stack pointer is unusable, the CPU halts
instead and the record stays empty.

## What the build leaves

| File in `build/` | Content |
|---|---|
| `demo.st` | The floppy image. The same sources always give the same bytes. |
| `demo.json` | Manifest: checksums, sizes, sector range, load and entry address, tool versions, source revision |
| `bootsector.lst`, `payload.lst`, `packed.lst` | Listings with addresses, bytes and nominal cycle counts |
| `*.scr`, `*.pal`, `*.tab` and others | The pictures, palettes and tables made from code, listed in `generatedFiles` in `tools/build/build.ts` |
| `bootsector.bin`, `payload.bin` | As assembled. `payload.bin` is not packed: this is what is in memory in the end |
| `packed.bin` and other `packed.*` | What is on the disk instead, and its parts |

The build fails, and leaves no image, if a tool is missing, a source does not
assemble, a part does not fit, or the finished image does not pass
`imageProblems`, which judges it from its bytes alone.
