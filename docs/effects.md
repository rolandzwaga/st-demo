# The demo and its effects

What the demo shows, how each part works and what it costs. All figures were measured in
Hatari 2.6.1 with this project's machine profile. They are not proof of what a physical
ST does.

The group is Spirits of Doom. The demo takes five minutes and 16 seconds, and then it is over: it does not begin again, and its last picture stays.
All parts but the last one have 11,882 frames. That is 1,386 more than their tune, which goes a
way round in the landscape, stands still in the crash and then repeats a part of itself. The last part has a tune of its own.

| Part | Frames | Pictures per second | CPU time per picture | Memory |
|---|---|---|---|---|
| Loading screen | until the title | - | none | 32 KB, in the payload |
| Title | 932 | 50 | all of it, from the first line to the last | 392 KiB |
| A landscape with a river of lava | 683 | 25 | 267,900 cycles on average, of two frames | 360 KiB |
| Tunnel | 725 | 25 | two frames, both from before the first line to the last | 298 KiB |
| Tunnel in the shape of a star | 689 | 25 | the same | 298 KiB |
| Stars, credits and a cross | 1,214 | 50 | all of it, from the first line to the last | 367 KiB |
| The cross, solid | 410 | 50 | a picture, 142,500 cycles on average | 309 KiB |
| The crash, and a cross of pentagrams | 915 | 50 | a picture, 109,500 cycles on average | the same |
| Plasma and a shadow | 1,094 | 50 | all of it, from before the first line to the last | 202 KiB |
| The endless pentagram, and 666 crosses | 1,536 | 50 | at most 121,600 cycles measured, while the pictures are drawn | 391 KiB |
| The face in the dark | 1,280 | 50 | all of it, from before the first line to the last | 395 KiB |
| The procession | 1,188 | 14 while they walk | all of it, from before the first line to the last | 392 KiB |
| The wall that is no wall | 516 and 700 | 50 | as the face | 395 KiB |
| The ending: a lake of blood | 86 to prepare it, and 3,800 | 25, and the logo 50 | `ending.md` | 392 KiB and what nobody needs any more |

The changes follow the tune: the tunnels come in on its first drop and the plasma on
the second. These three also play the bass and the drums of the drops, a sample in every line
(`sound.md`), and need 84 KiB more for that. No frame is lost. `src/demo/main.s` has the sequence.

Every part fades in from black and out again, the loading screen included (`engine.md`).
Preparing a part takes 27 to 53 frames in black, only 14 before the solid cross and 16 before the endless pentagram, 72 before the procession, 86 before the lake and 91 before the landscape. The tunnels, the stars and the plasma
therefore start that much before their bar of the tune, and fade in as it begins. Before the landscape and the two
drops a voice says the name of the group meanwhile, the last time backwards (`sound.md`). That takes a third of the processor, and
the dark lasts 91, 91 and 69 frames.

Where the time goes: cycles of a frame in which the processor waits, out of 160,256, over 20
frames of each part.

| Part | Waiting | |
|---|---|---|
| Title | 15,000 | 9% |
| Landscape | 22,500 | 14% |
| Tunnels | 8,900 | 6% |
| Stars | 26,474 | 17% |
| Plasma and a shadow | 31,800 | 20% |

The figure for the title is that from before its beam, less what the beam takes. Before the first line
most parts wait, for some 16,400 cycles. The title does not any more.

Colours pulse on the beat, 2.3 times a second. That is below the three flashes a second
that accessibility guidelines name as the limit. Keep it so.

## The loading screen

The logo, shown while the rest is still loading: `boot-process.md`. At first the letters are of
cold, dead metal and the goat's eyes are white. Then blood rises through the letters, with waves on
it, and shows how much of the disk has been read. When it passes the eyes, they turn red.

- **It is one plane.** The scarlet colours, 8 to 15, are the violet ones, 0 to 7, with plane 3
  added. So all that `src/demo/loading.s` does is to copy plane 3 of the picture below the surface,
  and to clear it above. In a frame that is a byte or two in every other column of 8 pixels.
- **The DMA chip knows how far it is.** Its address counter says where the disk is being read to,
  also in the middle of a sector. Reading it costs the loader nothing.
- **The disk takes the blood up to line 150 of 200.** Unpacking, and waiting for the drive to stop,
  take it to the top. If the disk has to try again, the blood waits as well, and only the waves go on.
