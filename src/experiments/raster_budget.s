; Experiment: what does one interrupt per scanline cost?
;
; Changes the background colour in every scanline from the horizontal blank
; interrupt, while the main program does nothing but count. What the count
; loses is the price, interrupt overhead included. Result: docs/timing.md.
;
; A payload of its own (tests/integration/timing.test.ts builds and runs it), not
; part of the demo. PAL: 313 scanlines, so 313 interrupts per frame.

        include "atari.i"

LINES           equ     313
; Frame, on the ROM's counter, from which the raster is on. Off before that, so
; that one run gives both counts.
RASTER_ON       equ     600

        org     LOAD_ADDRESS
        bra.w   main
        include "crash_record.s"

counted:        dc.l    0               ; +$50 (80) loop passes, now
next_colour:    dc.l    colours         ; what the next scanline shows

main:
        lea     stack_top,sp
        bsr.w   exceptions_install
        bsr.w   drives_wait_off
        bsr.w   interrupts_take
        move.l  #raster_vbl,vbl_vector.w
        move.l  #raster_hbl,hbl_vector.w
        lea     counted,a0
.count: addq.l  #1,(a0)
        bra.s   .count

; raster_vbl: level 4, once per frame. Back to the first colour; at RASTER_ON
; it lowers the main program's interrupt level to let the raster start.
;
; The saved SR is the main program's only while the raster is off. Later the two
; interrupts coincide, and this one interrupts the first instruction of the
; other: a level written then would go to raster_hbl, not to the main program.
;
; Changes:  nothing
; Stack:    none beyond the exception frame
; Memory:   _frclock, next_colour
raster_vbl:
        addq.l  #1,_frclock.w
        move.l  #colours,next_colour
        cmpi.l  #RASTER_ON,_frclock.w
        bne.s   .done
        move.w  #$2100,(sp)
.done:  rte

; raster_hbl: level 2, once per scanline. One palette change from a table.
;
; Changes:  nothing
; Stack:    4 bytes beyond the exception frame
; Memory:   colour 0, next_colour
raster_hbl:
        move.l  a0,-(sp)
        movea.l next_colour,a0
        move.w  (a0)+,palette.w
        move.l  a0,next_colour
        movea.l (sp)+,a0
        rte

        include "drives.s"
        include "exceptions.s"
        include "interrupts.s"
        include "music.s"
        include "palette.s"

colours:
line    set     0
        rept    LINES+3                 ; spare entries: the interrupt may slip
        dc.w    (line/8)&7
line    set     line+1
        endr

        even
        ds.b    1024
stack_top:
