; Music: plays a tune that has been worked out on the host beforehand, one record
; of sound chip values per frame. docs/sound.md has the formats and the reasons.
;
; The sound chip belongs to this file from the first interrupt on. Port A of the
; chip selects the floppy drives, so its registers 14 and 15 and the two direction
; bits in register 7 are left as they are.

; A tune as the host makes it (tools/sound/tune.ts). The places are bytes from its beginning on:
TUNE_LENGTH     equ     0               ; .w    -4 for each frame, without a sign
TUNE_MIXERS     equ     2               ; .w    how many entries the group with register 7 has
TUNE_PLACES     equ     4               ; .l    of the sounds, which the frames are in front of, and of the groups
TUNE_GROUPS     equ     4               ; there are
TUNE_HEADER     equ     TUNE_PLACES+4*(1+TUNE_GROUPS)

; A frame is ready to be played when it is 14 pairs of a register number and its value in music_ready.
; Where these are in there:
PLAY_BACK       equ     5               ; register 2, not 0 if the samples go backwards
PLAY_WOBBLE     equ     7               ; register 3: how far the bass is open, 0 to 15, if there are samples
PLAY_SAMPLED    equ     16              ; the number 8, or another one if there are samples
BEAT_SHIFT      equ     5               ; music_beat is the frames since the latest beat, up to 7, times 32