- **It has to be short.** EmuTOS reads sector by sector, and has the time between two of them to
  ask for the next one. If it is late, a whole turn of the disk is lost. The first version took
  9,300 cycles, and most boots lost turns. In Hatari with EmuTOS, 8,000 cycles do no harm and
  11,000 do. It takes 4,800 now. An original TOS has the disk controller read a whole side at
  once, so there it matters only where a side begins, and 32,000 cycles are allowed (`boot-process.md`).

It fades out when everything is loaded. Then the title fades in, with the borders open: the
loading screen is the middle of its picture. Only the rays differ: on the loading screen they
end in points before the edge, so that nothing is cut off and the border does not show. The
borders themselves cannot be open then. While the disk is read, the DMA stops the processor for
32 cycles after every 16 bytes, and the side borders need switches right to 4 cycles.

## The logo and the letters

Drawn by code, in `tools/graphics/`; no image file and no other artist's picture is in the
repository.

**The logo** is folded steel (`folded.ts`). A letter is one strip of polished metal, or two, folded flat
wherever it turns, as one folds a strip of paper:

- A fold is square to the line that halves the corner. So both pieces end at it, and the outer corner
  is cut off.
- After each fold the strip shows its other side. The front is turned to the light, the back away from it.
- It lies on what came before, with a dark line around it and a shadow down to the right.
- It mirrors sharp streaks of glare, with the dark right behind them, and is still round next to a fold.
- The ends are cut to a point.

Behind it, in cold violet, is something engraved: a seal with a pentagram and a goat
(`logo.ts`), and in the borders an outer ring of the seal with rays (`title.ts`).

**The text** has other letters. Their style is a bow to Tanis of The Carebears, above all to the logo of their
Flashback demo. What was taken from looking at it is how it is lit, not its shapes:

- A letter is a ribbon of polished metal, scarlet here, seen almost from its edge (`ribbon.ts`).
- The front edge is a thin line, white at its core.
- The side sweeps away behind it: wide where the stroke is upright, nothing where it is
  level.
- The side reflects hard bands of light and dark, with a checkerboard in between.

These letters are uncials, the hand of old church books (`uncial.ts`), so that they suit the
theme and stay readable. The same shapes make the text of the title and the
small font of the credits. They and the logo share one palette: 7 colours of violet, 8 of scarlet, and red
for the eyes.

## Title

`src/effects/title.s`. At first there is only the seal. The letters of the logo are beamed onto it, one
after the other, while the text goes by. Two lights move over all of it: a gleam runs down over
the scarlet metal, and another light goes up over the violet seal. The text below moves 4 pixels
in every frame, and every 8 pixels of it have a height of their own.

**The lights** (`tools/graphics/lights.ts`) are 16 new colours in every line. Each light has 32
degrees, and a list says which one each of 256 lines has. The colours for a degree come from a
ramp of the logo's own: from black over scarlet to white, and never by way of gold. `title_init`
writes the colours of every line one after the other, for both lights and for each of the 7 levels
of a fade, 116 KiB. So `title_vbl` only reads on in two tables, 88 cycles per line, and a light moves
because it starts at another line.

**The beam** (`tools/graphics/beam.ts`) begins after half a second and takes 10.4 seconds. The letters come
two lines at a time, 505 pairs of lines, scattered over each letter. In every frame one more sets out.

- For 16 frames a pair is only a ghost of its lower line. It sways, by up to 12 pixels at first and
  less and less. The wave is 43 lines long, and goes by once in a beat.
- The ghost is in plane 2 alone. That makes black violet and violet lighter, up to white: the colours
  of the seal, in its moving light. So the letters seem to be made of that light.
- Then both lines land in all planes, on one screen in this frame and on the other one in the next.
- All of it is done before the first line: 10,824 cycles, always the same number, because `open_top`
  counts on it. So there is no shift by a number of bits, which takes longer the further it goes, but a
  multiplication by a power of two. Before the first pair and after the last one, empty
  pairs take as long as real ones.
- The disk has only what the letters hide of the seal, 7.5 KB, packed to 5.7. `title_bare` puts
  that into the loading screen's picture, and what it takes out are the letters, which it
  scatters as well.

That is more memory than one finished picture needed: 45 KiB while the title runs and 11 KiB in
the payload, and 14 sectors more on the disk.

The goat's eyes still light up on the beat. They have colour 15 for themselves, on 5
lines. `title_frame` puts their colour into the table where these lines are in the next frame.

**The text**

