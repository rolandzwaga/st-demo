# Sound

How the demo plays music, what it costs, and how the result is checked. Figures
were measured in Hatari 2.6.1 with this project's machine profile.

## How it works

A tune is worked out completely on the host. What reaches the ST is a list: the
values for the sound chip, 50 times a second. `music_tick` in
`src/engine/music.s` writes those of the next frame in every vertical blank, and then puts
the ones after that together from the tune's tables. Nothing else happens.

In the drops the bass and the drums are not made by the chip's own oscillators. They are
sampled sounds, and the effect on the screen plays them, one sample in every line: "Samples"
below. Everything else in this section holds for them too.

| | |
|---|---|
| Cost | 744 cycles per frame, 0.46%, whatever is played: 296 to write to the chip, 424 to get the next frame ready, 8 to make it a whole number of turns for those that wait |
| Memory | 61,672 bytes for the present tune of 210 seconds: 4 per frame, and the tables |
| Disk | The same, packed to about a third (`packing.md`) |
| The tune of the ending | 21,464 bytes for 76 seconds, or 3,996 packed: "The ending" below |
| Interrupts | None of its own. The vertical blank handlers call it. |

It always takes the same time, also in the frame in which the tune starts again.
That is what makes music possible with open borders. `borders_vbl` waits for some
17,000 cycles before the top border, and the music is played in that time. It takes
nothing from the effect.

The limits:

- One set of register values per frame. Sounds that need the chip to be written faster
  usually need a timer interrupt, and none can be served while the borders are open. The
  samples do without one, but only an effect that was written for it can play them.
- The tune is loaded with the rest of the demo, and packed like it (`packing.md`).

## The routines

| Routine | |
|---|---|
| `music_prepare` | Once for the tune at `a0`: puts the directions of the chip's ports into its mixer values |
| `music_play` | Starts the tune at `a0` with the next frame |
| `music_stop` | Silence from the next frame on, for ever: a tune of one frame. It takes as long as any other |
| `music_jump` | Goes on with frame `d0.w`, for a vertical blank handler |
| `music_position` | `d0.l` = the frame of the tune that is played next |
| `music_beat` | A byte, for effects: frames since the latest beat, at most 7, in its upper three bits |
| `music_write`, `music_move`, `music_fill` | Macros: the three parts of `music_tick`, for a handler that has no room for it in one piece |

The sound chip belongs to the music. An effect does not touch it. The two port
direction bits in register 7 are left alone: port A selects the floppy drives.

`music_beat` is worked out on the host as well. An effect that follows it needs to
know nothing of the tempo, and does not go wrong when it misses a frame.

The sequence keeps time with the tune: an entry's frames count from the end of the
one before, with the change included (`engine.md`). If the entries add up to the
length of the tune, both start again together for as long as they run. The demo does not begin again. Its last part begins just before the end of the tune, which is
silent by then, and plays another one, `lake_song`.

## The format

There are 10,496 frames, and what the chip gets in them repeats itself in part. As a whole not much of it does.
There can be 16,383, as a word counts them in steps of 4. But a few registers together have few different values. So a frame is put together from tables, in three steps:

| | Bytes | |
|---|---|---|
| The frames | 4 each | Registers 0 and 1 as they are. A word with the number of the sound in bits 1 to 12, and the beat in bits 13 to 15. |
| The sounds | 4 each, 3,819 of them | Which entry of each of four groups it is, a byte each |
| The groups | 4, 4, 8, 8 | Register numbers and their values, as they go to the chip |

| Group | Registers | Different contents |
|---|---|---|
| 1 | 2, 3 | 157 |
| 2 | 9, 10 | 186 |
| 3 | 7, 8, 11, 12 | 164 |
| 4 | 4, 5, 6, and 13 if the envelope has to start in this frame, otherwise 6 once more | 213 |

No group may have more than 256, as its number is a byte. A search through all ways to put the registers together
found the four: in no other way is the largest group smaller. With more bars there are more contents, so an earlier way
did not do any more when the procession came. What changes in every frame belongs into voice A, as the period of that is in the frame itself.

All are big-endian. In front of them are 24 bytes: -4 for every frame, a word; the number of entries in group 3, a word; and
the places of the sounds and of the four groups, counted from the beginning, longs. The frames end where the sounds begin.

