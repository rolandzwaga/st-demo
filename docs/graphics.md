# Graphics tools

From images on the host to data the ST can use. All of it is in `tools/graphics/`,
and the same input always gives the same output.

`tests/integration/assets.test.ts` uses a converted picture, a font and a table on
the emulated ST and compares the result pixel by pixel.

## Pictures

```bash
npm run convert -- image.png -o build/image --dither floyd-steinberg
```

This writes `image.scr` (the bitmap, 4 interleaved planes), `image.pal` (16 words),
`image.json` (source, checksum, options, palette and error) and `image.png`, which
shows what to expect.

| Option | |
|---|---|
| `--colours <n>` | Colours to choose, 2 to 16. Fewer leaves some for other things. |
| `--dither <method>` | `none`, `ordered` or `floyd-steinberg` |

- The width has to be a multiple of 16. Nothing is scaled.
- The ST has 8 levels per component, 512 colours. An image drawn in at most 16 of
  them is converted without loss, except with `ordered`.
- The chosen colours go from dark to light. Colour 0, which is also the border, is
  the darkest.
- `floyd-steinberg` suits photographs. `ordered` is a regular pattern, which does
  not crawl when a picture moves.

The palette is chosen by dividing the image's colours where they differ most. In
code, `convert` can also be given a palette, for images that have to share one.

For a picture with open borders, `toOverscanMemory` lays the bitmap out as
`borders.md` describes.

## Fonts and tiles

`encodeFont` cuts a sheet of characters into tiles of one size:

| Bytes | Content |
|---|---|
| 0-95 | For each ASCII code from 32 to 127 the number of its tile. Characters the font does not have get the space's. |
| 96- | The tiles, one after the other |

With one plane a tile has one bit per pixel, for a width that is a multiple of 8;
the program chooses the colour. With four planes it has the sheet's colours, for a
width that is a multiple of 16. `cutTiles` with `toPlanar` does the same for tiles
that are not characters.

## Textures

`toTexture` gives one byte per pixel, the colour's number. Both sides have to be
powers of 2, so that an effect can wrap around with an `and`. This is not a format
the screen understands.

## Tables

`encodeTable` writes whole numbers as big-endian bytes, words or longs, and refuses
a value that does not fit. `sineTable(length, amplitude)` makes one full turn in
words, rounded to the nearest whole number; the cosine starts a quarter further on.

| Example | Format | Range | Error | Memory |
|---|---|---|---|---|
| `sineTable(256, 100)` | word | -100 to 100 | at most 0.5 | 512 bytes |

A table for an effect goes into its header in the same way: format, range,
precision, memory.

## In the build

`generatedFiles` in `tools/build/build.ts` lists the data made from code. The demo has no
image files: its logo, letters, textures and tables are all drawn by code (`effects.md`). The face in the dark takes longer to work out than
a build should, so its result is in `assets/face.bin`. The same holds for the procession, the wall and the ending. Make them again after a change in `tools/face`,
`tools/procession`, `tools/wall` or `tools/ending`. A test says when that is necessary.

```bash
npm run sculpt
```

```bash
npm run sculpt:procession
```

```bash
npm run sculpt:wall
```

```bash
npm run sculpt:ending
```

| Module | What it makes |
|---|---|
| `folded.ts` | The letters of the logo, folded from a strip of steel |
| `ribbon.ts` | Letters of the text, as ribbons of polished metal |
| `uncial.ts` | The alphabet of the text, the small font, and the palette of logo and letters |
| `blades.ts` | Tapered strokes with relief, for engravings and the plasma's pentagram |
| `logo.ts` | The logo, which is also the loading screen |
| `title.ts`, `scroller.ts`, `stars.ts`, `tunnel.ts`, `plasma.ts` | The data of the effect of that name; `scroller.ts` is the title's text |
| `loading.ts` | The waves on the blood in the loading screen, and a model of it |
| `lights.ts` | The two lights that move over the title |
| `beam.ts` | How its letters come, and what the seal is like behind them |
| `shadow.ts` | The text that falls on the plasma as a shadow |
| `cross.ts` | The cross that grows in the starfield: which stars change in which frame |
| `legion.ts` | The endless pentagram and the 666 crosses, and a model of them |
| `face.ts` | The face in the dark: its colours, the flame, the eyes and what happens when, and a model of it |
| `still.ts` | What the face and the wall have in common: pictures that never change, and in which only the light does |
| `wall.ts` | The wall that is no wall: what happens when, and a model of it |
| `procession.ts` | The procession: its inks, the eyes and what happens when, and a model of it |
| `lake.ts`, `deep.ts`, `last.ts` | The ending: the lake, what is below it, the number and the logo, and models of them |
| `tools/ending/` | The skull, the arms, the hands and those who went before as formulas, and what happens when |
| `tools/procession/` | The monks and the cathedral as a formula, and three inks for them |
| `tools/wall/` | A skin over hands and a face, and the light on it |
| `tools/face/` | The head as a formula, the light on it, and the groups of its pixels |
| `crash.ts` | The bombs, crosses and pentagrams of the crash, and a model of it |
