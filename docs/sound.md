# Sound

How the demo plays music, what it costs, and how the result is checked. Figures
were measured in Hatari 2.6.1 with this project's machine profile.

## How it works

A tune is worked out completely on the host. What reaches the ST is a list: the
values for the sound chip, 50 times a second. `music_tick` in
`src/engine/music.s` writes the next record in every vertical blank and does
nothing else.

| | |
|---|---|
| Cost | 612 cycles per frame, 0.4%, whatever is played |
| Memory and disk | 16 bytes per frame: 800 per second, 47 KB per minute |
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
| `music_play` | Starts the tune at `a0` with the next frame |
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

## Where music can come from

- **Code.** `tools/sound/test-tune.ts` has the tune of the demo so far: 16 bars, 125
  beats a minute, 30.7 seconds, written for this project to test with.
- **YM files.** `readYm` in `tools/sound/ym.ts` reads YM3! and YM3b, which are not
  packed. Hatari can record any program's music as such a file (F12, "Sound"). The
  reader is tested with files made for the purpose, not yet with one from Hatari or
  a tracker. Mind the rights: music in this repository is published.

## Why not an existing player

Research gap 6 asks which player has the best quality, cost and terms.

| | Terms | Per frame | Timers |
|---|---|---|---|
| Records, as above | Ours | 612 cycles, always | None |
| [Minymiser](https://github.com/tattlemuss/minymiser) | MIT | "a few scanlines" (its own description), varying | None |
| [YMXR](https://github.com/odipar/YMXR) | See its licence | Not looked into | Needs them for some sounds |
| A tracker's own player | Varies | More, as it works out the notes on the ST | Often |

Minymiser plays the same kind of data, packed to roughly a tenth. It was not
measured here. Two things decided against it for now: its time varies, so
`borders_vbl` cannot take it in, and after the last line only about three scanlines
are left. And memory is not short: 807 KiB are free. It is the first thing to look
at if a tune gets too long for the disk.

## Checking it

Hatari can record a run: `movie` in `runHatari` makes an AVI file with picture and
sound, frame by frame. `tools/sound/recording.ts` takes the sound out, measures
pitch and loudness, and can write a WAV file.

`tests/integration/sound.test.ts`:

- runs `src/experiments/sound_test.s`, which does nothing but sound, and measures
  each voice's pitch (within 1%), the noise, a falling envelope, and silence;
- compares the chip's registers with the tune at ten moments of the demo, under both
  effects.

Hatari's sound is a model of the chip. How a real one sounds was not tested.