- It is one long picture in columns of 8 pixels, 542 of them. Many are alike: only 302 are
  different, and each is there once. `title_init` makes the same text 4 pixels further to the left as well, 363
  different columns. So nothing is shifted while it runs. Two lists say where the column for each place is.
  Both pictures in full, as they were before, need 45 KiB more.
- `movep.l` puts one line of a column into all four planes at once.
- All four borders are open, so the text is 412 pixels wide: 52 columns. `title_vbl` draws them
  for the next picture while it opens the borders of this one.
- What the colours leave of a line is 268 cycles in one piece. A column is 32 lines, and 4 to
  be cleared. It takes 5 lines of the monitor, and fits because the text is read through the stack
  pointer, six long words at a time. 52 columns take 260 of the 270 lines there are.
- Where each column goes is worked out before the first line.

With the left border open the picture is 4 pixels further left. So the logo is as well,
and its words need not be shifted: they are copied from the loading screen,
and `titleChanges` puts right those in which the rays differ.

What does not always take the same time, such as finding the place in the text, is done by
`title_frame` between the last line and the next frame.

## The landscape

`src/effects/land.s` and `tools/graphics/land.ts`. Low over black mountains, up a winding river of lava, towards a burning sky, at
25 pictures a second. The land is not on the disk: the ST computes it in the dark, while the voice speaks. `landscape.md` has the
whole story.

The demo waits with its first drop until this is over. The voice announces it, but then there are other bars with drums, and the
voice comes a second time (`sound.md`).

## Tunnel

`src/effects/tunnel.s` and `tools/graphics/tunnel.ts`. 104 x 68 blocks of 4 x 4 pixels over
the whole monitor, all four borders open, a texture of 64 x 64, and light that falls off
pixel by pixel.

For every block a table says which place of the texture it shows and how light it is. That
never changes. To fly on or turn, the texture is read from another starting point.

- **The light costs nothing.** It is in planes 2 and 3, 16 degrees of it, dithered.
  `tunnel_init` draws it once and nothing touches it again. The palette makes the light darken
  whatever is in planes 0 and 1.
- **The texture** has four colours, in planes 0 and 1. It is there four times, moved by 4
  pixels each time. So a `move.l` and three `or.l` collect four blocks, and four `move.l` put
  them into their four lines. That is 140 cycles for 64 pixels.
- It is read from any place on, and so it has to go on behind its end. But it repeats itself after half of its
  4,096 texels. So for each of the four 2,048 are enough, and once more the same: 16 KiB instead of 32.
- **Drawing is a program without a loop**, 77 KB, which `tunnel_init` writes from the
  table. It has the switches that open the borders in it as well. Which instruction comes when
  was worked out beforehand, so that they fill the time between two switches to the last
  cycle: weaving, see `borders.md`.

A picture takes two frames, the upper half in one and the lower half in the other, each while
the borders of the picture before it are opened. Of the 140,052 cycles from the first line to
the last visible one:

| | Cycles | |
|---|---|---|
| Drawing | 114,800 | 82.0% |
| Switches | 15,320 | 10.9% |
| Samples | 7,672 | 5.5% |
| Nothing fits | 2,260 | 1.6% |

The samples take the time of 55 groups of four blocks. So 64 of the 884 groups of each half are drawn in lines 4 to
33, before the first one is displayed. That is why one register fewer collects blocks: it has the
samples. The interrupt also does all that would be for `tunnel_frame`: with the samples and the next frame of the tune there is no time
behind the last line.

The first tunnel drew 80 x 50 blocks with the borders closed, in three degrees of
darkness, and was idle for 16% of the time. This one draws 77% more blocks.

The second tunnel is another table: a star in place of the circle. Both tables are packed until `tunnel_init` needs
one (`packing.md`).

The bass moves it: its wobble pushes the flight forward, and the colours light up on every beat.

## Stars

`src/effects/stars.s`. 2,048 stars over the whole monitor, all four borders open, 50 times a
second.

There are 256 ways from the middle to the edge, 64 in each quarter, and a star takes 128
steps. Eight stars follow each other on a way, 16 steps apart. So after 16 frames each is
where the one before it was, and there are only 16 different pictures of stars. For each,
`stars_init` makes a list of the word on the screen and the bit of every star.

`stars_vbl` goes through these lists between the border switches:

