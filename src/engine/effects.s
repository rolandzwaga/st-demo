; Running effects one after the other. docs/engine.md has the contract between the
; engine and an effect; this is the engine's side of it.
;
; The includer provides the label effect_memory, on a 256-byte boundary: from there
; up to the end of RAM the memory belongs to the effect that is running. And black_vbl, the
; interrupt handler for the time between two effects: vbl_handler, or samples_vbl. And
; samples_room, from where on the samples need the end of RAM, or that end.

; An effect is described by six longs:
EFFECT_INIT     equ     0               ; routine: prepare
EFFECT_FRAME    equ     4               ; routine: once per frame
EFFECT_SHUTDOWN equ     8               ; routine: undo
EFFECT_VBL      equ     12              ; interrupt handler while it is shown
EFFECT_MEMORY   equ     16              ; bytes it needs, a multiple of 4
EFFECT_CLEARED  equ     20              ; so many of them have to be 0 when it is prepared, a multiple of 4

; A sequence is a table of entries of three longs, ended by a 0:
SEQUENCE_EFFECT equ     0               ; the effect's description
SEQUENCE_FRAMES equ     4               ; its share of the time, with the change to it
SEQUENCE_PARAM  equ     8               ; handed to its init routine
SEQUENCE_ENTRY  equ     12

EFFECT_GUARD    equ     $5afec0de       ; follows the effect's memory

; sequence_run: run the effects of a table, over and over. Never returns.
;
; In:       a0.l  the table
; Stack:    12 bytes, and what the effects use
; Memory:   the variables below, effect_memory and what follows, the video
;           registers, vector $70
; Interrupts: interrupts_take has been called, and the level is 3
; Needs supervisor mode.
sequence_run:
        move.l  a0,sequence_start
        clr.l   frames_missed
        move.l  _frclock.w,sequence_due
        bsr.w   display_black
.again: move.l  sequence_start,sequence_now
.next:  movea.l sequence_now,a0
        tst.l   SEQUENCE_EFFECT(a0)
        beq.s   .again
        bsr.s   effect_run
        addi.l  #SEQUENCE_ENTRY,sequence_now
        bra.s   .next

; effect_run: one effect, from its preparation to its end. The display has to be
; black, and is black again when it returns.
;
; In:       sequence_now  its entry in the table
; Changes:  all registers
; Stack:    8 bytes beyond the return address, and what the effect uses
; Memory:   as sequence_run
; Interrupts: must be on; vbl_handler or the effect's own serves them
; Ends:     returns; or stops with COLOUR_NO_ROOM if the machine has too little
;           memory, or with COLOUR_BAD_EFFECT if the effect wrote beyond its own
effect_run:
        movea.l sequence_now,a2
        movea.l SEQUENCE_EFFECT(a2),a3
; From end to end, not from the effect's first frame: however long a change takes,
; the sequence does not fall behind the music.
        move.l  SEQUENCE_FRAMES(a2),d0
        add.l   d0,sequence_due

; Its memory: enough of it, cleared as far as it wants that, and followed by the guard.
        lea     effect_memory,a0
        move.l  EFFECT_MEMORY(a3),d1
        move.l  a0,d0
        add.l   d1,d0
        addq.l  #4,d0
        cmp.l   _phystop.w,d0
        bhi.w   .no_room
        cmpi.l  #samples_room,d0
        bls.s   .keeps
        clr.w   samples_ready           ; the next effect with samples has to put them there again
.keeps:
        adda.l  d1,a0
        move.l  #EFFECT_GUARD,(a0)
        move.l  EFFECT_CLEARED(a3),d1
        lea     effect_memory,a0
        adda.l  d1,a0
        bsr.w   memory_clear

        lea     effect_memory,a5
        move.l  SEQUENCE_PARAM(a2),d0
        movea.l EFFECT_INIT(a3),a0
        jsr     (a0)                    ; a0 = its screen, a1 = its palette
        move.l  a1,effect_palette
        move.w  #1,fade_level

; If a voice is speaking, let it finish.
.voice: tst.w   samples_on
        beq.s   .change
        bsr.w   frame_sleep
        bra.s   .voice
.change:
; Change over behind a black palette. The hardware takes the new address at the
; start of the next frame. The effect's handler serves the one after that, so
; borders it opens are open before there is anything to see. (The raster of
; borders.s does show in that frame.)
        bsr.w   screen_address
        bsr.w   frame_sleep
        movea.l sequence_now,a2
        movea.l SEQUENCE_EFFECT(a2),a3
        move.l  EFFECT_VBL(a3),vbl_vector.w
        bsr.w   frame_sleep
        move.l  _frclock.w,effect_started ; first, as the next frame may begin before the colours are done
        clr.l   effect_frame
        bsr.w   effect_colours

.frame: bsr.w   frame_sleep
        move.l  _frclock.w,d0
        move.l  d0,d2
        sub.l   effect_started,d0       ; d0.l  frame of this effect, from 1
        move.l  d0,d1
        sub.l   effect_frame,d1
        subq.l  #1,d1
        add.l   d1,frames_missed
        move.l  d0,effect_frame
        move.l  sequence_due,d1
        sub.l   d2,d1
        bls.s   .end
        move.w  fade_level(pc),d3
        bsr.w   fade_follow
        cmp.w   fade_level(pc),d3
        beq.s   .shown
        cmpi.l  #vbl_handler,vbl_vector.w ; with its own handler an effect does it itself, and has no time for more
        bne.s   .shown
        move.l  d0,-(sp)
        bsr.w   effect_colours
        move.l  (sp)+,d0