The player counts the frames from the end, from -41,984 up to 0. That is a word without its sign, so the register has -1 in its
upper half beforehand. So the addition itself says when the tune is over, by its
carry, and `subx` makes a mask of that. There is no branch, and it takes the same time in every frame.

In a frame with samples voices A and B have no tone, so what the samples need is in the place
of their periods: registers 0 and 1 are the first sample's place on the tape, 2 is 1 if they go backwards, 3 is how far the
bass is open, 0 to 15. The volumes of A and B belong to the samples then. Register 12 is written in their place, and that it is not
register 8 says that it is such a frame.

Writing register 13 restarts the envelope, so it must not be written in every
frame. Writing 6 again instead has no effect, and takes the same time.

`encodeTune` in `tools/sound/tune.ts` makes this, and refuses values that a register
cannot hold and a tune that has too many different contents. `tests/unit/sound.test.ts` has a model of the player, and compares all registers
of all frames.

## Smaller instead of faster

The player before this one took 348 cycles. It had 32 bytes for each frame, all pairs of a number and a value and the address of the next
frame, 200 KiB for the tune of that time, which every effect had to do without. Then it was 40. That takes 384 cycles more in each frame, and
12 more since a tune can be longer than 8,191 frames.

`music_write` still takes the next frame from memory as fast as before. What is new is `music_move` and `music_fill`, and those need
not come right after it, only before the next frame:

- Where there is time to spare before the first line, as in `borders_vbl`, the title and the stars, `music_tick` does all of it. They wait 32
  turns less.
- The plasma has its time in pieces, as a sample has to be played in every line. `music_move` fits into the first line, `music_fill` into the
  second, in place of waiting.
- The tunnel has no room left there. It does it in line 308, when it has drawn. That leaves its program one line less, so the engine's
  loop had to get faster: `fade_follow` has a table instead of a division, and `frame_sleep` does not lose a line any more by going to sleep just when the frame
  begins.

The samples are the same ones, and come at the same place in every line but those last five.

## How writing to the chip got faster

The question of roadmap phase 10. The first version read records of 16 bytes
directly and took 612 cycles. Of these, 472 went to the chip: 32 per register, and
56 for the mixer, whose port bits were read back every time.

`movep.l` writes four bytes to every other address: number, value, number, value, at
`$8800`, `$8802`, `$8804` and `$8806`. The chip is wired so that only bit 1 of the
address counts, so the last two are again its select and data register. The source is
Hatari's `psg.c`, whose author tested it on an STF, and which names two loaders that
use the instruction. It was not tested on a machine by this project.

Measured, with loading the address and `rts`, for 14 registers:

| | Bytes per record | Cycles |
|---|---|---|
| `movep.w`, a register at a time | 28 | 432 |
| `move.l`, a register at a time | 56 | 376 |
| `movem.l`, 11 and 3 registers | 56 | 336 |
| `movep.l`, two registers at a time | 28 | 320 |

The pairs that `movep.l` needs are put together one frame at a time, in `music_ready`.

## Samples

A voice with neither tone nor noise puts out its volume, and nothing else. So whoever writes
its volume often enough plays any sound there is. The chip was not made for that: it has 16
volumes, and they are not evenly spaced.

**When.** The demo has no time for interrupts, but it has a rhythm: every effect opens the same
borders at the same cycles of every line. So a sample is one more thing to do in each line.
That is 15,666 samples a second, exactly 313 in each frame, at always the same place in the
line, and without a timer. It takes 28 cycles of 512 in the tunnels and 36 in the plasma.

**How good.** With one voice there are 16 levels. With two there are 136 different ones, much
closer together. But two writes are two times the cycles. So there is one write per line, to
one of the two voices, whichever brings the sum closer to the sound. The build looks for the
best order of writes (`toWrites` in `tools/sound/levels.ts`), as it can look ahead:

| | Noise below 4 kHz, against the sound |
|---|---|
| One voice | -14 dB |
| Two voices, both in every line | -29.5 dB |
| Two voices in turns | -15 to -20 dB |
| Two voices, the better one in each line | -26 to -28 dB |

