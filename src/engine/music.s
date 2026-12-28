; Music: plays a tune that has been worked out on the host beforehand, one record
; of sound chip values per frame. docs/sound.md has the format and the reasons.
;
; The sound chip belongs to this file from the first interrupt on. Port A of the
; chip selects the floppy drives, so its registers 14 and 15 and the two direction
; bits in register 7 are left as they are.

; A tune is two longs and its records:
TUNE_FRAMES     equ     0               ; number of records
TUNE_LOOP       equ     4               ; record to go on with after the last
TUNE_RECORDS    equ     8

; A record is 16 bytes: the values of registers 0 to 12, a register number and
; its value, and the number of frames since the latest beat, at most 255. The pair is
; register 13 when the envelope has to start in this frame, and otherwise register 12
; again: writing 13 always restarts the envelope.
RECORD_BYTES    equ     16

; psg_write_next: write the next byte of the record to register \1
psg_write_next macro
        move.b  #\1,(a1)
        move.b  (a0)+,(a2)
        endm

; music_tick: play one frame. Called by the vertical blank handlers.
;
; Changes:  d0, a0-a2
; Stack:    none beyond the return address
; Memory:   music_next, music_beat; the sound chip's registers 0 to 13
; Interrupts: only to be called from the vertical blank interrupt
; Takes:    612 cycles, measured in Hatari, whatever is played, also when the tune
;           starts again: borders_vbl depends on it
; Needs supervisor mode.
music_tick:
        movea.l music_next(pc),a0
        lea     psg_select.w,a1
        lea     psg_data.w,a2
        psg_write_next 0
        psg_write_next 1
        psg_write_next 2
        psg_write_next 3
        psg_write_next 4
        psg_write_next 5
        psg_write_next 6
        move.b  #PSG_MIXER,(a1)
        move.b  (a1),d0                 ; reads the selected register
        andi.b  #MIXER_PORTS,d0
        or.b    (a0)+,d0
        move.b  d0,(a2)
        psg_write_next 8
        psg_write_next 9
        psg_write_next 10
        psg_write_next 11
        psg_write_next 12
        move.b  (a0)+,(a1)
        move.b  (a0)+,(a2)
        lea     music_beat(pc),a1
        move.b  (a0)+,(a1)
        cmpa.l  music_end(pc),a0
        bne.s   .on                     ; 10 cycles taken, 8 not
        movea.l music_loop(pc),a0       ; 16
        bra.s   .next                   ; 10
.on:    nop                             ; 28, so that both ways are as long
        nop
        nop
        nop
        nop
        nop
        nop
.next:  move.l  a0,music_next-music_beat(a1)
        rts

; music_play: start a tune with the next frame.
;
; In:       a0.l  the tune
; Changes:  d0, a0, a1
; Stack:    2 bytes beyond the return address
; Memory:   the variables below
; Interrupts: safe with them on or off, and leaves the level as it was
; Needs supervisor mode.
music_play:
        move.l  TUNE_LOOP(a0),d0
        lsl.l   #4,d0                   ; times RECORD_BYTES
        lea     TUNE_RECORDS(a0),a1
        adda.l  d0,a1
        move.l  TUNE_FRAMES(a0),d0
        lsl.l   #4,d0
        lea     TUNE_RECORDS(a0),a0
        add.l   a0,d0
        move.w  sr,-(sp)
        move.w  #$2700,sr
        move.l  a0,music_start
        move.l  a0,music_next
        move.l  a1,music_loop
        move.l  d0,music_end
        move.w  (sp)+,sr
        rts

; music_stop: silence, from the next frame on.
;
; Changes, stack, memory, interrupts: as music_play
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
        lsr.l   #4,d0
        rts

music_silence:
        dc.l    1,0
        dc.b    0,0,0,0,0,0,0,MIXER_ALL_OFF,0,0,0,0,0
        dc.b    12,0
        dc.b    255

; Silent until the first music_play.
music_next:     dc.l    music_silence+TUNE_RECORDS
music_start:    dc.l    music_silence+TUNE_RECORDS
music_loop:     dc.l    music_silence+TUNE_RECORDS
music_end:      dc.l    music_silence+TUNE_RECORDS+RECORD_BYTES
music_beat:     dc.b    255             ; for effects: frames since the latest beat
                even
