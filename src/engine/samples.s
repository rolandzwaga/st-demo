; Samples: the tape of sampled sounds, tools/sound/tapes.ts, one sample per line of the screen.
; docs/sound.md has the reasons.
;
; A sample is a word: the number of a volume register, 8 or 9, and the volume. In every frame
; the next 313 of them are played from the place the tune gives. An effect with samples writes
; them itself in the lines its interrupt handler has, always at the same place in the line.
; Between the end of that and the next frame samples_hbl does it.
;
; The includer provides samples_tape and samples_tape_end, the tape as it is in the payload: a
; byte per sample, the voice in bit 7 and the volume in bits 0 to 3; and samples_room, where it
; is made ready, at the end of RAM. What comes behind samples_tape_end only samples_vbl plays.

SAMPLES_FRAME   equ     313             ; samples per frame, one per line
SAMPLES_COUNT   equ     samples_tape_end-samples_tape ; a multiple of 4
SAMPLES_BYTES   equ     2*SAMPLES_COUNT
SAMPLES_TAIL    equ     5               ; lines at the end of a frame that samples_hbl has

; What the tune says about a frame, as music_expand leaves it.
PLAY_SAMPLE     equ     1               ; the first sample, two bytes with one between them
PLAY_BACK       equ     5               ; not 0 if they go backwards, which only samples_vbl does
PLAY_SAMPLED    equ     16              ; not 8 if the frame has samples

; samples_expand: make the tape ready, unless it is still there.
;
; Changes:  d0-d5, a0-a2
; Stack:    none beyond the return address
; Memory:   samples_room to the end of RAM; samples_ready, which an effect that needs that
;           memory for itself has to clear
; Interrupts: safe
; Takes:    34 cycles per sample, measured in Hatari: 9 frames for the tape of the demo
samples_expand:
        tst.w   samples_ready
        bne.s   .done
        lea     samples_tape,a0
        lea     samples_room,a1
        lea     samples_tape_end,a2
        move.l  #$0f0f0f0f,d3
        move.l  #$01010101,d4
        move.l  #$08080808,d5
.next:  move.l  (a0)+,d0                ; four samples
        move.l  d0,d1
        lsr.l   #7,d1
        and.l   d4,d1
        or.l    d5,d1
        and.l   d3,d0
        movep.l d1,0(a1)
        movep.l d0,1(a1)
        addq.l  #8,a1
        cmpa.l  a2,a0
        bcs.s   .next
        move.w  #1,samples_ready
.done:  rts

; samples_begin: get ready for an effect with samples. For its init routine.
;
; Changes:  as samples_expand
; Memory:   samples_first, and what samples_expand writes. samples_vbl has seen to vector $68.
samples_begin:
        move.l  #samples_room,samples_first ; silence
        bra.s   samples_expand

; samples_end: the shutdown routine of an effect with samples. There is nothing to undo, but the
; build knows by it that the end of RAM is not the effect's.
;
; Changes:  nothing
samples_end:
        rts

; samples_vbl: interrupt handler, level 4, for the time between two effects. Counts the frame and
; plays the music, as vbl_handler does. If the tune has samples there, samples_black plays them
; from the tape as it is, one per line, or samples_back does it from the end to the beginning,
; while the program goes on at interrupt level 1.
;
; Changes:  nothing
; Stack:    22 bytes beyond the exception frame, and samples_black on top
; Memory:   _frclock, vector $68, samples_on, samples_awake, samples_next, what music_tick changes
samples_vbl:
        addq.l  #1,_frclock.w
        movem.l d0/a0-a1,-(sp)
        movea.l music_next(pc),a0       ; what music_tick is about to play
        cmpi.b  #8,PLAY_SAMPLED(a0)
        beq.s   .none
        moveq   #0,d0
        movep.w PLAY_SAMPLE(a0),d0
        addi.l  #samples_tape,d0
        move.l  d0,samples_next
        move.l  #samples_black,hbl_vector.w
        tst.b   PLAY_BACK(a0)
        beq.s   .ahead
        move.l  #samples_back,hbl_vector.w
.ahead:
        move.w  #1,samples_on
        move.w  #1,samples_awake
        move.b  #$21,3*4(sp)            ; the program's status register: level 1
        move.w  #$2100,sr               ; the lines do not wait for music_tick either
.tick:  bsr.w   music_tick
        movem.l (sp)+,d0/a0-a1
        rte
.none:  move.l  #samples_hbl,hbl_vector.w ; for the next effect
        tst.w   samples_on
        beq.s   .quiet
        move.l  #samples_over,hbl_vector.w ; not yet: this is the first frame without
        clr.w   samples_on
.quiet: move.w  #1,samples_awake
        move.b  #$23,3*4(sp)
        bra.s   .tick

; samples_over: level 2 interrupt handler for a line that comes after the last sample, if the
; frame began just when another line was about to be served. From then on there are none.
;
; Changes, stack, memory: nothing
samples_over:
        move.b  #$23,(sp)
        rte

