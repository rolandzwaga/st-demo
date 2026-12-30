# A flight over a landscape

Low over black mountains, along a river of lava, towards a burning sky. This is an experiment: a program of its own, not
a part of the demo. `src/experiments/land_test.s` draws it, `tools/graphics/land.ts` has the map, the tables and a
model. All figures were measured in Hatari 2.6.1 with this project's machine profile. They are not proof of what a
physical ST does.

## The result

25 pictures a second, a new one every second frame, in a window of 320 x 120 pixels. The picture consists of blocks of
4 x 2 pixels. No picture is late in the whole flight of 256, after which it begins again. There is no music.

| Version of 30 December 2026 | Cycles for a picture, on average over the flight | Pictures a second |
|---|---|---|
| First: 32 steps | 396,127 | 16.7 |
| Second: 27 steps, one comparison for each, differences of a byte | 290,490 | 25 |
| **Now: 25 steps, one pointer, second lines copied** | **263,554** | 25 |

Two frames have 320,512 cycles. The heaviest stretch of 32 pictures takes 271,739 on average. The interrupts for the
sky and the lava are not in these figures.

## How it works

**A map of heights.** 256 x 256 places, each a height and what is there. For every column of the picture the program walks
away from the eye along a ray, in 25 steps that get longer. A place is seen if it is higher in the picture than all
places before it. Then it is drawn from there down to where those begin. This way of drawing was made famous by the
game Comanche, on much faster machines.

**The eye moves by whole places**, one in each picture. So what it sees moves exactly, without trembling. It turns more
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

## What is not in it

- The map and the tables come from the build and are on the disk: 128 KiB for the map, 92 KiB for the rest. The demo has
  no room for them. There the program would have to compute them.
- While it runs it needs 254 KiB more, for the map with its first half once more behind it, and two screens.
- Things that stand or fly in the landscape, and music. About 50,000 cycles for each picture are left for them.

## What might still make it faster

A program for each direction of the rays: then every second step along a ray needs no addition. That should save about
5,000 cycles, 2%, for some 20 KiB of program. It is an estimate; nobody has tried it.
