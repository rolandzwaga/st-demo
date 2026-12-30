; Effect: the diagnostic picture (tools/graphics/overscan.ts) on the whole screen,
; with the raster bar behind it. It stands still.
;
; Memory:   none; the picture is shown where it was loaded
; Screen:   all borders open, 230 bytes per line after the first
; Interrupt: borders_vbl, which takes the CPU for most of the frame and
;           synchronises with the beam
; PSG:      not used
; Per frame: nothing. An effect with this handler has some 1,000 cycles.
; Can be ended at any frame.
effect_picture:
        dc.l    picture_init
        dc.l    picture_nothing
        dc.l    picture_nothing
        dc.l    borders_vbl
        dc.l    0
        dc.l    0

; Out:      a0, a1  as the contract says
; Changes:  nothing else
picture_init:
        lea     picture_screen,a0
        lea     picture_colours,a1
picture_nothing:
        rts
