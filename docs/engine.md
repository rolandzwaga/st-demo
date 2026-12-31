# The engine

What runs the demo's effects, what an effect may do, and who owns which memory.
Figures were measured in Hatari 2.6.1 with this project's machine profile.

The demo is a table in `src/demo/main.s`: which effect, for how many frames, with
which parameter. `sequence_run` (`src/engine/effects.s`) goes through it, and would begin
again after the last one. That of the demo never ends: it has all frames there are, and does not return. Nothing ever returns to the ROM.

```text
sequence:
        dc.l    effect_title,932,0
        dc.l    effect_land,683,0
        dc.l    effect_tunnel,725,tunnel_view
        dc.l    effect_tunnel,689,tunnel_star
        dc.l    effect_stars,1214,0
        dc.l    effect_solid,1325,0
        dc.l    effect_plasma,1094,0
        dc.l    effect_legion,1536,0
        dc.l    effect_face,1280,face_dark
        dc.l    effect_monks,1188,0
        dc.l    effect_face,516,face_hands
        dc.l    effect_face,700,face_scream
        dc.l    effect_lake,$7fffffff,0
        dc.l    0
```

An entry's frames count from the end of the one before it, so they include the
change. However long a change takes, the sequence stays level with the music
(`sound.md`).

`effects.md` describes them. The engine itself is tested with another program,
`src/experiments/engine_test.s`, and two effects that are not meant to be pretty.
`effect_picture` shows the diagnostic picture with all borders open and does nothing per
frame. `effect_box` moves a box over an ordinary screen and uses everything the other
does not: its own memory, two screen buffers, work in every frame, and the beat of the
music.

## What an effect is

Six longs:

| | |
|---|---|
| `init` | Prepares everything. Returns the screen in `a0` and the palette in `a1`. |
| `frame` | Called once per frame, right after the vertical blank interrupt. |
| `shutdown` | Undoes whatever the engine does not know about. |
| Interrupt handler | Serves the vertical blank while the effect is shown: `vbl_handler`, `borders_vbl` for open borders, or one of its own, such as `plasma_vbl`, that also does the effect's work. |
| Memory | Bytes it needs, a multiple of 4. |
| Cleared | So many bytes from its beginning on have to be 0 when `init` is called, a multiple of 4. A quarter of a megabyte takes 4 frames to clear, in the dark, so an effect that writes all of it anyway asks for none. |

The engine runs it like this:

1. The display is black, with closed borders and the plain interrupt handler.
2. The effect's memory is cleared as far as it wants that, and `init` is called. In the rest is what the effect before it left. `init` can clear any part of it with
   `memory_clear`.
3. The effect's screen and handler come in, still in black. One frame later the
   palette does, at its darkest. With `borders_vbl` the raster bar is already seen in
   that frame.
4. `frame` is called until the time is up. The colours come up in the first frames and
   go down in the last ones.
5. The display goes black again, `shutdown` is called, and the engine checks that
   the effect stayed within its memory.

**The change.** Every effect fades in and out (`src/engine/fade.s`). There are seven levels
of brightness, `fade_level` 1 to 7, and three frames at each, so a fade takes 18 frames to or
from full brightness. An ST component has eight values, so white takes even steps of one.
Between the two fades the screen is black for as long as clearing the memory and `init`
take: 14 to 86 frames, and longer before the drops: there the tune has samples as well, a voice. The handler
between two effects, `black_vbl`, plays them, a line at a time, while `init` goes on at interrupt level 1. The next
effect is not shown before the voice is through.

`fade_level` follows from the frames an effect has had and has left. With `vbl_handler`, the
engine sets the darker palette itself. That leaves two things to the effect:

- What it writes to the palette has to go through `fade_colour` or `fade_palette`.
- With an interrupt handler of its own it gets its palette once, at full brightness, and has
  to follow `fade_level` itself. All effects of the demo do: `fade_shades` makes
  their colours at every level beforehand. `borders_vbl` does not fade.

## The contract

**Registers.** All three routines may change every register except the stack
pointer.

| Routine | Gets |
|---|---|
| `init` | `a5` = its memory, `d0.l` = the parameter from the table |
| `frame` | `a5` = its memory, `d0.l` = the frame of this effect, from 1 |
| `shutdown` | `a5` = its memory |

**Stack.** 1 KiB in all, on which `borders_vbl` needs 50 bytes. An effect that
needs more than 512 bytes has to use its own memory.

**Time.** `frame` has to be done before the next vertical blank. If it is not, frames are
missed: the engine counts them in `frames_missed`, and `d0` jumps ahead. So an
effect should work out its state from the frame number, not add to it frame by
frame. It ends on time either way. With `borders_vbl` only some three scanlines
are left for `frame`, and a late frame loses its borders (`borders.md`).

An effect that draws ahead may take longer than a frame in `frame`, as `effect_solid` does. Then its handler has to
stand in for the engine: it calls `fade_follow` in every frame, and sets `effect_frame` to the frame before this one, so
that the engine does not count frames as missed in which nothing was. It counts those itself in which something was.
And `frame` must not begin anything that would not be done by `sequence_due`.