| | Lines | Stars per line | Cycles per star |
|---|---|---|---|
| Removes those of two frames ago | 108 | 19 | 21.5 to 26 |
| Draws the new ones | 158 | 13 | 31 to 40 |

What makes that possible is `movem.w`, which loads eight numbers in 44 cycles. The lists
have them in the order of its registers: four bits, then four places, then the next. With
closed borders and simpler lists the same machine managed 1,536.

The credits are in the other two bitplanes, so stars and letters do not disturb each
other. Two letters are drawn in every frame, before the first line. When there are no new
ones, the last two are drawn once more, so that it always takes the same time. A page is wiped
by drawing spaces. Each of the three pages has 290 frames: 40 to type it, 40 to wipe it, and 4.2 seconds in between
in which all of it can be read. With the 120 frames they had at first that was 0.8 seconds, too short to read.
The break of the tune was made six bars longer for it, as the plasma has to come with the drop after it.

### The cross

After the credits a cross grows from the middle, upside down. It is never drawn. The stars
behind it are missing, others fly off its edge, and that is all there is to see of it.

`tools/graphics/cross.ts` works out beforehand which stars that are, 39,680 bytes for 236 frames, and 30,377 as they are packed in memory.
There are lists for 16 pictures, and each comes round every 16 frames. Just before a
picture is drawn, `stars_change` changes its lists:

- A star that goes loses its bit. It is still "drawn", but nothing appears.
- A star that has gone can come back as a spark: it gets another place, off the edge of
  the cross. The next pictures have it a little further away, for 32 frames.

At most 64 stars go in a frame and 40 get another place. Where the cross would cover too many at
once, some go a round earlier. `stars_change` always takes 9,424 cycles, by waiting for
those that are not there, and runs before the first line, where there was nothing to do.
So there are as many stars per second as without the cross, less those that are behind it.

What shows the shape best is the edge. Without the sparks it would hardly be seen where
there are few stars, at the ends of the beams, so these get twice as many.

## The cross, solid

`src/effects/solid.s`. First only the stars show the cross. Then it is there, solid, with the drums, and turns
above the words HAIL SATAN, in the letters of the title. It has an ordinary screen with borders, as every cycle is
needed for the cross. `vectors.md` describes how it is drawn.

- **It works ahead.** Some pictures take longer than a frame, but not on average. There are five screens,
  and the lead gets the cross over the difficult ones. `solid_frame` draws until all of them are full.
  So the engine is not there in every frame, and `solid_vbl` does what cannot wait: it chooses the screens, sets the
  colours and follows the fade.
- **The colours** 1 to 3 are the cross's own, new in every picture. The text does without them, so it
  keeps its colours while the light on the cross changes.
- **The cross lights the letters.** They get darker and brighter, in 16 levels, with those of its walls that face to
  the side or to the front, whichever catch more light. What the top catches goes up and not to them. The light follows by
  one level per picture, as a wall that comes into sight may be brighter at once. All of this is eight
  words of the palette in every frame.
- **For a moment the text says something else.** On the snare of bar 44, about 4.5 seconds after the cross has come, it is struck: for 3 pictures
  its lines are a mixture, for 12 it says HAIL TANIS, and then the same back again. Everybody can ask themselves
  whether they have seen it. Tanis is an old friend. Only the second word is written, 12,000 cycles on each screen it changes on,
  and the lead of the pictures has room for that.
- **The reception is bad.** 16 times, half of them on a beat, the picture breaks up for 3 to 10 frames. Two bands of white
  noise lie over the cross, a broad one that goes down and a narrow one that is anywhere. They are in the third
  bitplane, which the cross does not use, so they are wiped off without drawing anything again. Three times
  everything is lost for 3 frames. That costs nothing: there is one page of noise, and the video chip starts at
  another place in it in every frame. The bands take 24 lines on average, in 83 of the pictures, and still no picture comes late.
  The bands never cover more than a quarter of the picture, and all of it flashes at most once in a second. The music crackles with it (`sound.md`).
- **The text** is drawn once on each screen, below line 168. The cross stays above that, for which it is 15%
  smaller than in the experiment it comes from.
- `solid_vbl` shows the old picture again if a new one is not ready, and counts that in `frames_missed`. It
  does not happen.

The tune has six more bars for it. For these and the code there was not enough memory: `packing.md`,
*Packed in memory*.

## The crash that is none

