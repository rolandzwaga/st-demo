# Sound

How the demo plays music, what it costs, and how the result is checked. Figures
were measured in Hatari 2.6.1 with this project's machine profile.

## How it works

A tune is worked out completely on the host. What reaches the ST is a list: the
values for the sound chip, 50 times a second. `music_tick` in
`src/engine/music.s` writes the next record in every vertical blank and does
nothing else. Before that, `music_expand` has laid out the records so that writing
them is quick.

| | |
|---|---|
| Cost | 348 cycles per frame, 0.22%, whatever is played |
| Disk | 16 bytes per frame: 800 per second, 47 KB per minute |
| Memory | The same, and 32 bytes per frame for the tune as it is played: 141 KB per minute together |
| Before the start | `music_expand` takes about 670 cycles per frame of the tune: a third of a second for the present one. The demo does it while it waits for the floppy drive to stop, so it costs no time. |
| Interrupts | None of its own. Both vertical blank handlers call it. |

It always takes the same time, also in the frame in which the tune starts again.
That is what makes music possible with open borders. `borders_vbl` waits for some
17,000 cycles before the top border, and the music is played in that time. It takes
nothing from the effect.

The limits:

- One set of register values per frame. Sounds that need the chip to be written
  faster (sampled drums, SID voices, sync-buzzer) are not possible. They need a
  timer interrupt, and none can be served while the borders are open.
- The tune is not packed, and is loaded with the rest of the demo.

## The routines

| Routine | |
|---|---|
| `music_expand` | Makes the tune at `a0` ready to be played, in the room at `a1` |
| `music_play` | Starts the tune at `a0`, made ready, with the next frame |
| `music_stop` | Silence from the next frame on |
| `music_position` | `d0.l` = the frame of the tune that is played next |
| `music_beat` | A byte, for effects: frames since the latest beat, at most 255 |

The sound chip belongs to the music. An effect does not touch it. The two port
direction bits in register 7 are left alone: port A selects the floppy drives.

`music_beat` is worked out on the host as well. An effect that follows it needs to
know nothing of the tempo, and does not go wrong when it misses a frame.

The sequence keeps time with the tune: an entry's frames count from the end of the
one before, with the change included (`engine.md`). If the entries add up to the
length of the tune, both start again together for as long as the demo runs.

## The format

Big-endian. A header of two longs: the number of records, and the record to go on
with after the last. Then the records:

| Byte | Content |
|---|---|
| 0-6 | Registers 0 to 6 |
| 7 | Register 7, only the six mixer bits |
| 8-12 | Registers 8 to 12 |
| 13, 14 | A register number and its value: 13 and the shape if the envelope has to start in this frame, otherwise 12 and its value once more |
| 15 | Frames since the latest beat |

Writing register 13 restarts the envelope, so it must not be written in every
frame. Writing 12 again instead has no effect, and takes the same time.

`encodeTune` in `tools/sound/tune.ts` makes this, and refuses values that a register
cannot hold.

`music_expand` makes 32 bytes of each record: 14 pairs of a register number and its
value, then the address of the next record. The 68000 uses only 24 bits of an
address, so the beat is in the other 8. The mixer value has the ports' two bits
added, read from the chip once.

## How the player got faster

The question of roadmap phase 10. The first version read the 16-byte records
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

The rest was moving on to the next record and looking for the end of the tune. With
the address of the next record in every record there is no end to look for: 28 cycles.

The price is memory: 128 KiB for the present tune, with 639 KiB still free. The wide
records are made on the ST and not on the host, because on the disk they would add
some 3 seconds to the loading time (estimated from the loading times of two builds). If memory gets short, the old player is in the
repository's history, in the version of phase 7.

## Where music can come from

- **Code.** `tools/sound/dubstep.ts` has the tune of the demo, written for this
  project. `tools/sound/voices.ts` turns voices (tone, noise, volume) into registers.
- **YM files.** `readYm` in `tools/sound/ym.ts` reads YM3! and YM3b, which are not
  packed. Hatari can record any program's music as such a file (F12, "Sound"). The
  reader is tested with files made for the purpose, not yet with one from Hatari or
  a tracker. Mind the rights: music in this repository is published.

## The dubstep track

The question of roadmap phase 7: can the chip do a style that lives on deep, moving
bass and heavy drums? 48 bars in F minor, 82 seconds, 64 KB. A sixteenth note is
5 1/3 frames, which makes 140.6 beats a minute, and 256 frames for three bars.

| Sound | How |
|---|---|
| Sub bass | The envelope as an oscillator: a repeating triangle at bass pitch, on a voice with neither tone nor noise. Duller than the chip's square wave: a spectral centre of about 800 Hz against 1,300. |
| Wobble | A second voice plays a square wave that climbs through the overtones of the bass, 1 to 16 and back, and swells with it. It stands in for the filter the chip does not have. One to four times per beat. |
| Growl | The wobble with noise at its peak, in the second half of the drops |
| Scream | A square wave that falls from the 40th overtone to the 6th in one beat |
| Kick | A square wave falling from 240 to 45 Hz in 8 frames, with a click of noise. The bass is silent for its first 3 frames. |
| Snare, hi-hats | Noise at different pitches, and a short tone under the snare |

Eight bass sounds were tried before (measured in recordings from Hatari). This one
moved most: its spectral centre goes from about 600 to 2,100 Hz with every wobble, and
it gets twice as loud. A sawtooth envelope with the sweep on the same voice, the other
candidate, stays bright all the time.

One set of registers per frame was enough. The fastest wobble takes 5 1/3 frames.
Timer effects were not tried: none can be served while the borders are open.

Effects follow the kicks and snares that fall on a beat, not the drum rolls, so that
nothing flashes more than three times a second. A test checks that.

## Why not an existing player

Research gap 6 asks which player has the best quality, cost and terms.

| | Terms | Per frame | Timers |
|---|---|---|---|
| Records, as above | Ours | 348 cycles, always | None |
| [Minymiser](https://github.com/tattlemuss/minymiser) | MIT | "a few scanlines" (its own description), varying | None |
| [YMXR](https://github.com/odipar/YMXR) | See its licence | Not looked into | Needs them for some sounds |
| A tracker's own player | Varies | More, as it works out the notes on the ST | Often |

Minymiser plays the same kind of data, packed to roughly a tenth. It was not
measured here. Two things decided against it for now: its time varies, so
`borders_vbl` cannot take it in, and after the last line only about three scanlines
are left. And memory is not short: 639 KiB are free. It is the first thing to look
at if a tune gets too long for the disk.

## Checking it

Hatari can record a run: `movie` in `runHatari` makes an AVI file with picture and
sound, frame by frame. `tools/sound/recording.ts` takes the sound out, measures
pitch and loudness, and can write a WAV file.

`tests/integration/sound.test.ts`:

- runs `src/experiments/sound_test.s`, which does nothing but sound, and measures
  each voice's pitch (within 1%), the noise, a falling envelope, and silence;
- compares the chip's registers with the tune at ten moments of the engine's test
  program (`engine.md`), under both of its effects.

Hatari's sound is a model of the chip. How a real one sounds was not tested.
