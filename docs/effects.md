# The demo and its effects

What the demo shows, how each part works and what it costs. All figures were measured in
Hatari 2.6.1 with this project's machine profile. They are not proof of what a physical
ST does.

The group is Spirits of Doom. The demo is one round of 4,096 frames, 82 seconds, as long
as its tune, and then starts again.

| Part | Frames | Pictures per second | CPU time per picture | Memory |
|---|---|---|---|---|
| Loading screen | until the title | - | none | 32 KB, in the payload |
| Title | 990 | 50 | 33% of a frame, and then waits for the lower border | 148 KiB |
| Tunnel | 683 | 25 | 83% of each of two frames | 493 KiB |
| Tunnel in the shape of a star | 679 | 25 | the same | 493 KiB |
| Stars and credits | 700 | 50 | up to 79% of a frame | 255 KiB |
| Plasma | 1,044 | 50 | all of it, from the first line to the last | 44 KiB |

The changes follow the tune: the tunnels come in on its first drop and the plasma on
the second. No frame is lost in ten minutes. `src/demo/main.s` has the sequence.

Every part fades in from black and out again, the loading screen included (`engine.md`).
Preparing a part takes 18 to 40 frames in black. The tunnels, the stars and the plasma
therefore start that much before their bar of the tune, and fade in as it begins.

Colours pulse on the beat, 2.3 times a second. That is below the three flashes a second
that accessibility guidelines name as the limit. Keep it so.

## The loading screen

The logo, shown by the boot sector while the rest is still loading: `boot-process.md`.
It fades out when everything is loaded, and the title fades in with the same picture.

## The logo and the letters

Drawn by code, in `tools/graphics/`; no image file and no other artist's picture is in the
repository.

The style is a bow to Tanis of The Carebears, above all to the logo of their Flashback
demo. What was taken from looking at it is how it is lit, not its shapes:

- A letter is a ribbon of polished metal, seen almost from its edge (`ribbon.ts`).
- The front edge is a thin line, white at its core.
- The side sweeps away behind it: wide where the stroke is upright, nothing where it is
  level.
- The side reflects hard bands of light and dark, with a checkerboard in between.
- Behind it, in cold violet, is something engraved: a seal with a pentagram and a goat
  (`logo.ts`).

The letters are uncials, the hand of old church books (`uncial.ts`), so that they suit the
theme and stay readable. The same shapes make the logo, the text of the title, and the
small font of the credits. They share one palette: 7 colours of violet, 8 of gold, and red
for the eyes.

## Title

`src/effects/title.s`. The logo stands still. The text below it moves 4 pixels in every
frame, and every 8 pixels of it have a height of their own.

- The text is one long picture in columns of 8 pixels, there twice, the second one
  shifted by 4 pixels. So nothing is shifted while it runs.
- `movep.l` puts one line of a column into all four planes at once.
- The text is in the lower border. `title_frame` finds the end of line 262 by watching
  the video address, synchronises on it to the cycle, and switches to 60 Hz and back
  (`borders.md`).

| | Works | Fails |
|---|---|---|
| To 60 Hz, 4-cycle steps after synchronising | 50 to 76 | up to 49 |
| Back to 50 Hz | 77 to 92 | up to 76, from 93 |

The code uses 63 and 84, about the middle of both. 128 frames in a row were right in each
wake-up state.

## Tunnel

`src/effects/tunnel.s`. 80 x 50 blocks of 4 x 4 pixels, a texture of 64 x 64, three
degrees of darkness.

For every block a table says which place of the texture it shows and how dark. That never
changes. To fly on or turn, the texture is read from another starting point. So
`tunnel_init` turns the table into a program: for each two blocks a `move.l`, an `or.l`
and four `movep.l`, 48 KB of code without a loop. Drawing is running that program.

It needs 1.66 frames, so there is a new picture in every second one. The second tunnel is
another table: a star in place of the circle.

The bass moves it: its wobble pushes the flight forward, and the colours light up on every beat.

## Stars

`src/effects/stars.s`. 1,536 stars, each a pixel in three brightnesses, 50 times a second.

There are 192 ways from the middle to the edge, 48 in each quarter. `stars_init` works out
for all 128 steps of each way which word of the screen it is in, and which bit. Eight
stars follow each other on a way. That leaves a few instructions per star, and
fewer to take it away again.

The credits are in the other two bitplanes, so stars and letters do not disturb each
other. Two letters appear per frame, and a page is wiped 9 lines at a time.

## Plasma

`src/effects/plasma.s`. All four borders open and all 16 colours rewritten in every line.

The picture never changes. Each pixel is one of 15 steps in a cycle of colours, and the
steps grow outwards from a pentagram. Each line gets the 15 colours of its own place in
the cycle: the sum of two waves that move against each other, and of the time. The wobble of
the bass pushes one of the waves.

So nothing is drawn, but every line has 15 colours to set, a border to open at each side
and the Shifter to stabilise:

| Cycle | |
|---|---|
| 508 | Opens the left border |
| 16 | 256 cycles in which nothing may go wrong, but nothing has to be done. 36 are the loop's. |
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

`plasmaFrame` in `tools/graphics/plasma.ts` computes the whole monitor picture with all of
this, and a test compares it with a capture, pixel by pixel.

## How it is tested

`tests/integration/demo.test.ts` boots the floppy image and checks:

- the logo is there while the disk is still loading;
- the text is where it should be in twelve frames in a row, against a model of it;
- for more than ten minutes, eight rounds, each part looks the same in every round, no
  frame is missed and nothing has crashed;
- the plasma equals its model, and the other parts their golden frames;
- at every change the brightness goes down to black and up again one level at a time, without
  a missed frame, and the darker pictures of the title and the plasma have the right colours;
- all of it is the same in each of the four wake-up states.

`tests/unit/demo-graphics.test.ts` checks the generated data for what the 68000 code relies
on.

## What other demos did

Looked at for this, as descriptions and pictures only; no code was taken:

- Opening the borders, and drawing something in them, was the contest of 1988 to 1990:
  [a history of fullscreen demos](https://aldabase.com/atari-st-fullscreen-demos-history/),
  [The Carebears' fullscreen in the Cuddly Demos](https://aldabase.com/2016/01/15/fullscreen-by-the-carebears-cuddly-demo/).
- [The Flashback demo](https://www.atarimania.com/games/atari-st-demos-flashback-22137), for
  its logo.

What this demo does not try is moving a large picture with all borders open, "sync
scrolling". It changes the length of lines to do that, which differs between machines, and
only one kind of machine is emulated here.