; samples_black: level 2 interrupt handler: the next sample of the tape.
;
; In the first line of a frame samples_vbl wants to begin right after it. It has to wait: both use
; the user stack pointer and samples_next.
;
; Changes:  nothing
; Stack:    4 bytes beyond the exception frame
; Memory:   samples_next; the user stack pointer; the sound chip. Between two instructions of
;           music_tick is no harm: each of them selects its registers itself.
; Takes:    156 cycles for the first voice, 180 for the second, measured in Hatari, and the way into it
samples_black:
        move.w  #$2700,sr
        move.l  a0,usp
        move.l  d0,-(sp)
        movea.l samples_next(pc),a0
        move.b  (a0)+,d0
        bmi.s   .second
        move.b  #8,psg_select.w
        move.b  d0,psg_data.w
.next:  move.l  a0,samples_next
        move.l  (sp)+,d0
        move.l  usp,a0
        rte
.second:
        move.b  #9,psg_select.w
        andi.b  #15,d0
        move.b  d0,psg_data.w
        bra.s   .next

; samples_back: level 2 interrupt handler: the tape backwards.
;
; A sample sets one of two volumes, and both together are the sound. So it is not enough to write
; the samples in the other order. This undoes one: it gives its volume the value it had before, from
; the last sample of the same voice before it. That is 5 samples away at most.
;
; Changes, stack: as samples_black
; Memory:   samples_next, which is behind the sample to be undone; the rest as samples_black
; Takes:    196 to 292 cycles, measured in Hatari, and the way into it. With the voice of the demo
;           it is 220 on average, so less is left for the program than with samples_black.
samples_back:
        move.w  #$2700,sr
        move.l  a0,usp
        move.l  d0,-(sp)
        movea.l samples_next(pc),a0
        move.b  -(a0),d0
        move.l  a0,samples_next
        tst.b   d0
        bmi.s   .second
.first: move.b  -(a0),d0
        bmi.s   .first
        move.b  #8,psg_select.w
        bra.s   .write
.second:
        move.b  -(a0),d0
        bpl.s   .second
        andi.b  #15,d0
        move.b  #9,psg_select.w
.write: move.b  d0,psg_data.w
        move.l  (sp)+,d0
        move.l  usp,a0
        rte

; samples_hbl: level 2 interrupt handler: one sample in each line that is left of a frame.
;
; The last one of a frame does not return. It sleeps until the vertical blank interrupt comes,
; and that finds the CPU in stop, as open borders need it, whatever it was doing before. So an
; effect's frame routine may even take longer than there is time, and the borders stay open.
;
; Changes:  nothing
; Stack:    none beyond the exception frame; the vertical blank handler comes on top of it.
; Memory:   samples_next, samples_left; the user stack pointer, which nothing else uses;
;           the sound chip
; Takes:    156 cycles and the way into it
samples_hbl:
        move.l  a0,usp
        movea.l samples_next(pc),a0
        move.b  (a0)+,psg_select.w
        move.b  (a0)+,psg_data.w
        move.l  a0,samples_next
        move.l  usp,a0
        subq.w  #1,samples_left
        beq.s   .last
        rte
.last:  stop    #$2300
        rte

samples_ready:  ds.w    1               ; whether the tape is at samples_room
samples_first:  ds.l    1               ; the first sample of the next frame
samples_next:   ds.l    1               ; the next one for samples_hbl
samples_left:   ds.w    1               ; how many are left for it in this frame

; The macros for the vertical blank handler of an effect with samples: its first and its last
; instructions. In between a6 is the next sample.

; samples_open: saves all registers. The first sample of a frame comes before that.
samples_open macro
        move.l  a6,usp                  ; 4
        movea.l samples_first(pc),a6    ; 16
        move.b  (a6)+,psg_select.w      ; 20
        move.b  (a6)+,psg_data.w        ; 20
        movem.l d0-d7/a0-a6,-(sp)       ; 128
        endm

; samples_play: 40 cycles. One sample, without a register but a6.
samples_play macro
        move.b  (a6)+,psg_select.w
        move.b  (a6)+,psg_data.w
        endm

; samples_follow: 124 cycles, always. Finds out what the next frame plays. For any time after
; music_tick, when the tune is a frame ahead.
;
; Changes:  d0, a0
samples_follow macro
        movea.l music_next(pc),a0       ; 16
        moveq   #0,d0                   ; 4
        movep.w PLAY_SAMPLE(a0),d0      ; 16
        cmpi.b  #8,PLAY_SAMPLED(a0)     ; 16
        bne.s   .there\@                ; 12 if it has samples
        moveq   #0,d0                   ; or 8 and 4: none, which is the first thing on the tape
.there\@:
        add.l   d0,d0                   ; 8
        addi.l  #samples_room,d0        ; 16
        move.l  d0,samples_first        ; 20
        endm

; samples_close: restores them, leaves the lines that are left to samples_hbl, and returns to
; the program in such a way that it can be interrupted for that.
samples_close macro
        move.l  a6,samples_next
        movem.l (sp)+,d0-d7/a0-a6
        move.l  usp,a6
        move.w  #SAMPLES_TAIL,samples_left
        move.w  #1,samples_awake
        move.w  #1,samples_on
        move.b  #$21,(sp)               ; the status register's upper half: level 1
        rte
        endm