`src/effects/crash.s`. In the riser before the second drop, in the middle of a burst of static, the picture freezes,
the last tone hangs, and there are three bombs: that is how the ROM tells that a program has died.
After 1.6 seconds there are more and more of them. The picture behind them goes dark, the bombs turn over one by one and
are crosses, upside down, and these turn over and are pentagrams. The music comes back, and the pentagrams fly up.
They are the pixels of a cross in space, which turns. Then they go one by one, as the bombs came, and for the last
two seconds before the drop there is only the sign that was behind them.

It is the same entry of the sequence as the solid cross. Between two entries the engine makes the
screen black, and a crash does not announce itself.

- **The bombs** are this project's own drawing, not the ROM's. The first 20 are where the ROM would put them, in the middle of the screen from the left
  edge. They are drawn into the picture that is seen.
- **There is no 3D object, only sizes.** The cross is 24 pentagrams, 8 above each other and 4 for the arms, twice, one
  behind the other. `vectors_turn` turns three axes (`vectors.md`), and each pentagram is a whole number of steps along
  them. The nearer it is, the bigger it is drawn: 10 sizes, from 16 to 34 pixels. The smallest are
  darker, so they look far away.
- **The far ones are drawn first.** There is nothing to sort: which comes first depends only on whether each of the three axes
  points to the eye or away, so there are 8 orders, and the host has worked them out.
- **Each pentagram is a program.** For every size and each of the 16 places in a word `crash_make` writes one: only instructions that change
  the picture, one or two for 16 pixels, no loop, and nothing for what stays. The 160 of them take
  118 KB, which is why it is the crash's own effect memory. They are written while everybody looks at the bombs, for about 30 frames.
  Another set of programs wipes them off.
- **A big pentagram looms behind it**, dark grey. It comes, goes until it can hardly be seen, and comes again. It is in the two bitplanes
  that the small ones do not touch, so it is drawn once on each screen and costs three colours in a frame after that. The other
  colours are there four times, for the pixels where something is in front of it. Its picture is packed.
- **Three of its lines are a leaning A.** The second time these glow red, a ring closes around them, and it is the sign
  of anarchy.
- **It works ahead** like the solid cross, with four screens. The fifth has the frozen picture.
- **Nothing is clipped.** A test looks at all pictures for one that would need it.

`tools/graphics/crash.ts` has the pictures, the orders and a model of all of it.

## Plasma

`src/effects/plasma.s`. All four borders open, all 16 colours rewritten in every line, and a
text that falls on it as a shadow.

The picture never changes. Each pixel is one of 7 steps in a cycle of colours, dithered, and the
steps grow outwards from a pentagram. Each line gets the 7 colours of its own place in
the cycle: the sum of two waves that move against each other, and of the time. The wobble of
the bass pushes one of the waves.

**The shadow.** The picture is in planes 0 to 2. Plane 3 is the text, and nothing else. A pixel
with its bit set has a colour from 9 to 15 instead of 1 to 7, and these are the same colours at a
quarter of the brightness, new in every line as well. So the plasma goes on below the letters,
and drawing them does not have to know anything about it.

- It takes one word for 16 pixels. The text is 68 lines high and as wide as the monitor, 1,768
  words. All of them are written again in every frame, 11 in each line. The last 4 words of each line of the
  text come before all that: of 30 lines before the first line is displayed, of the others two at a time.
- Each line of the text bends with the wave that moves the plasma, so it can begin at any
  pixel. Shifting takes too long. So the text is in memory 16 times, each time one pixel
  further to the left. All of it would be 364 KiB. Only 29 words of each line are kept, those that
  can be seen and the next ones: 16 windows, 62 KiB. They move through the memory, one word for
  every 16 pixels of the text. So nothing in them has to be copied. Only the column that comes next is
  new, 68 words in each window.
- That column is made in lines 192 to 242, when all of the text is drawn: 17 of the 68 lines in each
  frame. So it takes 4 frames, and the text needs 5 or 6 to get there. For each line a long word is
  shifted pixel by pixel, and written to one window after the other: to 6, 6 and 4 of them, in three
  lines of the monitor.
- There is only one screen. The text is written while lines 35 to 190 are displayed, and falls on
  lines 137 to 204, so each line is there before the beam is.
- No register is free to say where each part of a line comes from and goes to. The stack
  pointer does it: it goes through a list that is worked out before the first line. The user's
  stack pointer, which nothing else needs, does the same for the samples.

The plasma had 15 steps before it had a shadow, and was black in places. Now it has 7, and no
black, on which a shadow could not be seen.

