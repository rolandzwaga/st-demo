# Opening the borders

How the demo fills the screen, what the code relies on, and what was measured.
All figures are from Hatari 2.6.1 with this project's machine profile. They are
not proof of what a physical ST does.

The code is `src/engine/borders.s`. `effect_picture` uses it with all four borders open, a
diagnostic picture (`tools/graphics/overscan.ts`) and a raster bar.
`src/experiments/open_borders.s` opens any combination, for the tests.

The demo itself uses it in two ways (`effects.md`):

- **The plasma** has a handler of its own, made from the macros in `borders.s`, with the
  same switches at the same cycles and 16 colours per line in between.
- **The title** opens only the lower border, and not in an interrupt handler. At the end
  of its frame it waits for the last line, synchronises on the video address in the same
  way, and switches to 60 Hz for some 80 cycles.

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

Three effects use the free pieces: `plasma.s`, `title.s` and `stars.s` (`effects.md`). For
that, `borders.s` has macros for lines in which nothing else happens. A warning for such code:
on the ST every access to memory waits for a multiple of 4 cycles. So `lea (a5,d2.w),a4` takes 16
cycles, not the 12 of the 68000's tables. `npm run measure` shows it.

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
