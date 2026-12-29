; Experiment: the turning cross of vectors.s, a program of its own. It draws a picture, waits
; until the one before it has been shown for VECTORS_FRAMES frames, and goes on. In vectors_worst
; it notes how long a picture took at most.
;
; tests/integration/vectors.test.ts builds and runs it.

        include "atari.i"

VECTORS_FRAMES  equ     2               ; of 20 ms for each picture

        org     LOAD_ADDRESS
        bra.w   main
        include "crash_record.s"

main:
        lea     stack_top,sp
        bsr.w   exceptions_install
        bsr.w   drives_wait_off
        bsr.w   interrupts_take
        bsr.w   vectors_init
        lea     vectors_memory,a0
        lea     colours,a1
        bsr.w   screen_show
        move.l  #vectors_vbl,vbl_vector.w
        move.l  _frclock.w,due

.next:  move.w  picture,d0
        moveq   #1,d1
        and.w   d0,d1
        eori.w  #1,d1                   ; screen 0 is being shown
        bsr.w   vectors_draw
        move.l  _frclock.w,d0           ; how many frames it began
        sub.l   due,d0
        cmp.l   worst,d0
        bls.s   .wait
        move.l  d0,worst
.wait:  move.l  _frclock.w,d0           ; the last of the frames in which the old one is seen
        sub.l   due,d0
        cmpi.l  #VECTORS_FRAMES-1,d0
        bcs.s   .wait
        movea.l vectors_screen,a0
        bsr.w   screen_address
        st      changed
        move.l  _frclock.w,d0
.shown: cmp.l   _frclock.w,d0
        beq.s   .shown
        move.l  _frclock.w,due
        addq.w  #1,picture
        bra.s   .next

; vectors_vbl: count the frame, and give a new picture its colours.
;
; Changes:  nothing
; Stack:    none beyond the exception frame
vectors_vbl:
        addq.l  #1,_frclock.w
        tst.b   changed
        beq.s   .done
        sf      changed
        move.l  vectors_colours,palette+2.w
        move.w  vectors_colours+4,palette+6.w
.done:  rte

due:    dc.l    0                       ; the frame in which the picture before was shown first
worst:  dc.l    0
picture:
        dc.w    0                       ; that is being drawn
changed:
        dc.w    0
colours:
        ds.w    16

        include "drives.s"
        include "exceptions.s"
        include "interrupts.s"
        include "music.s"
        include "palette.s"
        include "screen.s"
        include "vectors.s"

        even
        ds.b    1024
stack_top:
        cnop    0,256
vectors_memory:                         ; and what follows: not on the disk
