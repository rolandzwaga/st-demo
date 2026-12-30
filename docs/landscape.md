# A flight over a landscape

Low over black mountains, along a river of lava, towards a burning sky. It comes between the title and the first tunnel.
`src/effects/land.s` computes and draws it. `tools/graphics/land.ts` is a model of all of that with the same whole
numbers, and has the few tables that the program does not compute. All figures were measured in Hatari 2.6.1 with this
project's machine profile. They are not proof of what a physical ST does.

## The result

25 pictures a second, a new one every second frame, in a window of 320 x 120 pixels. The picture consists of blocks of
4 x 2 pixels. It lasts 592 frames. After 256 pictures the river begins again, and nobody can see where. No picture is late.

| Version of 30 December 2026 | Cycles for a picture, on average over the flight | Pictures a second |
|---|---|---|
| Experiment: 32 steps | 396,127 | 16.7 |
| Experiment: 27 steps, one comparison for each, differences of a byte | 290,490 | 25 |
| Experiment: 25 steps, one pointer, second lines copied | 263,554 | 25 |
| **In the demo: other mountains, computed by the ST** | **267,892** | 25 |

Two frames have 320,512 cycles. The interrupts take 7,500 of them: the music, the colours that flow, and the sky's.

## How it works

**A map of heights.** 256 x 256 places, each a height and what is there. For every column of the picture the program walks
away from the eye along a ray, in 25 steps that get longer. A place is seen if it is higher in the picture than all
places before it. Then it is drawn from there down to where those begin. This way of drawing was made famous by the
game Comanche, on much faster machines.

**The eye moves by whole places**, one row in each picture, and follows the river. It looks where the river goes 34 rows ahead. So what it sees moves exactly, without trembling. It turns more
finely than that: there are 480 rays, one for each pixel, and a picture uses every fourth of them.

**One comparison for each step.** For each row and step a table has the height that is just not seen. A place is one word,
with the height in its upper byte, so it is compared as it is. The row that has been reached is an address: that of
the table's column, and at the same time that of the place where changes are noted. A step takes 44 cycles if it is
hidden and 80 to 100 if it is seen, by the 68000's figures as the ST rounds them.

**Nothing is drawn while walking.** The program only notes in which row something else begins, as the difference between
two numbers, and does so for two columns in one word. Then it adds these up from the top to the bottom, in an address
register, which then points at the pixels of both columns: 24 cycles for a row, and 24 for writing them with `movep`.
Rows with sky are only drawn where the last picture on that screen had land.

**The second line of a row is copied** from row 28 on, where nearly everything is land: 744 cycles for a line instead of 960.
14 registers at a time would take 720, but instructions that long delayed the sky's colours by up to 21 pixels.

**Near places are wider than a column**, so the six nearest steps are the same for two columns. The two nearest are
seldom seen. Without them it is faster by 3,000 cycles or so, but the foot of the mountains becomes flat. So they stayed.

**Three times 21 looks.** A place has one of 21 kinds: lava, its crust, and rock by its light and by how much the lava shines
on it. Each looks different at three distances, darker and darker. A look is two colours for every other pixel.

**The lava flows** because five colours move on every six frames. **The sky** is one colour which gets a new value
every four lines, by an interrupt of the MFP's timer B, which counts lines.

## How the ST computes the land

The map and the tables of the experiment were 220 KB on the disk. The demo has no room for that, so the program makes
them itself. It has the time in which the voice speaks, when the screen is dark. The voice takes a third of the processor.

| Step | Frames | With the voice |
|---|---|---|
| `land_fractal`: 128 x 128 heights by chance | 8 | no |
| `land_mountains`: ridges, and the light on them | 11 | no |
| `land_banks`: how the mountains rise from the river, and what they are made of | 8 | partly |
| `land_map`: the map | 31 | yes |
| `land_patterns`: the pixels of each pair of looks | 2 | yes |
| `land_places`: in which row what is seen, and what is hidden | 5 | yes |
| `land_ways`: the rays | 13 | yes |
| The screens, and the first picture | 5 | yes |

It is ready in the frame after the last word, and nobody waits for it.

**The mountains are chance.** Halfway between two heights is their average and something by chance, less and less the nearer
they are to each other. This is known as midpoint displacement. Where the result goes through zero there is a sharp ridge. The
light is the difference between two neighbours. It is one patch of 128 x 128 places, laid along the left bank. The
right bank has the same patch, half of it further on.

**A bank is one table.** The light and the height of a mountain, and the distance from the river, say how high the land is
there, how light, and how much the lava shines on it. These are 512 rows of 32 words for each side. So a place of the
map takes two instructions, 28 cycles.

**The river winds, and the rows wind with it.** Each is written from where the river is. One that goes beyond the edge of the
map goes on in the next row. That is no mistake: the rays do the same.

**The lava has no waves that move.** It is five colours in long stripes, bent by the mountains that would be there. The palette moves them.

**The tables that need a short address** lie where the tape of samples is. Nobody plays those meanwhile. Afterwards they are put back.

A test compares the map, the tables and the pictures with the model: `tests/integration/demo.test.ts`.

## The sky and the engine

The engine sleeps until a frame begins, and any interrupt wakes it. Timer B would do that 17 times in a frame. So
`land_frame` only returns when the sky is complete, and there is none before the first picture or in the last frame.

## What might still make it faster

A program for each direction of the rays: then every second step along a ray needs no addition. That should save about
5,000 cycles, 2%, for some 20 KiB of program. It is an estimate; nobody has tried it. The demo has no room for it any more.
