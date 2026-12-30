# Solid 3D objects

A solid cross, upside down, turns about its long beam and sways. Its faces are filled and in
perspective. `src/effects/vectors.s` draws it. It was an experiment first, and `src/experiments/vectors_test.s` still
runs it by itself. In the demo it is a part of its own, with music and a text: `effects.md`. All figures were measured in Hatari 2.6.1 with this
project's machine profile. They are not proof of what a physical ST does.

## The result

By itself: 50 pictures a second, a new one in every frame, on an ordinary screen of 320 x 200, with borders closed and
without music. No picture is late in the whole movement of 2,048.

| Step | Cycles, on average | |
|---|---|---|
| Turning the axes and the corners | 15,500 | 11% |
| Erasing an old picture | 20,000 | 14% |
| Shades, and which faces are seen | 2,100 | 1% |
| Setting up the edges | 32,400 | 23% |
| Filling | 72,500 | 51% |
| **Together** | **142,500** | of 160,256 in a frame |

One of the heaviest pictures takes 173,500, more than a frame. See *Working ahead*. The code and its tables
are 17 KB. While it runs it needs 159 KiB more, for five screens and the tables for filling.

The first version, on 29 December 2026, took 195,200 on average and 204,000 in one of its heaviest pictures. It
showed 25 a second.

## How it works

**Three shades are enough.** Every face of a cross has one of three directions, and of each only one side
can be seen at a time. So two bitplanes do, and the shades follow the light by way of the palette.
The other two planes are not touched.

**A comparison per face.** The turning also tells where the eye is as the cross sees it. A face is
seen if the eye is beyond the plane it lies in. That needs no multiplication.

**Hardly any for the corners.** All 24 are sums of the same few products, six lengths with the three
axes. Only the perspective takes two multiplications per corner. A table holds the divisions.

**The order.** First an arm on the far side of the beam, then the beam, then an arm on the near side, and the front
or the back last: nothing can be in front of that.

**Shared edges.** Where an arm meets the beam, the beam's faces have extra corners. So two faces that touch have
exactly the same edge, and no gap can appear between them. A test looks for holes.

**No hidden middle.** The part of the beam that an arm grows out of is hidden by that arm, so the wall there
is left out. The front of the beam leaves it to the front of the arms. Only when neither the upper nor the
lower side of the arm can be seen it is drawn: rounding would leave a gap of a pixel there.

**Filling.** The words between the two ends of a line are written whole, by code without a loop. There is a loop
for each number of words, so nothing has to be decided from line to line. The ends come in two ways:

- *Steep edges* move by less than a pixel from line to line. The bits of the first and the last word stay in
  registers. The fractions are added up in words, and only a carry says that an edge has moved. This is
  three quarters of all lines.
- *Any other edges* get their bits from tables for each line, by column.

**One plane or two.** On an empty part of the screen the first two colours only need bits set in one plane. The
other plane is cleared only where something can be behind a face: a comparison of the first and last lines.
The third colour has all bits set, whatever was there.

**Erasing** goes by two boxes: the beam above the arms, which is narrow, and the rest. It goes down column by
column, so it has no loop over the lines.

## Working ahead

About one picture in seven takes longer than a frame: those in which the cross leans over far, and few
edges are steep. They come in groups. But the average is well below a frame. So the program draws ahead, and uses up
its lead in such a group.

There are five screens. One is seen, and one has been chosen for the next frame: the video chip fetches the
address before the vertical blank interrupt comes, so the choice is one frame early. The other three are ready or
being drawn. With four, three frames of the movement came too late. By calculation from the time of each picture there is
room for 6,000 more cycles per picture, but not for 12,000. In the demo the music, the colours and the text take
some of that, and no picture is late there either.

`tools/graphics/vectors.ts` is a model of all this with the same whole numbers.
`tests/integration/vectors.test.ts` compares 48 captures from the whole movement with it, pixel by pixel, and `tests/integration/demo.test.ts` 104 from
the demo.
