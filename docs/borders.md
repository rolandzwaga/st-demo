# Opening the borders

How the demo fills the screen, what the code relies on, and what was measured.
All figures are from Hatari 2.6.1 with this project's machine profile. They are
not proof of what a physical ST does.

The code is `src/engine/borders.s`. `effect_picture` uses it with all four borders open, a
diagnostic picture (`tools/graphics/overscan.ts`) and a raster bar.
`src/experiments/open_borders.s` opens any combination, for the tests.

Every effect of the demo has all four borders open (`effects.md`). Each has a handler of its
own, with the same switches at the same cycles and its own work in between.

## The result

| | Ordinary screen | All borders open |
|---|---|---|
| Lines displayed | 200 | 276, of which 274 can be seen |
| Bytes read per line | 160 | 230, but 160 for the first |
| Visible picture in Hatari | 320 x 200 | 412 x 274 |
| Screen memory | 32,000 bytes | 63,410 bytes |

- The first line keeps its side borders: the code synchronises on it.
- The last two lines fall into the vertical blank. The hardware reads them, but
  they are not shown.
- 230 bytes are 460 pixels. Hatari shows 412 of them. How many a monitor shows
  depends on the monitor.

It works the same in all four wake-up states (`hatari-testing.md`), across twenty
cold boots in different seconds, and in every capture of a ten-minute run.

## How it works

The GLUE chip switches the display on and off by comparing counters with fixed
values, and the values depend on the frequency and resolution set at that moment.
Change the setting while it compares, and it misses the end of the picture, or
sees the beginning earlier. The two registers are `$ffff820a` (`sync_mode`: 2 for
50 Hz, 0 for 60 Hz) and `$ffff8260` (`shift_mode`: 0 for low resolution, 2 for
high).

| Border | What is written | Why |
|---|---|---|
| Top | 60 Hz over the end of line 33 | At 60 Hz the picture starts at line 34, not 63 |
| Bottom | 60 Hz over the end of line 262 | At 50 Hz the picture would end at 263 |
| Left | High resolution at cycle 0, low at 12 | High resolution starts at cycle 4, not 56. 26 bytes more. |
| Right | 60 Hz at cycle 376, 50 Hz at 384 | At 50 Hz the line would end at 376. 44 bytes more. |
| Stabiliser | High resolution at cycle 444, low at 456 | See below |

Lines are counted from 0 in a frame of 313, cycles from 0 in a line of 512. The
display positions are those of wake-up state 1; the others are 1 to 3 cycles later.

**The stabiliser.** The Shifter takes data in groups of 8 bytes, and 230 is not a
multiple of 8. According to Alien's article it then carries the rest over, and
the following lines shift. A short switch to high resolution at the end of the
line puts it back in step.

**Synchronising.** The vertical blank interrupt comes a few cycles earlier or
later each time. That is good enough for the top border, but not for the sides. So the code
watches the video address counter's lowest byte, `$ffff8209`, which leaves 0 when
the first line is fetched. How far it has got tells how late the code is, and a
shift instruction by that amount takes up exactly the difference.

After that everything is counted: each line is 128 times 4 cycles of code.

## What it needs

- **313 lines of 512 cycles**: PAL, 50 Hz.
- **No other interrupt** while it runs. `interrupts_take` sees to that.
- **The CPU asleep in `stop`** when the interrupt comes. Running code finishes
  its instruction first. With a loop of `mulu` instructions the top border failed
  in more than a third of the frames.
- **The picture on a 256-byte boundary**, or the counter's lowest byte does not
  start at 0.

A frame that comes too late keeps its borders, and the next one is on time again.
Without that rule one late frame made every following one late.

## How much room there is

Each delay was changed and the picture compared, in all four wake-up states:

| | Works | Fails |
|---|---|---|
| Everything after synchronising | As it is | 4 cycles earlier or later |
| Top border pulse | 24 cycles earlier to 24 later | 36 cycles earlier or, in states 2 to 4, later |

The CPU can only write every 4 cycles, so for the side borders there is a single
right place. It is the right border that sets it: the write has to take effect
after the 60 Hz end of the line and no later than the 50 Hz one, 4 cycles on.

## What is left of the CPU

Counted from the code, which the traces confirm takes 512 cycles for each line.
Of these, 72 go to the switches and the loop. The other 440 are free, in three
pieces of 356, 52 and 32 cycles, for code that always takes the same time. The
raster bar uses 20 of them.

Before the first line some 17,000 cycles are spent waiting. The music is played
there, in 348 (`sound.md`); the rest is free for other code that always takes the
same time. `TOP_DELAY` has to make up for it. After the last line only about three lines are left before the
next frame. The last two of the displayed lines are in the vertical blank. An effect that
leaves them out has five.

