; Experiment: the turning cross of vectors.s, a program of its own: a new picture in every frame.
;
; Some pictures take longer than a frame, but none takes long if the ones before it did not. So it works
; ahead: one screen is shown, one is for the next frame, and the others are ready or being drawn.
; In `late` it counts the frames for which no new picture was ready.
;
; tests/integration/vectors.test.ts builds and runs it.

        include "atari.i"

VECTORS_AHEAD   equ     VECTORS_SCREENS-1 ; pictures that are drawn before the first is shown

        org     LOAD_ADDRESS
        bra.w   main
        include "crash_record.s"

next_screen macro                       ; the screen after \1
        addq.w  #1,\1
        cmpi.w  #VECTORS_SCREENS,\1
        bne.s   .there\@
        moveq   #0,\1
.there\@:
        endm

main:
        lea     stack_top,sp
        bsr.w   exceptions_install
        bsr.w   drives_wait_off
        bsr.w   interrupts_take
        lea     vectors_memory,a0
        move.w  #VECTORS_SCREENS*SCREEN_BYTES/4-1,d0
        moveq   #0,d1
.clear: move.l  d1,(a0)+
        dbra    d0,.clear
        bsr.w   vectors_init
        lea     vectors_memory,a0
        lea     black,a1
        bsr.w   screen_show
        move.l  #vectors_vbl,vbl_vector.w

.next:  move.w  ready,d0
.wait:  move.w  d0,d1                   ; the screen it goes to has the picture VECTORS_SCREENS before it
        sub.w   shown,d1
        cmpi.w  #VECTORS_SCREENS-1,d1
        bgt.s   .wait
        move.w  ready_screen,d1
        bsr.w   vectors_draw
        move.w  ready_screen,d0
        move.w  d0,d1
        lsl.w   #3,d1
        lea     colours,a0
        adda.w  d1,a0
        move.l  vectors_colours.w,(a0)+
        move.w  (vectors_colours+4).w,(a0)
        next_screen d0
        move.w  d0,ready_screen
        addq.w  #1,ready
        bra.s   .next

; vectors_vbl: count the frame, give its picture its colours, and choose the one for the
; next frame. The video chip fetches the address before this interrupt comes, so what is set
; here is seen a frame later.
;
; Changes:  nothing
; Stack:    12 bytes beyond the exception frame
vectors_vbl:
        addq.l  #1,_frclock.w
        movem.l d0/d1/a0,-(sp)
        move.w  chosen,d0
        move.w  d0,shown
        move.w  chosen_screen,d1
        lsl.w   #3,d1
        lea     colours,a0
        adda.w  d1,a0
        move.l  (a0)+,palette+2.w
        move.w  (a0),palette+6.w
        addq.w  #1,d0
        move.w  ready,d1                ; pictures that are finished
        sub.w   d0,d1
        bgt.s   .ready
        tst.w   d0
        beq.s   .done                   ; nothing has been shown yet
        addq.w  #1,late
        bra.s   .done
.ready: tst.w   d0
        bne.s   .choose
        cmpi.w  #VECTORS_AHEAD,d1       ; begin with a lead
        blt.s   .done
.choose:
        move.w  d0,chosen
        move.w  chosen_screen,d1
        next_screen d1
        move.w  d1,chosen_screen
        mulu.w  #SCREEN_BYTES,d1
        lea     vectors_memory,a0
        adda.l  d1,a0
        bsr.w   screen_address
.done:  movem.l (sp)+,d0/d1/a0
        rte

ready:  dc.w    0                       ; pictures that are finished
ready_screen:
        dc.w    0                       ; and the screen for the next one
chosen: dc.w    -1                      ; the picture whose address is set
chosen_screen:
        dc.w    VECTORS_SCREENS-1       ; and its screen
shown:  dc.w    -1                      ; the one that is seen
late:   dc.w    0
colours:
        ds.w    4*VECTORS_SCREENS       ; three for each screen, and one that is not used
black:
        ds.w    16

        include "drives.s"
        include "exceptions.s"
        include "interrupts.s"
        include "music.s"
        include "palette.s"
        include "screen.s"
        include "vectors.s"
        include "vectors_data.s"
vectors_nearness:
        incbin  "vectors.nea"
vectors_shares:
        incbin  "vectors.shr"

        even
        ds.b    1024
stack_top:
        cnop    0,256
vectors_memory:                         ; and what follows: not on the disk