.shown: movea.l sequence_now,a2
        lea     effect_memory,a5
        movea.l SEQUENCE_EFFECT(a2),a3
        movea.l EFFECT_FRAME(a3),a0
        jsr     (a0)
        bra.s   .frame

.end:   bsr.w   display_black
        lea     effect_memory,a5
        movea.l sequence_now,a2
        movea.l SEQUENCE_EFFECT(a2),a3
        movea.l EFFECT_SHUTDOWN(a3),a0
        jsr     (a0)
        movea.l sequence_now,a2
        movea.l SEQUENCE_EFFECT(a2),a3
        lea     effect_memory,a0
        adda.l  EFFECT_MEMORY(a3),a0
        cmpi.l  #EFFECT_GUARD,(a0)
        bne.s   .broken
        rts

.broken:
        move.w  #COLOUR_BAD_EFFECT,d0
        bra.s   .stop
.no_room:
        move.w  #COLOUR_NO_ROOM,d0
.stop:  move.w  #$2700,sr
        bsr.w   palette_fill
.stay:  bra.s   .stay

; memory_clear: for effects as well, which can clear a part of their memory later, or none.
;
; In:       a0.l  the end of what is to be cleared, even; d1.l  how many bytes, a multiple of 4
; Out:      a0.l  its beginning
; Changes:  d0-d7, a1, a4
; Stack:    none beyond the return address
; Memory:   what it clears
; Interrupts: safe with them on or off
; Takes:    9.5 cycles per long
memory_clear:
        moveq   #0,d0
        moveq   #0,d2
        moveq   #0,d3
        moveq   #0,d4
        moveq   #0,d5
        moveq   #0,d6
        moveq   #0,d7
        movea.l d0,a1
        movea.l d1,a4                   ; 128 bytes at a time
        lsr.l   #7,d1
        beq.s   .rest
.clear: rept    4
        movem.l d0/d2-d7/a1,-(a0)
        endr
        subq.l  #1,d1
        bne.s   .clear
.rest:  move.l  a4,d1
        andi.w  #127,d1
        lsr.w   #2,d1
        bra.s   .longs
.long:  move.l  d0,-(a0)
.longs: dbra    d1,.long
        rts

; effect_colours: the effect's palette at the present brightness. With an interrupt
; handler of its own an effect has hardly any time left in a frame, and its colours may
; depend on the line. So it gets its palette once, and has to follow fade_level itself.
;
; Changes:  d0-d1, a1-a3
; Stack:    16 bytes beyond the return address
; Memory:   the palette
; Interrupts: safe with them on or off
effect_colours:
        movea.l sequence_now,a2
        movea.l SEQUENCE_EFFECT(a2),a3
        movea.l effect_palette,a1
        cmpi.l  #vbl_handler,EFFECT_VBL(a3)
        beq.w   fade_palette
        tst.l   effect_frame
        beq.w   palette_set
        rts

; display_black: the state in which one effect hands over to the next: a black
; palette, low resolution, 50 Hz, borders closed, black_vbl counting frames.
;
; Changes:  d0, d1, a1
; Stack:    4 bytes beyond the return address
; Memory:   the palette, sync_mode, shift_mode, vector $70
; Interrupts: must be on, at level 3; returns just after one
; Needs supervisor mode.
display_black:
        move.l  #black_vbl,vbl_vector.w ; first, or the effect's handler could bring the colours back
        moveq   #0,d0
        bsr.w   palette_fill
        clr.w   samples_on              ; now that the handler that sets it is gone
        move.b  #SYNC_50HZ,sync_mode.w
        move.b  #SHIFT_LOW,shift_mode.w
        ; fall through

; frame_sleep: sleep until the next vertical blank interrupt has been served. An
; interrupt that finds the CPU asleep is answered at nearly the same time every
; frame, which borders_vbl needs.
;
; Changes:  the condition codes; sets the interrupt level to 3, or to 1 while samples_hbl plays
;           the end of each frame (samples.s)
; Stack:    none beyond the return address and the exception frames
; Needs supervisor mode.
frame_sleep:
        tst.w   samples_on
        bne.s   .lines
        stop    #$2300
.awake: clr.w   samples_awake
        rts
; Without stop here: samples_hbl does that in the last line. If that came between this and a stop, a whole line would
; be lost, and an effect with samples has only four or five.
.lines: tst.w   samples_awake           ; set already if this frame's work took too long
        beq.s   .lines
        bra.s   .awake

sequence_start: ds.l    1
effect_palette: ds.l    1               ; as its init routine returned it
sequence_now:   ds.l    1               ; entry that is running
sequence_due:   ds.l    1               ; _frclock when it has to end
effect_started: ds.l    1               ; _frclock at its frame 0
effect_frame:   ds.l    1               ; its current frame
samples_on:     ds.w    1               ; whether the effect plays samples
samples_ready:  ds.w    1               ; whether they are at samples_room, ready to be played
samples_awake:  ds.w    1               ; set by its interrupt handler when a frame has begun
frames_missed:  ds.l    1               ; frames that came and went during a frame routine