These are computed for the first version of the sounds, with the levels that gwEm measured on a Mega ST. Played through the table
Hatari has, which comes from an STF, it is 24 to 25 dB: the two differ a little. So another
chip may be a little noisier, but not wrong.

**The tape.** `tools/sound/tapes.ts` makes the sounds and puts them one behind the other: 43,036
samples, and 18,784 more for the voice. In every frame the tune says from which one on the next 313 are played. The ST
does nothing but that.

- A bass note is there in 11 states, from closed to open. Each state is exactly one wave long. So the tune can go through the states at any speed, forwards or
  backwards, and always go on at the place in the wave where the last frame ended. There are
  four notes, each in two sounds.
- The bass is a sum of sines, and only their loudness changes as it opens, never their phase. In the *wobble*
  they follow a filter that falls off by 24 dB per octave and rings, in the *growl* a mouth that opens from
  "o" to "a". Both have a deep part below that stays.
- Kick and snare have 9 and 12 frames. The bass is silent meanwhile, and for one frame before, which makes the
  hit stand out. After it the bass opens again within 5 frames.

**Why sines.** The first version had sawtooths through a filter that was worked out sample by sample. Such
a filter shifts the phases, by another amount in each state. So the wave jumped where a frame went on in another
state: by 0.56 on average, of a height of 2, which is a crackle at 50 Hz. With the sines it is 0.22. And the
tune may take a state that is up to two steps off if the wave joins better there (`joined` in
`tools/sound/dubstep.ts`): 0.10.

**The parts of it.** `src/engine/samples.s`:

| | |
|---|---|
| In memory | A byte per sample below the demo, where the ROM's memory was. From there `samples_begin` makes the form that is played, a register number and a volume, 86 KB at the end of RAM. That takes 9 frames, and only when another effect has used that memory for itself: the title, and the stars. After the stars the crash does it, while its bombs come in, as there is no time for it before the plasma. |
| `samples_open` | The first thing in an effect's vertical blank handler: the first sample |
| `samples_play`, or `movep.w` | One in each line, by the effect |
| `samples_follow` | What the next frame plays |
| `samples_close` | The last thing. It leaves the last lines to `samples_hbl`: 5, or 4 in the tunnels. |
| `samples_vbl`, `samples_black`, `samples_back` | The interrupts between two effects, for the voice: ahead and backwards |
| `samples_hbl` | The horizontal blank interrupt. The last one sleeps until the next frame begins, so open borders find the CPU in `stop`, whatever it was doing. |

The tunnels and the plasma play samples. The title and the stars do not: where they are, the
music has none. From one tunnel to the next nobody plays them either, so the track has a bar for the chip
alone there (`withoutSamples` in `tools/sound/dubstep.ts`).

**The voice.** "Spirits of Doom." It comes in the last three beats before each drop, when all else is
silent and the screen is black. `tools/sound/speech.ts` makes it from nothing, as the talking programs of the
eighties did: a buzz like that of the vocal cords, moving resonances for the mouth, and noise for the
consonants. The vowels' resonances are the textbook ones, the rest was tried out. A speech recogniser
(PocketSphinx) was the listener, on Hatari's recording of the demo. "Spirits of" is clear to it. "Doom" it can
hardly tell from words that rhyme: out of 14 sentences that sound alike it chose "spirits of gloom", and without
a list to choose from it heard "spirit of room" at the first drop.

No border has to be opened in the dark, so a line interrupt is good enough there. It takes the samples from
the tape as it is, in 156 or 180 cycles each, measured in Hatari, and the way into it. They come up to half a
line late, when the program's instruction is done. At the beginning of a frame one may be missing or be
there twice.

**Backwards.** Before the second drop the voice speaks backwards, as the records did in which people looked for hidden
messages in the eighties. Whoever records the demo and plays that part in reverse hears "Spirits of Doom."

