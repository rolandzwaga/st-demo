# Solid 3D objects: an experiment

A solid cross, upside down, turns about its long beam and sways. Its faces are filled and in
perspective. It is a program of its own and not part of the demo: `src/experiments/vectors.s` draws,
`src/experiments/vectors_test.s` runs it. All figures were measured in Hatari 2.6.1 with this
project's machine profile. They are not proof of what a physical ST does.

## The result

25 pictures a second on an ordinary screen of 320 x 200, with borders closed and without music.
No picture is late in the whole movement of 1,024.

| Step | Cycles, on average | |
|---|---|---|
| Turning the axes and the corners | 15,500 | 8% |
| Erasing the picture before the last one | 26,600 | 14% |
| Shades, and which faces are seen | 2,000 | 1% |
| Setting up the edges | 23,100 | 12% |
| Filling | 128,100 | 65% |
| **Together** | **195,200** | of 320,512 in two frames |

One of the heaviest pictures, with 553 lines to fill, takes 204,000. The program, its tables and the stack are
12.8 KB. While it runs it needs 84 KiB more, for two screens and the tables for filling.

## How it works

**Three shades are enough.** Every face of a cross has one of three directions, and of each only one side
can be seen at a time. So two bitplanes do, and the shades follow the light by way of the palette.
The other two planes are not touched. They could hold a background.

**A comparison per face.** The turning also tells where the eye is as the cross sees it. A face is
seen if the eye is beyond the plane it lies in. That needs no multiplication.

**Hardly any for the corners.** All 24 are sums of the same few products, six lengths with the three
axes. Only the perspective takes two multiplications per corner. A table holds the divisions.

**The order.** First an arm on the far side of the beam, then the beam, then an arm on the near side, and the front
or the back last: nothing can be in front of that.

**Shared edges.** Where an arm meets the beam, the beam's faces have extra corners. So two faces that touch have
exactly the same edge, and no gap can appear between them. A test looks for holes.

**Filling.** For each line a table gives the bits of the first and of the last word. The words between are written
whole, by code without a loop. There are two versions: 205 cycles for a line that only sets bits, 300 for one
that has to clear what is behind it.

`tools/graphics/vectors.ts` is a model of all this with the same whole numbers.
`tests/integration/vectors.test.ts` compares 48 captures from the whole movement with it, pixel by pixel.

## What 50 pictures a second would need

About a quarter less than now. Not tried yet:

- Most edges are steep, and move by less than a pixel from line to line. The bits of the first and the last word
  could stay in registers until they change.
- The version that clears is needed only where faces overlap.
- The edges' set-up reads its variables from far addresses.
