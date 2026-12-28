; palette_fill: set all 16 palette entries to one colour.
;
; In:       d0.w  colour, $0RGB with 3 bits per component
; Changes:  d1, a1
; Stack:    none beyond the return address
; Memory:   writes the 16 palette registers
; Interrupts: safe with them on or off; not synchronised to the display, so
;           the change can be visible part-way down one frame
; Position independent. Needs supervisor mode.
palette_fill:
        lea     palette.w,a1
        moveq   #PALETTE_COLOURS-1,d1
.next:  move.w  d0,(a1)+
        dbra    d1,.next
        rts