It needs no second recording, but the samples cannot simply be taken in the other order. Each sets only one of the two
volumes, and what is heard is both. In the other order the wrong ones come together: the error would be
only 5 dB below the sound. So `samples_back` undoes each sample: it gives that volume the value it had before, which
is that of the last sample for the same voice before it. That is never more than 5 samples away, as the
tape writes to each voice that often. The result is exactly the same sound, for 4 bytes in front of the voice that
say that both volumes are 0 there. It takes 196 to 292 cycles per line, measured in Hatari, and 220 on average.
That is a quarter more than ahead, so the plasma, which is prepared meanwhile, begins with it 4 frames earlier. `undone` in `tools/sound/tapes.ts` is the model of it.

**The crackle.** When the picture of the cross breaks up (`effects.md`), the sound does so too: noise takes the voice
of the melody for as long. It is louder the more noise there is in the picture, with holes in it, loudest when nothing else is
left, and in every frame it is another noise, from a hiss to a rumble. Bass and drums go on. All of it is in the tune
(`received` in `tools/sound/dubstep.ts`), which knows from `breaks` in `tools/graphics/vectors.ts` when it has to be, so it takes no time.

**A way round.** In the landscape (`effects.md`) the tune does not go on to the first drop. After the voice `land_vbl` calls
`music_jump`: bars 42 to 45 come first, which have drums and lead to the second drop, and then bars 8 to 11 once more, with the
voice at their end. So the drop is promised twice. That is 683 frames.

**The crash.** When the demo pretends to crash (`effects.md`), nobody calls `music_tick` any more, so the chip goes on with
what it had, as it does when a program dies. The tune can go on at any frame: `crash_vbl` calls `music_jump`. It plays bars 4 to 10 again, which lead up to the first drop, and then
bar 47, which leads up to the second. So the longer part needs no memory for music.
The tones while the bombs and the crosses turn over are in no tune: `crash_sound` writes them to the chip.

## Where music can come from

- **Code.** `tools/sound/dubstep.ts` has the tune of the demo, written for this
  project. `tools/sound/voices.ts` turns voices (tone, noise, volume) into registers.
- **YM files.** `readYm` in `tools/sound/ym.ts` reads YM3! and YM3b, which are not
  packed. Hatari can record any program's music as such a file (F12, "Sound"). The
  reader is tested with files made for the purpose, not yet with one from Hatari or
  a tracker. Mind the rights: music in this repository is published.

## The dubstep track

The question of roadmap phase 7: can the chip do a style that lives on deep, moving
bass and heavy drums? 123 bars in F minor, 210 seconds. A sixteenth note is
5 1/3 frames, which makes 140.6 beats a minute, and 256 frames for three bars.

In the drops, voices A and B are the samples:

| Sound | How |
|---|---|
| Wobble | The first sound on the tape, one to four rounds per beat |
| Growl | The second one, in the second half of the drops |
| Scream | The growl, only closing, and on voice C a square wave that falls from the 40th overtone to the 6th in one beat |
| Kick, snare | On the tape. Voice C adds noise, two frames to the kick and 11 to the snare |
| Hi-hats | Noise on voice C |
| Arpeggio | Voice C, below the growl |

Everywhere else it is the chip as it is:

| Sound | How |
|---|---|
| Bass | The envelope as an oscillator: a repeating triangle at bass pitch, on a voice with a square wave of nearly the same pitch, 0.6 Hz higher. The square lets half of each triangle through, and slowly another half, so the sound keeps turning. In the break and between the tunnels it jumps up an octave now and then. |
| Melody | A square wave that begins an octave higher for one frame. Each long note has a short one that leads on to the next. |
| Arpeggio | Seventh chords in sixteenths, with accents in threes against the four of the beat |
| Echo | A voice that has played its note repeats something of 16 frames ago, quieter: the arpeggio itself, or the melody |
| Build-ups | Noise that gets higher and louder up to the silence before the drop |
| Kick | A square wave falling from 240 to 45 Hz in 8 frames, with a click of noise. The bass is silent for its first 3 frames. |
| Snare, hi-hats | Noise at different pitches, and a short tone under the snare |

The first version made everything like that, also the drops: the wobble was a square wave that climbed
through the overtones of the bass. One set of registers per frame was enough for it, but it sounded like
the chip.

In Hatari's recording the kick of the drops is 6 dB above their bass, and the snare 4 dB. The loudness of
the whole, as the root mean square of 16-bit samples per second:

| | Introduction | Break | Drops |
|---|---|---|---|
| Loudness | 1,100 to 1,800, then about 4,000 | 2,200 to 4,600 | 5,300 to 7,200 |

Behind the second drop 15 bars are for the endless pentagram (`effects.md`): 6 that begin as quietly as the break and get busier, two with the
riser, in which one pentagram is left and a cross draws it, and 7 with everything the chip has by itself, for the crosses. They have no
samples, as the crosses take the time.

18 bars are for the burning crosses and the face. In three of them the drums get fewer and the arpeggio dies away. Then there is a heart, two falling
square waves without any noise, over one low tone: two voices a third of a hertz or so apart, which turn slowly. When the eyes are open it beats twice as
fast. As the flame goes out it stops, and four bars are silent.

The last 30 bars (`tools/sound/rites.ts`) are for the procession and the wall (`effects.md`). There are no bars to be heard in them any more, only what happens
on the screen makes a sound:

- **The procession.** The drum falls when a foot does, every 128/3 frames, twice in a bar. From the fourth step on two voices sing, a fifth apart: a chant that begins like the
  *Dies irae*, the old song of the day of wrath. When the monks stand still, so does the sound, and the hoods come up in silence. With the eyes come two
  low voices against each other, and a tritone over them. The blink cuts them off for its 7 frames.
- **The wall.** A heart. The hands strike the wall from behind, and it creaks. Then once more, with a breath that is drawn in, and a scream: two square waves around
  1,000 Hz that are not in tune, with noise. It is cut off, and nothing is left.

**The ending** (`tools/sound/drowning.ts`) has a tune of its own, as the first one has no numbers left for more frames, and no memory. It lies where packed data was that nothing
needs any more. 3,800 frames, in which every sound is something that is seen: `ending.md`. Four bytes for each frame hardly repeat themselves as they are. Column by column, and as
differences, they pack to less than a fifth (`tuneColumns` in `tools/sound/tune.ts`).

They were made by calculation and by looking at recordings from Hatari: pitch, loudness, and what is silent.

Effects follow the kicks and snares that fall on a beat, not the drum rolls, so that
nothing flashes more than three times a second. A test checks that.

## Why not an existing player

Research gap 6 asks which player has the best quality, cost and terms.

| | Terms | Per frame | Timers |
|---|---|---|---|
| The tables above | Ours | 744 cycles, always | None |
| [Minymiser](https://github.com/tattlemuss/minymiser) | MIT | "a few scanlines" (its own description), varying | None |
| [YMXR](https://github.com/odipar/YMXR) | See its licence | Not looked into | Needs them for some sounds |
| A tracker's own player | Varies | More, as it works out the notes on the ST | Often |

Minymiser plays the same kind of data, packed to roughly a tenth. It was not
measured here. Two things decided against it for now: its time varies, so
`borders_vbl` cannot take it in, and after the last line only about three scanlines
are left. It is the first thing to look at if a tune gets too long for the disk.

## Checking it

Hatari can record a run: `movie` in `runHatari` makes an AVI file with picture and
sound, frame by frame. `tools/sound/recording.ts` takes the sound out, measures
pitch and loudness, and can write a WAV file.

`tests/integration/sound.test.ts`:

- runs `src/experiments/sound_test.s`, which does nothing but sound, and measures
  each voice's pitch (within 1%), the noise, a falling envelope, and silence;
- compares the chip's registers with the tune at ten moments of the engine's test
  program (`engine.md`), under both of its effects.

`tests/integration/demo.test.ts` takes from Hatari's trace what is written to the chip in four frames of
each effect with samples: one sample in each of the 313 lines, and the same ones as on the
tape. It looks at all of the demo up to the lake, too: the tune has samples only while such an effect is there.

`tests/integration/ending.test.ts` compares the frame that is heard with the one that is seen, and looks whether the chip is silent in the end.

Hatari's sound is a model of the chip. How a real one sounds was not tested.

## Sources

- gwEm, the measured levels, Alive 9: <https://alive.atari.org/alive9/ymvolum.php>
- gwEm, about playing samples on this chip, Alive 9: <https://alive.atari.org/alive9/ymsamp.php>
- RhYMe, a tracker, for what else is done on this chip with timers: <https://rhyme.st/>
