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
   attempts each, and checks the payload's sum. As soon as the first part is in memory,
   it checks that and calls it, which unpacks and shows the loading screen. From then on the
   ROM calls `loading_vbl` in every frame, which makes it move (`effects.md`).
3. It jumps to the payload's first instruction (`src/demo/packed.s`). From here
   on nothing returns to the ROM.
4. That unpacks the demo and starts it (`packing.md`).
5. The demo (`src/demo/main.s`) takes a stack and the CPU's error exceptions for itself, waits for
   the drive to stop, takes the interrupts and starts its sequence of effects
   (`engine.md`).

| Measured, in frames since power-on | |
|---|---|
| The ROM's own screen, white | until about 340, 7 seconds |
| Black, then the loading screen | 401 to 410, 8 seconds |
| Everything is loaded | about 715, 14 seconds |
| It is unpacked, and the drive has stopped | about 800 |
| The first effect | 857 to 861, 17 seconds; it differs from boot to boot |

With an original TOS 1.00 or 1.04 UK, also in Hatari, all of this is earlier (eight boots with each):
the loading screen is there at 248 to 262, everything is loaded at 526 to 542, and the first effect
comes at 673 to 687. Before the first sector of each side was left empty ("One turn for each side",
below), each side took these ROMs two turns, and the first effect came at 927 to 942. All this was with 269
sectors. There are 1,014 now, as the music has samples and a voice, and the demo nine more parts: 93 more sides. In Hatari with EmuTOS
everything is loaded at about 1,617 then, and the first effect comes at about 1,780, 36 seconds after the machine was switched on. The blood in the loading
screen rises for that much longer.

The white screen is not ours to change. Until the ROM calls the boot sector, none of our
code is in the machine. On a real ST it is the ROM that shows it too.

There is no second-stage loader: what unpacks the demo does not load anything. Loading,
error handling and payload validation fit into the boot sector, with 204 bytes to spare.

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
| 18-1439 | Data. The payload is here from 19 on, in all sectors but the first of each side. |

It is a normal TOS disk. The payload is also a file on it, `DEMO.BIN`,
read-only, so that anything that writes to the disk leaves its sectors alone.
The empty sectors are part of the file. The boot sector does not use it; it goes by sector numbers.

### One turn for each side

An original TOS reads all sectors of a side with one command. Before that it has the disk
controller seek the track and check it, even if the head is there already (*Atari ST
Internals*, pages 316 to 332). The controller checks by the next sector header that comes by.
After the last sector of one side that is the header of sector 1 of the other, so a command to read
sector 1 comes just too late, and waits a whole turn of the disk, 0.2 seconds.

So sector 1 is empty, and the payload begins in sector 2 of each side. For that one the ROM is in
time. Measured in Hatari, from the loading screen on, with EmuTOS and with a copy of the
original's way to read, made after the listing:

| | EmuTOS | The original's way |
|---|---|---|
| Nine sectors of each side | 263 frames | 513 frames |
| Eight sectors, without the first | 291 frames | 291 frames |

With TOS 1.00 and 1.04 themselves it is the same: from the loading screen on, they take as long as
EmuTOS, within the 2 frames that this was measured to.

The ROM may begin with a side 32,000 cycles late, 4 ms, and still be in time. With 48,000 it is not.
On a real drive this also depends on how the disk was formatted. To miss the sector costs time and
nothing else. A test checks the time; it is of use with an original TOS (`hatari-testing.md`).

The boot sector:

| Offset | Content | Value |
|---|---|---|
| `$00` | Branch to the code | |
| `$02` | Name | `Loader` |
| `$08` | Serial number, 24 bits | Derived from the payload |
| `$0B`-`$1D` | BIOS parameters, Intel byte order | The standard ones for this format |
| `$1E` | `execflg` | 0, unused |
| `$20` | `ldmode` | 1: load sectors, not a file |
| `$22` | `ssect`, first sector | 19 |
| `$24` | `sectcnt`, number of sectors | |
| `$26` | `ldaddr`, load address | `$6DC00`, behind the unpacked demo |
| `$2A` | `fatbuf` | 0, unused |
| `$2E` | `fname`; only we use it for this | After how many sectors the payload is called a first time, 0 for never |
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

There are two:

- `payload.bin`, the demo itself, assembled for `$10000`: `defaultLoadAddress` in
  `tools/build/build.ts`
- `packed.bin`, which is on the disk and unpacks the other one (`packing.md`), assembled for
  the address behind it

Both are raw binaries. The first instruction is the entry point. The build passes the address
to the assembler (`LOAD_ADDRESS`), and writes that of the second one into the boot sector.
Experiments have no loading screen. They are not packed, and load behind a black screen.

On the disk it is padded to whole sectors. Its last four bytes make the sum
over all of it come out at a fixed value (`tools/disk/payload.ts`). The sum
depends on the order of the data, so it also notices sectors that were loaded
to the wrong place.

The packed payload has two parts. The first one, 41 sectors with the unpacker and the loading
screen, ends in a correction of its own and has the same sum. When it is there, the boot sector
calls it, 4 bytes behind the load address. When everything is there, it jumps to the load
address.

The unpacked demo:

| Offset | Content |
|---|---|
| `$0` | Branch to the code, and the crash record |
| `$100` | What makes the loading screen move, `src/demo/loading.s` |
| `$5E0` | The loading screen's 16 colours |
| `$600` | The loading screen, 32,000 bytes. What is displayed is a copy of it, just below the ROM's screen. |
| `$8300` | The code, and then all other data |

The title effect shows the same picture with longer rays and more around it.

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

When the payload is entered: as above, with the packed payload at `$6DC00` and, unpacked, the demo at
`$10000`. The demo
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
`_memtop` instead of relying on these, and the loading screen sets low
resolution itself: the BIOS of June 1985 chooses the resolution by `defshiftmod`
(`$44A`), which its reset code does not clear (*Atari ST Internals*, pages 268 to
271). What may be reclaimed once the ROM is no longer needed is decided with the
memory map in roadmap phase 5.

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
