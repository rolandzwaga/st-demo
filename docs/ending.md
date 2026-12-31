# The ending

The last part of the demo, `effect_lake`: what happens in it, and how it is done. All figures were measured in Hatari 2.6.1 with this
project's machine profile. They are not proof of what a physical ST does.

After it there is nothing. The demo does not begin again: the last picture stays until the machine is reset, and the sound chip is silent.

## What happens

Frames since the lake is seen, 50 a second. `tools/ending/times.ts` has all of them, for the pictures, for the 68000 code and for the sound.

| From | |
|---|---|
| 0 | A moon over a lake of blood, and it is a skull. The water moves, and nothing else |
| 300 | Arms come out of it, 22 in the end, and sway |
| 900 | All of them stop, and so does every sound |
| 984 | They have noticed you, and turn, one after the other |
| 1128 | A hand takes hold of the picture itself, and at 1168 the other one |
| 1240 | They pull, six times, and each time the surface comes further up |
| 1560 | You are below. The moon gets smaller, and past you rise those who went before |
| 2330 | The last light is gone. The heart has beaten slower, skipped a beat, and stopped |
| 2500 | 666. At 2620 it becomes 667, and that is you. At 2760 it runs down |
| 2900 | The logo of Spirits of Doom, full of blood. From 3030 to 3410 that runs out, until there is dead iron |
| 3700 | One heartbeat, and the eyes of the goat are open |
| 3800 | Nothing happens any more |

## The lake

`src/effects/lake.s`; the model is `tools/graphics/lake.ts`. 25 pictures a second, 320 x 272: the borders above and below are open.

**Two kinds of lines.** Above line 128 the picture has 8 shades in three planes and never changes. From there on two planes are for the water and
two for the arms. So an arm needs no mask, whatever is behind it stays as it is, and the arms and the water are drawn by two different
parts of the program that do not know of each other.

**The water is a mirror.** Each of its 124 lines is another line of the sky, chosen by two waves with 64 phases each, which are higher near you than at the
horizon. How bright a line is goes with the first of them, and it has 4 colours of its own, out of 96 steps from the brightest red to black.

**Half of a picture in each frame.** `lake_raster` is an interrupt handler for timer B, and has the CPU from line 128 to the last one. A line has 512 cycles, and
the handler needs only some of them for the four colours. In the others it copies half a line of the next picture, 40 bytes from the sky and 40 from the arms. After two
frames that one is ready.

**The arms** are of 2 kinds in 4 sizes, each in 8 poses and 3 more in which it turns to you. The ST makes a third kind of the first one, the other way round.
They are drawn into a layer of their own, 12.5 times a second, by the program, which has what the handler leaves: about half of the frame.

**The hands** are in front of everything, so they have to be in the upper part too, where there is no plane left for them. But they do not move by themselves. They only come and get
pulled down. So all of it is prepared: screens and layers with 3, 6 and 9 of their columns, while the arms stand still and watch you. A pull then only means that another line of these is
taken.

**The surface** comes up in front of the picture, a wave with a bright edge 16 lines high. Only those are put together pixel by pixel. Below them is the
blood, which is no picture at all: colour 0 with a different red in every line, up to the edges of the monitor. The interrupt for that has to wait for the end of an
instruction, and the program uses some long ones. So now and then the red of one line begins some pixels late, far out in the left border: 29 is the most that was seen.

Just before you are below, the program needs 16 frames to make the first picture from there. Nothing can be seen of that: the surface has left the screen above by then.

## Below the surface

`src/effects/deep.s`; the model is `tools/graphics/deep.ts`. 25 pictures a second, 320 x 272.

**The moon has 62 sizes, and one is on the disk**: the largest, of which the ST makes one with a byte for each pixel. For each size `deep_row` writes a program that makes one line of it, with
code for each pixel, and runs that for line after line whenever a picture is ready early. When all lines are there the moon is that large from
then on. So its size depends on the time that is left, but it only ever lags by one or two. The test reads the size, and compares the picture with one of that size.

**A wave goes through it**, of up to 2 pixels: each line is copied shifted by its own amount.

**Those who went before** are 12, in 3 sizes. Each has columns of 16 pixels for itself as long as it is there, so it is only copied, without a mask. That none ever
meets another one or the moon is checked by a unit test, for all 385 pictures.

**Bubbles** are one plane, across everything.

`deep_line` changes the red of the background in every line. It is the only thing that has to be exact, and needs 92 cycles of a line. No
instruction in this part takes longer than about 50 cycles, as an interrupt has to wait for the end of one.

## The number and the logo

`src/effects/last.s`; the model is `tools/graphics/last.ts`.

**The number** is made of strips, 2 pixels wide. When it runs down each one falls for itself, some earlier, and gets longer.

**The logo is the one of the loading screen**, which is still in memory, on an ordinary screen of 200 lines, 50 pictures a second. Its letters have colours 8 to 15 to themselves. Now these are
others in every line: `last_line` writes all eight between two lines. There are 32 steps from blood to iron, and which one a line has depends on
how far the blood has sunk, and that is not the same in all lines. So 1,600 colours change in a frame, and the letters are never drawn again. Only the drops are, 256
in all and up to 80 at once, for at most 80,000 cycles.

The seal behind them gets dark at the same time. In the end the eyes are the only thing left that is red. They have no colour of their own: for the nine lines they are in, one of the seal's is
another one.

The program goes on to run, since the interrupts do, but writes the same picture again and again.

## The sound

`tools/sound/drowning.ts`: 3,800 frames, 76 seconds, in the same format as the tune of the demo (`sound.md`), and without samples. Everything in it is something that is seen, at the frame in which
it is seen: `times.ts` is the only place for both.

- Your heart is the second voice from the beginning on, and it gets faster when they pull.
- The lake is the third one, noise that comes and goes, and a wave with each pull. Below the surface it is a low tone that sinks as you do.
- The first one is what moans, creaks and bubbles, and what drips in the end.
- Before the arms turn to you there is nothing, for 84 frames.
- As 666 becomes 667 there is a knell.

After the last frame `music_stop` silences the chip, and `music_tick` plays that silence for ever.

## Where it comes from

`tools/ending/scene.ts` describes the skull, the arms, the hand and those who went before as formulas, distance fields like the face in the dark (`effects.md`), and `shapes.ts` draws them with
light from the moon. That takes longer than a build should, so the result is in `assets/ending.bin`, 30,335 bytes. Make it again after a change in `scene.ts` or `shapes.ts`; a test says when that is necessary:

```bash
npm run sculpt:ending
```

## Memory

It has the 393 KiB that every effect has, and 1.6 KiB of that are left. It needs more, and there is more, as nothing comes after it: the samples below `$10000`, the tune, and what other effects had packed. What
has been shown is overwritten by what comes next: the arms by the screens with the hands, those by the moon and the others, and those by the number and the drops.

On the disk the ending is 48,102 bytes, a tenth of all.

## How it is tested

- `tests/integration/ending.test.ts` boots the floppy image and compares more than 270 frames of it, in all four wake-up states, with the models, up to the edges of the monitor. Then it waits: ten minutes later
  the last picture is still there, nothing is heard, and no frame has been missed.
- `tests/unit/ending.test.ts` checks the generated data for what the 68000 code relies on.