Every line has its colours to set, a border to open at each side and the Shifter to stabilise:

| Cycle | |
|---|---|
| 508 | Opens the left border |
| 16 | 256 cycles: a sample, 36, 11 words of the text, 204, and 16 for the loop. Below the text 220 are free |
| 272 | Adds up the waves and fetches the line's colours |
| 372 | Opens the right border |
| 396 | Writes colours 0 to 7 |
| 440 | The stabiliser |
| 460 | Writes colours 8 to 15 |

Four things follow from that:

- Colours 1 to 7 of the next line are already there while the last pixels of a line are
  drawn, from pixel 377 on. Neighbouring lines have almost the same colours, so it cannot
  be seen.
- There is no time to work out a darker colour either. `plasma_init` makes a copy of the
  table of palettes for each of the six darker levels, 7,456 bytes each, and a fade only
  changes which one the interrupt reads.
- In line 229 the lower border is opened. There is no time for colours 8 to 15, which stay
  those of the line before.
- Colour 0 is black and never used in the picture, as it is also the colour of the border.

The picture, the text and the tables are packed until the plasma begins (`packing.md`). Before that and the
windows it took 387 KiB, and left 0.9 KiB of the memory.

`plasmaFrame` in `tools/graphics/plasma.ts` computes the whole monitor picture with all of
this, and a test compares it with a capture, pixel by pixel.

## The endless pentagram, and the 666 crosses

`src/effects/legion.s`. A dive into a pentagram that has another one inside, and so on for ever: slowly, then fast, for a bar
backwards, and to a stop, in which one of them stands on its point. The others go out. A cross runs along its five lines without lifting the
pen, and leaves others behind. The pentagram behind them goes out too, and there is one of 96 crosses, which crawl along
it. Then more come in curves, and a counter counts them. It stops at 666, and then it goes on without them, to 6,666,666.
In the end flames go along the same curves and burn them, the counter goes back to 1, and one flame is left.

**The zoom.** The five lines of a pentagram cross each other in the corners of a smaller one, which points the other way. So the
picture repeats itself: when each has grown to the size of the next one, all is as it was, except that the red ones and the pale ones have
changed places.

- **24 pictures are enough** for a zoom without an end, forwards or backwards. The other 24 are the same ones with
  the colours of the two kinds the other way round.
- **A screen holds two pictures**, one in planes 0 and 1 and one in planes 2 and 3. The palette says which one is seen. So they need 12 screens
  and not 24, and a frame of the zoom is an address and 16 colours.
- **They are drawn while it goes on.** All of them take 96 frames, which would be two seconds in the dark. So the zoom begins with a new picture every 4
  frames, and `legion_draw` does a quarter of one in each frame. Two are there before the first one is seen.
- **Only edges are drawn.** Each line changes one pixel per column, from which on everything below has another colour. When all
  lines are there, one pass over the picture, from the top to the bottom, makes them surfaces (`eor`). It takes 117,400 cycles for any picture.
  Until then the picture is in memory column by column, so that a line that goes down moves by 4 bytes, and the pass reads
  everything in a row.
- **All 30 lines and 30 folds have 10 directions**, as each pentagram is turned by a tenth of a turn against the next.
  The host works those out, and the corners. The 68000 has no division to do.
- One plane is changed with words, not longs. A line that is completely above the screen is a strip over all columns, 16 at a time, and one below
  it is nothing at all.

| Quarter | Cycles, on average | |
|---|---|---|
| 1 | 110,200 | Empties the room for the picture, and draws the biggest pentagram, of which only parts are on the screen |
| 2 | 101,700 | The next one, up to 121,600 where it was measured |
| 3 | 117,200 | The other four |
| 4 | 117,400 | The surfaces, onto the screen |

**The crosses.** Nothing on the screen moves, and until they burn nothing is taken away.

- 8 screens are shown in turn. Each frame puts the next crosses on the one of that frame, each an eighth of the way further than on the screen before. When
  the first screen comes again, the next cross is there. So a row of crosses seems to crawl along, however many there are, and only
  the newest ones cost anything. Other demos did this with balls, as "unlimited sprites".
- A curve is 30 rows of crosses, whose heads go round on a small circle that goes round on a big one. After 76 frames each head is
  where the next one began. That makes 285 crosses. The 30 new ones take 68,500 cycles in a frame.
