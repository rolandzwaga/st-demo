# Timing and interrupts

Who serves the interrupts, how to find out what a routine costs, and what the
first measurements say. All figures here were measured in Hatari 2.6.1 with this
project's machine profile. They are not proof of what a physical ST does.

## Who serves the interrupts

At the start the ROM does. The demo waits until the ROM has switched the floppy
drive off, and then calls `interrupts_take` (`src/engine/interrupts.s`). From then
on:

| Interrupt | Level | |
|---|---|---|
| Horizontal blank | 2 | Below our interrupt level, 3, so it does not occur. Effects with samples let it in for the last 5 lines of a frame (`sound.md`) |
| Vertical blank | 4 | Ours: counts the frame and plays the music (`sound.md`), 480 cycles plus entry. An effect can put `borders_vbl` in its place, which also counts (`engine.md`). |
| MFP: 200 Hz clock, keyboard, everything else | 6 | Masked; stays pending |

`interrupts_restore` gives everything back. Three things to know:

- **There is one frame counter**, the ROM's own `_frclock` (`$466`). Our handler
  goes on counting there, so waiting for a frame works before, during and after.
- **The ROM's disk functions do not work in between.** They need its 200 Hz
  clock. Its floppy handling stops too, hence `drives_wait_off` first: without
  it the drive stays selected, with its light on.
- **The MFP is masked, not disabled.** A key pressed in the meantime stays
  pending. With the interrupt disabled it would be lost, and the keyboard would
  be dead after going back to the ROM. A test does exactly this.

## Measuring a routine

```bash
npm run measure -- palette_fill src/engine/palette.s --setup 'move.w #$700,d0'
```

```text
palette_fill: 352 cycles per call, 0.22% of a PAL frame
Measured in Hatari, average of 100 calls, interrupts off, without the call itself.
The listing's nominal figures add up to 316.

     times    cycles   nominal  instruction
         1         8         8  lea palette.w,a1
         1         4         4  moveq #PALETTE_COLOURS-1,d1
        16         8         8  .next: move.w d0,(a1)+
        16     12.25        10  dbra d1,.next
         1        16        16  rts
```

Give the label, the file it is in and any files it needs. `times` is per call,
`cycles` each time, on average.

| Option | |
|---|---|
| `--setup <instruction>` | Runs before every call and is not counted. For parameters; repeatable. |
| `--calls <n>` | How often to call it, 100 if not given. |
| `--handler` | It is an interrupt handler and ends in `rte`. |

- The total includes the `rts` or `rte`, not the call or the interrupt's entry.
- What the routine calls is counted too, also in the ROM.
- Interrupts are off, so a routine that waits for one never returns. That, and a
  crash, is reported as an error.
- They start at frame 1,120, when even a large source has been loaded.
- The calls have 1000 frames in all. Ask for fewer calls if that is too short.
- The program, listing and Hatari log stay in `build/measure`.

Use the measured figure, not the nominal one. On the ST the CPU can only reach
memory every four cycles, so an instruction listed as 10 usually takes 12.

## One interrupt per scanline

`src/experiments/raster_budget.s` changes the background colour in each of the
313 scanlines, from the horizontal blank interrupt:

| Per scanline | Cycles |
|---|---|
| Entering the interrupt, average | 58 |
| Handler: save a register, fetch the colour, set it, restore, `rte` | 100 |
| **Together** | **158 of 512** |

That is 31% of the frame, for a single colour change per line. The same figure
comes out of two separate measurements: what the profiler counts, and how much
less a counting loop gets done.

**It is not steady.** The change lands 17 to 37 pixels into the picture and
moves from line to line in steps of 4, a spread of 20 cycles. Entering an
interrupt takes a varying time. Border removal needs better than that, so an
interrupt alone will not do: the code has to synchronise with the beam after it
is entered. `borders.md` tells how.

One trap found on the way: with both interrupts on, the vertical blank interrupt
arrives during the first instruction of a horizontal one. A status register
changed on the stack there belongs to that handler, not to the main program.

## No two boots are the same to the cycle

Hatari varies how long the keyboard takes to answer, as a real one does, with
random numbers seeded from the clock once per second. The ROM talks to the
keyboard during the boot, so the demo starts a few cycles earlier or later each
time.

- Never rely on where in the frame the program starts. Synchronise.
- Runs started within the same second are identical. To test a cold boot more
  than once, start the runs in different seconds.
- The demo starts in one of two frames, 8 apart (24 boots). To compare a moving
  picture, go by the effect's own count of frames, not by those since power-on.
- A test should not expect the exact number of times a loop ran. Cycles per
  call are not affected.