**Samples.** An effect with a handler of its own can play the sampled sounds of the tune
(`sound.md`). It has to call `samples_begin` in `init`, have `samples_end` as its `shutdown`, begin its
handler with `samples_open`, use `samples_follow` in it, end it with `samples_close` before
line 308, and play one sample in every line in between. Instead of `music_tick` it can use the three macros that this consists of, where it has the time. The end of RAM, from `samples_room` on,
is not its own then, and the build checks that. It knows by the `shutdown`, so an effect that only calls `samples_expand`, as the crash does, has that one too. `frame` runs at interrupt level 1 and is interrupted by the last
lines of the frame. If it is late, the borders stay open and no frame is lost, as long as it is done in the
next one. When an effect reaches that far with its own memory, the engine notes that the samples are
gone (`samples_ready`), and the next `samples_begin` unpacks them again.

**What belongs to whom.**

| | Owner |
|---|---|
| Video base address | The engine while changing over. After that the effect, through `screen_address`. |
| Palette | The effect, within the rules for fades above. The engine makes it black at the end. |
| Resolution, 50/60 Hz, vector `$70` | The engine, and `borders_vbl` within a frame. It resets them at the end. |
| The sound chip | The music (`sound.md`). It plays on through every change. |
| Other vectors, the MFP | An effect that changes them must put them back in `shutdown`. |
| Interrupt level | The engine: 3, or 1 while samples are played, also in `init`. An effect must not change it. |
| Vector `$68` | `samples.s`, while an effect has samples |
| `_frclock` | Every vertical blank handler must count it, and call `music_tick`. |

**Documentation.** Every effect says in its header what it needs: memory,
screen, interrupt handler, sound chip, the cost of a frame, and whether it can
be ended at any time.

**What is checked.** A guard value follows the effect's memory. If it is gone
at the end, the demo stops with an orange screen. If the machine has too little
memory for an effect, it stops with a cyan one. Nothing else is checked while
running. A test compares the vectors, masks and video mode over ten minutes of the engine's test program.

## Memory

| Addresses | Now | |
|---|---|---|
| `$0`-`$7FF` | | Vectors and the ROM's variables |
| `$800`-`$E83` | 2 KiB | Was the ROM's. The variables of `vectors.s`, up to `$9FD`; the rest is free |
| `$E84`-`$FFFF` | 60 KiB | The samples and the voice as they are on the disk, a byte each (`sound.md`). The landscape borrows `$1000`-`$1D69` for tables that need a short address, and puts the samples back. |
| `$10000`-`loading_end` | 33 KiB | The loading screen (`boot-process.md`). In the end its picture is the last one of the demo. |
| `main`-`data_start` | 71 KiB | Code |
| `data_start`-`stack_end` | 86 KiB | Data: pictures and tables |
| `stack_end`-`stack_top` | 1 KiB | Stack |
| `tune`-`kept` | 60 KiB | The tune (`sound.md`). The samples are behind it until the demo has the ROM's memory for them. |
| `kept`-`effect_memory` | 316 KiB | What the ending, the stars, the solid cross, the face, the wall and the procession unpack (`packing.md`). `main` puts it there when the samples are gone. |
| `effect_memory` to the end of RAM | 393 KiB | The running effect's. |
| The last 84 KiB of that | | The samples as they are played, for the tunnels, the crash and the plasma |

`npm run build` prints the real figures, what each effect in the sequence needs and
how much is left. They are also in `build/demo.json`. A sequence that needs more
than 1 MiB does not build.

**It is full.** The solid cross, whose samples are at the end, leaves 0.2 KiB, and the procession and the lake 1.6. Nothing can be added to code and data without taking something else out.

**Memory that is over.** The demo goes through its parts once. So what a part had packed in `kept` is free once it has unpacked it, and that is where some of the later ones put what does not fit into their own memory:

| | Is where |
|---|---|
| The solid cross: its tables, and the lists of the crash | the stars were (`solid_spare`) |
| The face and the wall: the flame | the stars and the solid cross were (`face_spare`) |
| The lake: its tune | everything but the lake itself was (`lake_song`) |
| The lake: the sky without hands, and what the surface covers | the tune of the demo was (`lake_spare`), once its own tune plays |
| The lake: tables that need a short address | the samples were, below `$8000` |

`main.s` stops the build if one of them does not fit. For this the packed data is in the order in which it is needed longest: that of the lake first (`tools/build/kept.ts`).

**Taking memory back from the ROM.** After `interrupts_take` nothing of the ROM runs
any more, so its screen, the 32 KB at the top of RAM, is taken: the limit is
`_phystop`, not `_memtop`. The rest of its memory, below the load address, was left
alone until the samples needed it. The demo writes over it as soon as it has the interrupts, so it
cannot give the machine back any more. It never does. The variables below `$800` stay. This
settles research gap 7.

There is no allocator. An effect has one block of a size known at build time and
divides it up itself. Screens must be on a 256-byte boundary; the block starts on one.

## Adding an effect

1. Write `src/effects/<name>.s` with its header, six longs and routines.
2. Include it in `src/demo/main.s`. Large data goes after `data_start`.
3. Add it to the sequence.
4. Measure `frame` with `npm run measure` (`timing.md`) and put the result in the header.

What the engine does not have, because nothing needs it yet: transitions other than
a fade through black, end conditions other than time, and more than one
set of open borders per program (`borders.s` is assembled for one).