- 96 on the pentagram and twice 285 are 666. The counter shows what has come, and the third curve has more.
- The counter is in planes 2 and 3, the crosses in planes 0 and 1. It covers them by its colours. Before that the same two planes have the pentagram
  that goes out behind them.

**They burn.**

- `legion_fly` has kept where it put each cross, 4 bytes for each of 11,400. So a flame needs no sines to follow a curve: 30 flames are drawn where the
  30 crosses of that frame of the curve are, in planes 2 and 3, in the colours of the digits.
- What was drawn 8 frames ago is on the same screen as the new picture. All in that box goes, in all four planes: the flame, and the cross under it.
- Two curves burn at once most of the time. That takes 71,000 cycles. A last flame runs along the pentagram, 16 places in a frame, and takes 16
  crosses with it.
- The counter gets shorter, so the strip that the longest number takes is emptied before each new one.

Everything follows the place in the tune, `music_position`, and not the frames of the effect. `tools/graphics/legion.ts` has the tables and a
model of all of it, with the same whole numbers, and a test compares some 450 frames, pixel by pixel.

The borders are closed here. With them open a screen has 45 KB, and there is no room for 12.

## The face in the dark

`src/effects/face.s`. A flame drifts through the dark, over the whole monitor. What its light falls on is a demon of stone, but only a part of it
is ever seen. Then the flame stands still, the eyes open, and follow it when it goes up between them. It goes out. The
eyes are left, blink, and close.

**The picture never changes.** Only the flame, 16 pixels wide, and the eyes are ever drawn. Each pixel belongs to a
group of pixels that get bright and dark together, wherever the flame is: 14 groups in every line, colours 2 to 15. What moves the light, with
shadows that turn around the nose and the horns, is that every line gets 14 other colours in every frame.

- **Each line works out its own colours while it is displayed.** With all borders open a line leaves 356 cycles between its switches. In 216 of them the next
  line's colours come from two tables: 7 words with the brightness of two groups each, which are the index of a long
  with both colours. So there is no palette in memory for a line that is not about to be seen. All of them would be 7.6 KB for a frame.
- **29 places of the flame are on the disk.** The ST puts one more between any two, the mean of both. Between two of these 57 there are 4 steps: in each
  one more line out of 4 has the brightnesses of the next place. The stack pointer goes through a table that says how far it is from those of one line to
  those of the next. Nothing needs a stack while the picture is displayed.
- **18 strengths**, for the flickering. Lines with an odd number have the next one, so that there are more shades than colours. The tables of two
  strengths lie in each other, so going from one to the next is one addition, whichever comes first.
- **Colour 1** is the flame's, and that of the eyes, another one in each line. In the flame's 16 lines it is the flame's.
- The flame is drawn before the top border is opened, always in the same time, as the border needs that.
- Pixels in the last 40 columns show the colours of the next line in the first 8 colours, and the line at which the bottom border is opened has no time for the last
  8. The groups are sorted for that.

**The head** is a formula, a distance field: how far any point is from the nearest stone (`tools/face/sculpt.ts`). `npm run sculpt` looks at it
pixel by pixel, lights it from the 29 places with shadows (`light.ts`), and sorts the pixels of each line into groups. That
takes some time, so the result is in the repository, `assets/face.bin`. A test fails if it is not the one that
the sources describe.

It begins and ends in black by itself, and does not follow the engine's fades. It takes 53 frames to get ready, in the dark, and the flame
begins to burn some 30 frames later. `faceFrame` in `tools/graphics/face.ts` is a model of the whole monitor, and a test compares some 360 frames with it.

## The procession

`src/effects/monks.s`. Hooded monks with torches come out of a cathedral, over the whole monitor, a step with every beat of the drum. After 14 steps
they stop. Their hoods come up, and there is nothing in them but the dark. In that eyes open, 173 pairs, up to the gate. The torches go out, the eyes are left. They blink
together, then they go out from the front to the back, and the last pair closes on its own.

A picture that fills the monitor and is another one everywhere is what an ST has no time for. Fourteen times a second it is, though:

- **Two pictures are in one screen.** Each has three inks and black, which is two planes. The colours say which one is seen: planes 0 and 1, or planes 2 and 3.
- **The lines copy the next one while they are displayed.** With all borders open a line leaves 356 cycles between its switches. 216 of them are 9 long words of
  the next picture, into the planes that nobody sees. A third of a line, so 3 lines are one of the picture, and two frames all of it. It is seen for 3 or 4.
