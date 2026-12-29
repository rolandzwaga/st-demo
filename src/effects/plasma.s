; Effect: a plasma over the whole monitor, all four borders open, 50 pictures a
; second, with 15 new colours in every line. The wobble of the bass pushes the waves.
;
; The picture stands still. A pixel of it is a step in a cycle of colours, and every
; line gets the 15 colours of its own place in that cycle: the sum of two waves that
; move against each other, and of the time. So nothing has to be drawn. What it takes
; is to write all of the palette, with a black 0 for the border, in the horizontal
; blank, where two of the three border switches are as well:
;
;       cycle   508  open the left border
;                16  256 cycles, free for other work but for the 36 of the loop
;               272  add up the waves, fetch 16 colours
;               372  open the right border
;               396  colours 0 to 7         the right edge of the picture is at 420
;               440  the stabiliser
;               460  colours 8 to 15
;
; Parameter: not used
; Memory:   PLASMA_MEMORY: its colours at the 6 darker levels of a fade
; Screen:   all borders open, 230 bytes per line after the first
; Interrupt: plasma_vbl, which takes the CPU until the last line is drawn
; PSG:      not used; follows the volume of voice B, the wobble
; Per frame: next to nothing outside the interrupt
; Can be ended at any frame.
PLASMA_COLOURS  equ     plasma_colours_end-plasma_colours ; bytes
PLASMA_MEMORY   equ     (FADE_FULL-1)*PLASMA_COLOURS

effect_plasma:
        dc.l    plasma_init
        dc.l    plasma_frame
        dc.l    plasma_nothing
        dc.l    plasma_vbl
        dc.l    PLASMA_MEMORY

; plasma_init
;
; In:       a5.l  its memory
; Out:      a0, a1  as the contract says
; Changes:  d0-d3, a2
; Stack:    4 bytes beyond the return address
; Takes:    2.6 million cycles, 16 frames, measured in Hatari
plasma_init:
        move.l  a5,plasma_shades        ; the darkest first
        movea.l a5,a0
        moveq   #1,d3
.level: move.w  d3,d0
        bsr.w   fade_table_of
        lea     plasma_colours,a1
        move.w  #PLASMA_COLOURS/2-1,d2
        bsr.w   fade_words
        addq.w  #1,d3
        cmpi.w  #FADE_FULL,d3
        bne.s   .level
        lea     plasma_screen,a0
        lea     plasma_colours,a1
plasma_nothing:
        rts

; plasma_frame: the brightness of the next picture.
;
; In:       a5.l  its memory
; Changes:  d0, a5
; Stack:    none beyond the return address
; Interrupts: safe with them on. Has to be done before the next one: see borders.s
plasma_frame:
        move.w  fade_level(pc),d0
        cmpi.w  #FADE_FULL,d0
        beq.s   .full
        subq.w  #1,d0
        mulu.w  #PLASMA_COLOURS,d0
        adda.l  d0,a5
        move.l  a5,plasma_shades
        rts
.full:  move.l  #plasma_colours,plasma_shades
        rts

plasma_shades:  ds.l    1               ; the colours at the present brightness

; Cycles are measured from TOP_DELAY of borders_vbl: this handler does 432 more
; before the delay, 36 turns of its loop.
PLASMA_DELAY    equ     TOP_DELAY-36

; plasma_fetch: 100 cycles. The colours of the next line, in d2-d7 and a5-a6.
plasma_fetch macro
        move.w  (a2)+,d2
        add.w   (a3)+,d2
        movem.l (a4,d2.w),d2-d7/a5-a6
        endm

; plasma_lines: \1 lines and the beginning of the one after, up to its plasma_fetch.
; Every register is in use, so the lines are counted on the stack.
plasma_lines macro
        move.w  #\1,(sp)                ; 12 cycles
.lines\@:
        plasma_fetch
        switch_right
        wait_nops 2
        movem.l d2-d5,palette.w         ; 44
        switch_stabilise
        movem.l d6-d7/a5-a6,palette+16.w ; 44
        nop
        switch_left
        wait_nops 58
        subq.w  #1,(sp)                 ; 12
        bne.w   .lines\@                ; 12, taken or not
        endm

; plasma_vbl: level 4 interrupt handler, in place of borders_vbl, which explains
; the borders and what this needs.
;
; Changes:  nothing
; Stack:    66 bytes beyond the exception frame
; Memory:   as borders_vbl, and all of the palette
plasma_vbl:
        movem.l d0-d7/a0-a6,-(sp)
        addq.l  #1,_frclock.w
        bsr.w   music_tick              ; always takes the same time
        lea     shift_mode.w,a0
        lea     sync_mode.w,a1
        moveq   #2,d0                   ; high resolution, 50 Hz
        moveq   #0,d1                   ; low resolution, 60 Hz

; Where the waves and the cycle are in this frame. 228 cycles.
        move.l  _frclock.w,d2
        sub.l   effect_started,d2
        movea.l music_next,a2           ; 20
        moveq   #0,d3
        move.b  PLAY_VOLUME_B(a2),d3    ; 12
        add.w   d3,d3                   ; 2 lines per step of the volume
        lea     plasma_wave1,a2         ; 3 lines per frame
        add.w   d2,d3
        add.w   d2,d3
        add.w   d2,d3
        andi.w  #$ff,d3
        add.w   d3,d3
        adda.w  d3,a2
        lea     plasma_wave2,a3         ; 2 lines per frame the other way
        move.w  d2,d3
        neg.w   d3
        add.w   d3,d3
        andi.w  #$ff,d3
        add.w   d3,d3
        adda.w  d3,a3
        movea.l plasma_shades,a4        ; 2 of 128 positions per frame
        move.w  d2,d3
        add.w   d3,d3
        andi.w  #$7f,d3
        lsl.w   #5,d3
        adda.w  d3,a4

; The first line has its side borders closed and no time for a palette before it. It
; gets that of the second. 192 cycles.
        move.w  (a2),d2
        add.w   (a3),d2
        movem.l (a4,d2.w),d2-d7/a5-a6
        movem.l d2-d5,palette.w
        movem.l d6-d7/a5-a6,palette+16.w
        nop

        open_top PLASMA_DELAY

; In the first line. From here it is 276 cycles to the next.
        subq.l  #2,sp                   ; 8, room for a counter
        wait_nops 19
        plasma_fetch
        movem.l d2-d5,palette.w
        nop
        movem.l d6-d7/a5-a6,palette+16.w

        switch_left
        wait_nops 61
        plasma_lines LAST_LINE-FIRST_LINE-1

; Line 262, with the 60 Hz that opens the bottom border instead of colours 8 to 15.
        plasma_fetch
        switch_right
        wait_nops 2
        movem.l d2-d5,palette.w
        switch_stabilise
        wait_nops 4
        move.b  d1,(a1)                 ; cycle 480
        wait_nops 6
; Line 263, with the way back to 50 Hz.
        switch_left
        move.b  d0,(a1)                 ; cycle 20
        wait_nops 62
        plasma_fetch
        switch_right
        wait_nops 2
        movem.l d2-d5,palette.w
        switch_stabilise
        movem.l d6-d7/a5-a6,palette+16.w
        nop

        switch_left
        wait_nops 61
        plasma_lines END_LINE-LAST_LINE-2

        addq.l  #2,sp
.done:  movem.l (sp)+,d0-d7/a0-a6
        rte
