# Packing

The demo is packed on the disk. The loading screen is 33,280 bytes with what makes
it move, and 20,102 when packed. Everything else is 351,744 bytes, and 116,266 when packed. The demo
starts more than 8 seconds earlier for it. All times are from Hatari. The unpacked ones are from before the tunnels filled
the whole monitor; the demo would have had 750 sectors then.

| | Unpacked | Packed |
|---|---|---|
| Sectors to load | 660 | 269 |
| The loading screen appears, in frames since power-on | 405 or 413 | 392 or 400 |
| Last sector in memory | about 1,070 | about 650 |
| The title begins | 1,216 | 790 to 800 |

These are with nine sectors on each side of a track, and without the title's beam (14 sectors). Now there are eight, which takes EmuTOS 0.7 seconds
more and saves an original TOS several: `boot-process.md`. The samples of the music came later
too. They are noise to a packer: 61,816 bytes that become 39,770. With the solid cross, the crash and the landscape it was 413 sectors, with the crosses and the face 586, with the procession and the wall 977, after a round over all code 910, and with the ending 1,014.

## What is worth how much

When the last sector is there, the demo has to wait about 90 frames for the drive to stop
(`boot-process.md`). The checksum takes 2 of them. Unpacking takes 63 while the
loading screen moves, and is done when the drive is. So it costs no time at all.

That decides what a good format is. A packer that makes the data 1 KB smaller saves 2
frames of loading. One that needs longer than the wait gives them back: 10 cycles more for
each byte are 19 frames.

## The packers of the time

On the ST of around 1990 nearly everything was packed with one method, LZ77: data is either
new, or a copy of something that came before, so many bytes back and so long. The packers
differ in how they write that down.

- **Bytekiller**, on the ST also as **JEK**, takes everything apart into bits, the new bytes
  as well.
- **Pack-Ice** by Axe leaves the new bytes whole and puts only the information about them in
  bits, with few for what is frequent. Axe wrote that this is 40% faster. **Automation** and
  **Atomik** are of the same kind.
- Huffman codes make data smaller still. Axe wrote that they were seldom used, as unpacking
  is slow. Here they would save about 5 KB, by an estimate, and take longer than that is worth.

The Reservoir Gods have measured them all on 7 MB of their games' data, on a 68000 at 8 MHz:

| | Size, of 7,169,955 | Cycles per byte |
|---|---|---|
| Atomik | 2,378,096 | 128 |
| Pack-Ice | 2,576,109 | 124 |
| Automation | 2,644,220 | 124 |
| Bytekiller | 2,847,556 | 198 |
| JEK | 2,875,556 | 199 |
| LZ4, from 2011 | 3,307,743 | 43 |

At 124 cycles per byte our data would take 236 frames, almost 5 seconds. Ours takes 22 to 26. The
data is not the same, so the two figures only show the order of magnitude.

## Ours

`tools/pack/pack.ts` packs, and describes the format bit by bit. `src/engine/unpack.s`
unpacks. Three things make the difference:

**Words instead of bytes.** Pictures, tables and code consist of words, and the 68000 moves
a word as fast as a byte. Counting everything in words made the
data 5% larger in a trial, and unpacking has half as much to do.

**Nothing is shifted.** New words and far distances are words in one stream, near distances
are bytes in another. Only what is left, between one and a few bits for each piece, has to
be taken apart. A new word takes 24 cycles with its bit, the shortest copy 80.

**Differences.** The path of a star is a table of numbers that change a little from one to
the next. Nothing repeats in it, so nothing can be packed. The differences between them are
nearly always the same few. The build stores such tables like that, and `unpack_sums`
adds them up again: the tune when the disk is unpacked, the others when an effect needs them.

| | Bytes | Packed | As differences |
|---|---|---|---|
| The frames and sounds of the tune | 37,908 | 28,006 | 12,678 |
| The ways of the stars | 16,384 | 13,346 | 3,176 |
| The two tunnels | 28,288 | 24,639 | 8,658 |
| The corners and slopes of the endless pentagram, each picture from the one before | 4,320 | 3,625 | 2,504 |

The tunnel's drawing order is 8,137 bytes, and only 467 when packed, as it repeats itself.

The packer does not take the longest copy at each place. It looks for the pieces that need
the fewest bits for the whole. Where two ways are nearly as short, it takes the one that is unpacked faster: it knows how many
cycles each piece takes, and a cycle counts as much as 0.08 bits.

What makes the unpacker itself fast:

- **The end of the 16 bits is a bit too**, a 1 below them. So only a 1 can be the end, and after a 0 nobody has to ask.
- **The frequent lengths have code of their own**, 1 to 3 words from near and 2 to 4 from far: no loop, and no number that is put together first.
- **After a copy it asks first for another one**, as that comes more often than a new word.
- **Far distances are bytes already**, as they are added to an address: 65536 - 2 * distance. So they reach 64 KB.

All of that made it 13 to 17% faster than it was, with the same data.

## How the disk is unpacked

`src/demo/packed.s` is what the boot sector loads, to behind the place where the demo ends.
From there it unpacks the demo to where it belongs. It comes in two parts:

1. **The unpacker and the loading screen**, 41 sectors. When they are there, the boot sector
   checks their sum and calls them. They look whether there is room, and show the cyan
   screen if not. Then they unpack the picture and show it, which takes 9 frames.
2. **The rest.** When all is loaded and its sum is right, it is unpacked, the differences
   are added up, and the demo starts at `main`.

The first part has a sum of its own because damaged data must not be unpacked: a copy of a
wrong length could be written over anything.

The effects have that memory later, so packing does not take any from them. The ROM's
interrupts go on all the time, as they look after the drive.

The second part has copies from the loading screen's picture, which is in memory already. It must not have
any from what lies in front of that: these are the loading screen's variables, and they have
changed by then. For a while some of the demo's own variables did not begin at 0 because of that.
The test below looks at all of the demo's memory since.

The build unpacks what it has packed and compares. `tests/integration/pack.test.ts` runs
the unpacker in Hatari with copies of every kind, and compares the demo's memory with what was
assembled.

## Packed in memory

What an effect needs is in memory from the start on, as the disk is not read any more once the demo runs. Every byte of that is one less for each effect to work in. So what only one of them needs is packed in memory as
well, and its init routine unpacks it to where it works:

| | Bytes | Packed | Frames to unpack, measured in Hatari |
|---|---|---|---|
| Title: the picture around the loading screen, the columns of the text, the lights and waves, what the letters change and hide | 78,906 | 36,629 | 11 |
| Tunnels: for each its view, and the texture and the program for both | 50,502 | 9,479 | 3 to 4 for one |
| Stars: their ways | 16,384 | 3,202 | 2 |
| And the letters of the credits, and the changes for the cross | 43,776 | 32,911 | 9 more in the dark |
| The solid cross and the crash: tables, a text, what comes out of the bombs | 13,294 | 7,178 | 2 more in the dark |
| Plasma: the picture, the text, the tables | 96,970 | 26,011 | 17 |
| The endless pentagram: its corners. And for the crosses, their places on it, the counter and its digits | 4,320 and 5,836 | 2,509 and 3,060 | 1 each, the second time while the picture stands still |
| The face in the dark: its picture and its tables | 205,538 | 52,679 | 28 |
| The wall: the same for each of its two parts | as much each | 39,205 and 39,385 | 19 and 21 |
| The procession: what is different from picture to picture, the tables, the gate | 244,196 | 103,915 | 31 |
| The ending: the lake, what is below it, the number and the logo | 95,634, 33,668 and 7,266 | 29,149, 11,887 and 3,070 | the last two while it is seen |
| Its tune | 21,464 | 3,996 | |

What the last ones need, from the face on, and the stars and the solid cross, is packed when it comes from the disk as well, and stays so: a packer finds nothing more in it, and unpacking it would only take time. So the build
puts it behind the packed demo as it is (`tools/build/kept.ts`), and `main` moves it to where the samples lay, behind the tune.

The dark did not get longer for the title, the tunnels, the ways of the stars, the plasma and the pentagram when that was done. The setups of the title, the tunnels and the stars got faster by as much, and
before the plasma a voice speaks for longer than that.

A part of what is unpacked is only needed for the setup. It lies where something else is written later: that of the title
where the colours of the lines go, that of the tunnel where its palettes go.

What the ending needs had to come from somewhere. So the changes of the stars for the cross are packed since, for 9 more dark frames, and what the solid cross needs, for 2 more.
The loading screen is not packed in memory: it has to be there at once.

## Sources

- Axe of Superior, "Packing Algorithms", ST NEWS volume 6 issue 2:
  <https://st-news.com/issues/st-news-volume-6-issue-2/education/packing-algorithms>
- "Pack Ice", ST NEWS volume 5 issue 2:
  <https://st-news.com/issues/st-news-volume-5-issue-2/education/pack-ice>
- Reservoir Gods, benchmarks of rg-pack 0.6.6:
  <https://rg.atari.org/tools/rg-pack/benchmarks.html>