; music_write: 296 cycles, always. Tells the chip what is in music_ready.
;
; The chip looks at bit 1 of the address only, so it is also at $8804 and $8806, and
; one movep.l writes two registers. (Hatari's psg.c, from tests on an STF.)
;
; Changes:  d0, a1; leaves a0 at music_at
music_write macro
        lea     music_ready(pc),a0      ; 8
        lea     psg_select.w,a1         ; 8
        rept    7
        move.l  (a0)+,d0                ; 12
        movep.l d0,0(a1)                ; 28, as the chip makes the CPU wait
        endr
        endm

; music_move: 56 cycles, always, and music_fill: 368. The one after the other they put the next frame into
; music_ready. An effect without room for both in one piece can do something else in between.
;
; Frames are counted from the end of the tune, so the addition says when it is over.
;
; In:       a0.l  music_at
; Changes:  d0-d1, a0, a3; music_fill needs d0, a0 and a3 from music_move, and changes a1 and a2 as well
music_move macro
        moveq   #-1,d0                  ; 4: music_fill uses all of it, so there can be 16,383 frames
        move.w  (a0),d0                 ; 8
        addq.w  #4,d0                   ; 4
        subx.w  d1,d1                   ; 4: -1 at the end, otherwise 0
        and.w   music_length-music_at(a0),d1 ; 12
        add.w   d1,d0                   ; 4
        move.w  d0,(a0)+                ; 8
        movea.l (a0)+,a3                ; 12
        endm

music_fill macro
        move.l  (a3,d0.l),d0            ; 20: beat and sound, registers 0 and 1
        lea     music_ready+4(pc),a1    ; 8
        movep.w d0,-3(a1)               ; 16
        swap    d0                      ; 4
        move.w  d0,music_beat-music_ready-4(a1) ; 12
        andi.w  #$1fff,d0               ; 8
        add.w   d0,d0                   ; 4
        adda.w  d0,a3                   ; 8
        rept    2
        moveq   #0,d0                   ; 4
        move.b  (a3)+,d0                ; 8
        add.w   d0,d0                   ; 4
        add.w   d0,d0                   ; 4
        movea.l (a0)+,a2                ; 12
        move.l  (a2,d0.w),(a1)+         ; 28
        endr
        rept    2
        moveq   #0,d0
        move.b  (a3)+,d0
        add.w   d0,d0
        add.w   d0,d0
        add.w   d0,d0
        movea.l (a0)+,a2
        adda.w  d0,a2                   ; 8
        move.l  (a2)+,(a1)+             ; 20
        move.l  (a2),(a1)+              ; 20
        endr
        endm

; music_tick: play one frame, and get the next one ready. Called by the vertical blank handlers, but for those that
; use the macros.
;
; Changes:  d0-d1, a0-a3
; Stack:    none beyond the return address
; Memory:   the variables below; the sound chip's registers 0 to 13
; Interrupts: only to be called from the vertical blank interrupt
; Takes:    744 cycles, measured in Hatari, whatever is played, also when
;           the tune starts again: borders_vbl depends on it. The two nops make a
;           whole number of turns out of it for those that wait for a border
; Needs supervisor mode.
music_tick:
        music_write
        music_move
        music_fill
        nop
        nop
        rts

; music_prepare: make a tune ready to be played, once. The chip's register 7 also has the directions of its
; ports, which are to stay as the ROM has set them.
;
; In:       a0.l  the tune, at an even address
; Changes:  d0-d1, a0
; Stack:    2 bytes beyond the return address
; Memory:   the group of the tune with register 7
; Interrupts: safe with them on or off, and leaves the level as it was
; Needs supervisor mode.
music_prepare:
        move.w  sr,-(sp)
        move.w  #$2700,sr               ; music_tick selects registers too
        move.b  #PSG_MIXER,psg_select.w
        move.b  psg_select.w,d1         ; reads the selected register
        move.w  (sp)+,sr
        andi.b  #MIXER_PORTS,d1
        move.w  TUNE_MIXERS(a0),d0
        adda.l  TUNE_PLACES+3*4(a0),a0
        subq.w  #1,d0
.next:  or.b    d1,3(a0)                ; register 5, then 7
        addq.l  #8,a0
        dbra    d0,.next
        rts

; music_play: start a tune with the next frame.
;
; In:       a0.l  the tune, after music_prepare
; Changes:  d0-d1, a0-a3
; Stack:    6 bytes beyond the return address
; Memory:   the variables below
; Interrupts: safe with them on or off, and leaves the level as it was
music_play:
        move.w  sr,-(sp)
        ori.w   #$0700,sr
        lea     music_length(pc),a1
        move.w  TUNE_LENGTH(a0),(a1)
        lea     music_places(pc),a1
        lea     TUNE_PLACES(a0),a2
        moveq   #1+TUNE_GROUPS-1,d1
.place: move.l  a0,d0
        add.l   (a2)+,d0
        move.l  d0,(a1)+
        dbra    d1,.place
        moveq   #0,d0
        bsr.s   music_jump
        move.w  (sp)+,sr
        rts

; music_stop: silence from the next frame on.
;
; As music_play, but for a0, which it changes.
music_stop:
        lea     music_silence(pc),a0
        bra.s   music_play

; music_jump: go on with another frame of the tune, now.
;
; In:       d0.w  its number
; Changes:  d0-d1, a0-a3
; Stack:    none beyond the return address
; Memory:   the variables below
; Interrupts: only for the vertical blank interrupt, before music_tick, or with that off
music_jump:
        lea     music_at(pc),a0
        subq.w  #1,d0
        lsl.w   #2,d0
        add.w   music_length(pc),d0
        move.w  d0,(a0)                 ; the one before it
        music_move
        music_fill
        rts

; music_position: where the tune is.
;
; Out:      d0.l  the record that will be played next, from 0
; Changes:  nothing else
; Stack:    none beyond the return address
; Interrupts: safe
music_position:
        moveq   #0,d0
        move.w  music_at(pc),d0
        sub.w   music_length(pc),d0
        lsr.w   #2,d0
        rts

; The next frame as the chip will get it. Before the first music_play all volumes are 0, which is enough for silence.
music_ready:
        dc.b    0,0,1,0                 ; music_fill changes only the values of these two
        dc.b    8,0,9,0,8,0,9,0
        dcb.l   4,$08000a00
; What music_move and music_fill need, in the order in which they read it.
music_at:       dc.w    -4              ; which frame that is: 4 for each, counted from the end
music_places:   dc.l    music_nothing+4 ; the end of the frames and beginning of the sounds
                dcb.l   TUNE_GROUPS,music_nothing+8
music_length:   dc.w    -4
music_beat:     ds.w    1               ; .b    for effects: frames since the latest beat, for what the chip has now

; A tune of one frame. Registers 0 and 1 are 0 in it, which is no harm.
music_silence:  dc.w    -4,0
                dc.l    TUNE_HEADER+4
                dcb.l   TUNE_GROUPS,TUNE_HEADER+8
music_nothing:  dc.w    7<<13,0         ; long since a beat, sound 0
                dc.b    0,0,0,0
                dc.b    8,0,9,0,8,0,10,0
