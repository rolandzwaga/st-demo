; Music: plays a tune that has been worked out on the host beforehand, one record
; of sound chip values per frame. docs/sound.md has the formats and the reasons.
;
; The sound chip belongs to this file from the first interrupt on. Port A of the
; chip selects the floppy drives, so its registers 14 and 15 and the two direction
; bits in register 7 are left as they are.

; A tune as the host makes it is two longs and then records of 16 bytes:
TUNE_FRAMES     equ     0               ; number of records
TUNE_LOOP       equ     4               ; record to go on with after the last
TUNE_RECORDS    equ     8
TUNE_BYTES      equ     16

; music_expand turns them into records of 32 bytes, in the same place: 14 pairs of a register number and
; its value, then the address of the next record. That address has the number of
; frames since the latest beat in its highest byte, which the 68000 does not look at.
PLAY_BYTES      equ     32
PLAY_MIXER      equ     15              ; where the value of register 7 is
PLAY_WOBBLE     equ     7               ; and of register 3: how far the bass is open, 0 to 15, in
                                        ; frames with samples. They use no tone of voice B.
TUNE_SAMPLED    equ     6               ; the bit of the value of register 7 that says there are

; music_tick: play one frame. Called by the vertical blank handlers.
;
; The chip looks at bit 1 of the address only, so it is also at $8804 and $8806, and
; one movep.l writes two registers. (Hatari's psg.c, from tests on an STF.)
;
; Changes:  d0, a0, a1
; Stack:    none beyond the return address
; Memory:   music_next; the sound chip's registers 0 to 13
; Interrupts: only to be called from the vertical blank interrupt
; Takes:    348 cycles, measured in Hatari, whatever is played, also when
;           the tune starts again: borders_vbl depends on it
; Needs supervisor mode.
music_tick:
        movea.l music_next(pc),a0
        lea     psg_select.w,a1
        rept    7
        move.l  (a0)+,d0
        movep.l d0,0(a1)
        endr
        lea     music_next(pc),a1
        move.l  (a0),(a1)
        rts

; music_expand: make a tune ready to be played, where it is.
;
; In:       a0.l  the tune, at an even address, with PLAY_BYTES of room for each of its records
;                 from there on; not one that is being played
; Changes:  d0-d6, a1-a4
; Stack:    2 bytes beyond the return address
; Memory:   the room
; Interrupts: safe with them on or off, and leaves the level as it was
; Takes:    about MUSIC_EXPAND_CYCLES cycles per record, measured in Hatari
; Needs supervisor mode.
music_expand:
        move.w  sr,-(sp)
        move.w  #$2700,sr               ; music_tick selects registers too
        move.b  #PSG_MIXER,psg_select.w
        move.b  psg_select.w,d4         ; reads the selected register
        move.w  (sp)+,sr
        andi.b  #MIXER_PORTS,d4

; From the last record to the first: each is written behind those that are still to be read.
        move.l  TUNE_FRAMES(a0),d6
        move.l  TUNE_LOOP(a0),d5
        lsl.l   #5,d5                   ; times PLAY_BYTES
        add.l   a0,d5                   ; what comes after the record: the loop, after the last
        move.l  d6,d0
        lsl.l   #4,d0                   ; times TUNE_BYTES
        lea     TUNE_RECORDS(a0,d0.l),a1
        lea     (a0,d0.l),a2
        adda.l  d0,a2
.record:
        lea     -TUNE_BYTES(a1),a1
        movem.l (a1),d0-d3              ; the first one lies where it goes to
        lea     music_record(pc),a3
        movem.l d0-d3,(a3)
        lea     -PLAY_BYTES(a2),a2
        movea.l a2,a4
        moveq   #0,d0
.pair:  move.b  d0,(a4)+                ; registers 0 to 12
        move.b  (a3)+,(a4)+
        addq.b  #1,d0
        cmpi.b  #13,d0
        bne.s   .pair
        move.b  (a3)+,(a4)+             ; the pair that has its own number
        move.b  (a3)+,(a4)+
        move.l  d5,(a4)
        move.b  (a3),(a4)               ; frames since the latest beat
        move.l  a2,d5

; In a frame with samples the two volumes are left alone. Their pairs write register 12 again.
        move.b  PLAY_MIXER(a2),d0
        btst    #TUNE_SAMPLED,d0
        beq.s   .mixer
        move.w  24(a2),d1
        move.w  d1,16(a2)
        move.w  d1,18(a2)
.mixer: andi.b  #~MIXER_PORTS,d0
        or.b    d4,d0
        move.b  d0,PLAY_MIXER(a2)
        subq.l  #1,d6
        bne.s   .record
        rts

music_record:   ds.b    TUNE_BYTES

; music_play: start a tune with the next frame.
;
; In:       a0.l  the tune, as music_expand left it
; Changes:  nothing
; Stack:    none beyond the return address
; Memory:   the variables below
; Interrupts: safe
music_play:
        move.l  a0,music_start
        move.l  a0,music_next
        rts

; music_stop: silence, from the next frame on.
;
; Changes:  a0
; Stack, memory, interrupts: as music_play
music_stop:
        lea     music_silence(pc),a0
        bra.s   music_play

; music_position: where the tune is.
;
; Out:      d0.l  the record that will be played next, from 0
; Changes:  nothing else
; Stack:    none beyond the return address
; Interrupts: safe
music_position:
        move.l  music_next(pc),d0
        sub.l   music_start(pc),d0
        andi.l  #$00ffffff,d0
        lsr.l   #5,d0
        rts

; All volumes at 0, which is enough, and nothing else touched.
music_silence:
        rept    4
        dc.b    8,0,9,0,10,0
        endr
        dc.b    8,0,9,0
        dc.l    $ff000000+music_silence

; Silent until the first music_play.
music_beat:                             ; .b  for effects: frames since the latest beat
music_next:
        dc.l    $ff000000+music_silence
music_start:
        dc.l    music_silence