All effects use the free pieces: `plasma.s`, `title.s`, `stars.s` and `tunnel.s` (`effects.md`). For
that, `borders.s` has macros for lines in which nothing else happens. A warning for such code:
on the ST every access to memory waits for a multiple of 4 cycles. So `lea (a5,d2.w),a4` takes 16
cycles, not the 12 of the 68000's tables. `npm run measure` shows it.

### Without the loop

Code without a loop needs 56 cycles per line for the switches, and has 456 free, 89%:

| Cycle | | Cycles |
|---|---|---|
| 508 of the line before | Left border | 20 |
| 16 | free | 356 |
| 372 | Right border | 16 |
| 388 | free | 52 |
| 440 | Stabiliser | 20 |
| 460 | free | 48 |

Here an instruction counts from where it begins; it writes 4 cycles later.

**No register holds a value.** The usual switch writes a value from a data register. `tunnel.s`
writes the address registers instead: `move.w a0,(a0)` with `$ffff8260` in `a0` sets high
resolution, and `move.w a1,(a1)` with `$ffff820a` in `a1` sets 50 Hz. The chips look only at
bits 8 and 9 of a word, and in these two addresses they happen to be right. A third register
with 0 in it does low resolution and 60 Hz. So all eight data registers are free. Hatari's
source and SYNC's library say the same about the bits.

**Weaving.** `tools/weave/weave.ts` fills the free pieces. It gets their lengths, the steps of
the work and how long each takes. It looks for an order in which every piece is full to the last
cycle. Up to eight groups of blocks are begun at the same time, each in a register of its own, so
that there is always a choice between steps of 16 and of 20 cycles. In the tunnel it was seven after
the samples needed one of the registers, and 1.6% of the time is lost.

One rule was found the hard way. `or.l d16(An),Dn` takes 18 cycles, and 20 because the next
instruction has to wait for memory. In front of a switch it takes 18, and the switch comes 2 cycles
early. In wake-up states 1 and 3 nothing was to be seen; in 2 and 4 the picture fell apart. So
no `or.l` may come right before a switch.

### Can the switches be cheaper?

Looked into, and not used:

| Idea | Cycles per line | Why not |
|---|---|---|
| Leave the stabiliser out | 36 | 230 bytes are not a multiple of 8, see above |
| Leave the right border closed at the 60 Hz place, 184 bytes per line | 36 | A multiple of 8, so no stabiliser, but the right border stays |
| Stabilise within the left border's switch, by way of medium resolution, as Closure by Sync does | 40 | The cycles depend on the wake-up state, so the demo has to find out which one it is. Hatari only knows the patterns it was taught, so it cannot tell us whether ours are right |
| Open the right border with high resolution | 40 | Leaves 28 broken pixels in the picture |

The most any of them could win is 4% of a line. Filling the free pieces won more: before it the
tunnel left 16% of the frame unused, with the borders closed.

SYNC's library for programmers supports the STE and all four wake-up states of the ST. For a line
of 230 bytes it uses the same three switches as we do, at the same cycles in all of them. That is
a good sign for a real ST, but not a test on one.

## The picture in memory

`toOverscanMemory` lays a picture out. For all borders open: 160 bytes for the
first line, then 275 lines of 230 bytes. With the left border open the picture
appears 4 pixels further left, so the first pixels of a line cannot be seen.

230 bytes are 28 groups of 16 pixels and 6 bytes of a 29th, whose last plane is
missing. It lies outside what Hatari shows.

## Limitations

- **Hatari does not show what the stabiliser is for.** Without it the picture is
  the same, in every state. That it is needed, and that it works where it is, rests
  on the references alone.
- **Some STs start the picture elsewhere.** Alien reports old GLUE chips with the
  50 Hz picture 16 lines higher. For those the bottom border needs a second
  pulse. Hatari does not emulate them, and the code does not provide for them.
- **The raster shows in Hatari's two blanked lines** if it goes on there, so it
  stops before them.
- The spec suggests a moving marker or frame counter in the picture. It was left
  out: it would make every golden frame depend on the exact frame number. The tests
  read the frame counter in memory instead.

## References

- Alien (ST Connexion), "Overscan Techniques": part 1 in
  [Alive 9](https://alive.atari.org/alive9/ovrscn1.php), part 2 in
  [Alive 11](https://alive.atari.org/alive11/oscan2a.php). The mechanism, the
  stabiliser and an example with its timing.
- Flix (Delta Force), ["Fullscreen-Programming"](https://pub.dss.in.tum.de/brandt-research/fullscreen.txt).
  The synchronisation and the line layout.
- Hatari 2.6.1, `src/video.c`: the positions it compares with, in each state.
- SYNC, [SYNC-scroll](https://git.sync.wtf/sync/SYNC-scroll): which switches open a line in
  which wake-up state, and how long the line is then. Only read; none of its code is here.
