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

; music_expand turns them into records of 32 bytes: 14 pairs of a register number and
; its value, then the address of the next record. That address has the number of
; frames since the latest beat in its highest byte, which the 68000 does not look at.
PLAY_BYTES      equ     32
PLAY_MIXER      equ     15              ; where the value of register 7 is
PLAY_VOLUME_B   equ     19              ; and of register 9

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

; music_expand: make a tune ready to be played.
;
; In:       a0.l  the tune
;           a1.l  room for it, PLAY_BYTES for each of its records, at an even
;                 address; not where a tune is being played from
; Changes:  d0-d4, a0-a3
; Stack:    2 bytes beyond the return address
; Memory:   the room
; Interrupts: safe with them on or off, and leaves the level as it was
; Takes:    about 670 cycles per record, measured in Hatari: a third of a second for
;           4096 records
; Needs supervisor mode.
music_expand:
        move.w  sr,-(sp)
        move.w  #$2700,sr               ; music_tick selects registers too
        move.b  #PSG_MIXER,psg_select.w
        move.b  psg_select.w,d2         ; reads the selected register
        move.w  (sp)+,sr
        andi.b  #MIXER_PORTS,d2

        movea.l a1,a3
        move.l  TUNE_FRAMES(a0),d3
        move.l  TUNE_LOOP(a0),d4
        addq.l  #TUNE_RECORDS,a0
.record:
        moveq   #0,d0
.pair:  move.b  d0,(a1)+                ; registers 0 to 12
        move.b  (a0)+,(a1)+
        addq.b  #1,d0
        cmpi.b  #13,d0
        bne.s   .pair
        or.b    d2,PLAY_MIXER-26(a1)
        move.b  (a0)+,(a1)+             ; the pair that has its own number
        move.b  (a0)+,(a1)+
        lea     4(a1),a2
        move.l  a2,(a1)
        move.b  (a0)+,(a1)              ; frames since the latest beat
        movea.l a2,a1
        subq.l  #1,d3
        bne.s   .record

; The last one goes on with the loop.
        subq.l  #4,a1
        lsl.l   #5,d4                   ; times PLAY_BYTES
        add.l   a3,d4
        move.b  (a1),d0
        move.l  d4,(a1)
        move.b  d0,(a1)
        rts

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