- **The rest of the line is new inks for the next one**, in the gate and in the torches' light, each in 16 strengths.
- **A step is 12 pictures, but 6 are on the disk.** The monks on the right are the mirror image of those on the left, half a step later. So the second half of
  a step is the first half mirrored, which the ST does in the dark. After a step each monk is where the one before was. So it goes on for ever.
- **5 more pictures** are the hoods as they come up.
- The pictures are packed as what is different from the one before, column by column, 16 pixels of both planes at a time.
- **The eyes** are in the two planes that are left when nobody walks any more: a list of what changes in which frame, at most 27 long words in a frame.

The scene is a distance field too (`tools/procession/scene.ts`), with the light of the torches and of the fire behind the gate, and `ink.ts` makes three inks out of it, dithered. The eyes
are drawn by hand, in five sizes. `npm run sculpt:procession` makes `assets/procession.bin`. `tools/graphics/procession.ts` has the tables, what happens
when, and a model of the monitor.

One thing it cannot do exactly: in the last pixels of a line the colours of the next one may be there already. And in the line at which the bottom border is opened, half of the colours are
those of the line before. The model has all three, and each pixel has to be as in one of them.

## The wall that is no wall

A red wall. Something strikes it from behind, and the wall gives: hands press into it like into a skin, seven of them. They are pulled back, and it gets dark. Then a
face, which comes further and further, opens its mouth and screams. Then nothing.

**It is the routine of the face in the dark**, `src/effects/face.s`, with other tables: its parameter says which. The picture still never changes. Each pixel belongs to
one of 14 groups in its line, but here these are not what gets bright together when a flame moves, but what gets bright together while the skin is pressed out. Where the flame had
29 places, the skin has 29 moments, and the ST makes 224 steps out of them as it does there. So a whole wall moves, 50 times a second, and nothing is drawn.

It moves in one direction only, there is one light, and nothing on it is sharp. That is why 14 groups are enough.

**The skin** (`tools/wall/skin.ts`) is worked out as if it were sucked onto what is behind it: it touches the hands and the face where they press the most, and everywhere
else it is stretched, and bends the same everywhere. `npm run sculpt:wall` works that out and makes `assets/wall.bin`. `tools/graphics/still.ts` has what the face and both parts of the wall have in
common, `tools/graphics/wall.ts` what happens when.

Its light trembles with the scream, by a little and never in full, so that nothing flashes.

## The ending

A lake of blood, and arms in it. They notice you. Then it goes down, past those who went before. 666 becomes 667, and the blood runs out of the logo of Spirits of Doom until only
dead iron is left, and it opens its eyes. That stays. `ending.md` has all of it.

## How it is tested

`tests/integration/demo.test.ts` boots the floppy image and checks:

- the logo is there while the disk is still loading;
- the whole title, with its text and its lights, equals its model in twelve frames in a row, and in
  30 frames from before the beam until after it;
- each of the 2,048 stars is where its model says, up to the edges of the monitor, and also
  while the cross grows;
- the parts follow each other as they should, no frame is missed and nothing has crashed;
- the land that the ST has computed equals that of its model, word by word, and so do the pictures of the whole flight;
- the solid cross with its text, the crash and the cross of pentagrams, the plasma with its shadow, the endless pentagram with its crosses, the face in the dark, the procession, the wall, and both tunnels equal their models, and the title and the stars
  their golden frames;
- at every change the brightness goes down to black and up again one level at a time, without
  a missed frame, and the darker pictures of the title and the plasma have the right colours;
- all of it is the same in each of the four wake-up states.

`tests/integration/ending.test.ts` does the same for the last part, and waits for ten more minutes.

`tests/unit/demo-graphics.test.ts` checks the generated data for what the 68000 code relies
on.

## What other demos did

Looked at for this, as descriptions and pictures only; no code was taken:

- Opening the borders, and drawing something in them, was the contest of 1988 to 1990:
  [a history of fullscreen demos](https://aldabase.com/atari-st-fullscreen-demos-history/),
  [The Carebears' fullscreen in the Cuddly Demos](https://aldabase.com/2016/01/15/fullscreen-by-the-carebears-cuddly-demo/).
- [The Flashback demo](https://www.atarimania.com/games/atari-st-demos-flashback-22137), for
  its logo, which the letters of the text learnt from.

What this demo does not try is moving a large picture with all borders open, "sync
scrolling". It changes the length of lines to do that, which differs between machines, and
only one kind of machine is emulated here.
