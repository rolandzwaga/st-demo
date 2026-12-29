; Effect: a plasma over the whole monitor, all four borders open, 50 pictures a
; second, with 14 new colours in every line. The wobble of the bass pushes the waves. A text
; goes by as a shadow that falls on it.
;
; The picture stands still. A pixel of it is a step in a cycle of colours, and every
; line gets the 7 colours of its own place in that cycle: the sum of two waves that
; move against each other, and of the time. So nothing has to be drawn. What it takes
; is to write all of the palette, with a black 0 for the border, in the horizontal
; blank, where two of the three border switches are as well.
;
; The picture is in planes 0 to 2. Plane 3 is the shadow: colours 9 to 15 are 1 to 7, but
; darker. So the text is only one plane, and whatever is below it shines through. All of it is
; written again in every frame, half a line of it in each line, and always before the line it is
; for is displayed. So one screen is enough. Each of its lines can begin at any pixel:
; the text is there 16 times, each time one pixel further to the left.
;
;
;       cycle   508  open the left border
;                16  256 cycles: 13 words of the text, 236, and 16 for the loop
;               272  add up the waves, fetch 16 colours
;               372  open the right border
;               396  colours 0 to 7         the right edge of the picture is at 420
;               440  the stabiliser
;               460  colours 8 to 15
;
; Parameter: not used
; Memory:   PLASMA_MEMORY: its colours at the 6 darker levels of a fade, 15 copies of the
;           text, and where each half of a line of the text comes from and goes to
; Screen:   all borders open, 230 bytes per line after the first
; Interrupt: plasma_vbl, which takes the CPU until the last line is drawn
; PSG:      not used; follows the volume of voice B, the wobble
; Per frame: next to nothing outside the interrupt
; Can be ended at any frame.
PLASMA_COLOURS  equ     plasma_colours_end-plasma_colours ; bytes
PLASMA_CYCLE    equ     128*PALETTE_COLOURS*2 ; from here on they repeat
; From tools/graphics/shadow.ts:
PLASMA_ROWS     equ     68              ; lines of the text
PLASMA_STRIDE   equ     (plasma_text_end-plasma_text-56)/PLASMA_ROWS&~1
PLASMA_LAST     equ     PLASMA_STRIDE*8 ; pixels until all of it has gone by
PLASMA_SPEED    equ     3               ; pixels per frame
PLASMA_TOP      equ     103             ; its first line in the picture, and plane 3:
PLASMA_PLACE    equ     plasma_screen+160+(PLASMA_TOP-1)*230+6
PLASMA_TEXT     equ     plasma_text_end-plasma_text ; bytes
; The effect's memory:
PLASMA_LIST     equ     (FADE_FULL-1)*PLASMA_COLOURS
PLASMA_COPIES   equ     PLASMA_LIST+PLASMA_ROWS*2*8
PLASMA_MEMORY   equ     PLASMA_COPIES+15*PLASMA_TEXT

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
; Changes:  d0-d7, a2-a4
; Stack:    4 bytes beyond the return address
; Takes:    4.2 million cycles, 26 frames, measured in Hatari
plasma_init:
        move.l  a5,plasma_shades        ; the darkest first
        movea.l a5,a0
        moveq   #1,d3
.level: move.w  d3,d0
        bsr.w   fade_table_of
        lea     plasma_colours,a1
        move.w  #PLASMA_CYCLE/2-1,d2
        bsr.w   fade_words
        lea     -PLASMA_CYCLE(a0),a1    ; the rest is as the beginning
        move.w  #(PLASMA_COLOURS-PLASMA_CYCLE)/4-1,d2
.again: move.l  (a1)+,(a0)+
        dbra    d2,.again
        addq.w  #1,d3
        cmpi.w  #FADE_FULL,d3
        bne.s   .level

; The copies of the text, each from the one before it, from the end to the beginning.
        lea     plasma_banks,a3
        lea     plasma_text,a4
        move.l  a4,(a3)+
        movea.l a5,a2
        adda.l  #PLASMA_COPIES,a2
.copy:  lea     PLASMA_TEXT(a4),a0
        lea     PLASMA_TEXT(a2),a1
        moveq   #0,d0
        add.l   d0,d0                   ; clears X
.shift: lea     -32(a0),a0
        movem.l (a0),d0-d7
        addx.l  d7,d7
        addx.l  d6,d6
        addx.l  d5,d5
        addx.l  d4,d4
        addx.l  d3,d3
        addx.l  d2,d2
        addx.l  d1,d1
        addx.l  d0,d0
        movem.l d0-d7,-(a1)
        cmpa.l  a4,a0                   ; leaves X alone
        bne.s   .shift
        move.l  a2,(a3)+
        movea.l a2,a4
        lea     PLASMA_TEXT(a2),a2
        cmpa.l  #plasma_banks_end,a3
        bne.s   .copy

; Where the halves of its lines go to.
        movea.l a5,a0
        adda.l  #PLASMA_LIST,a0
        move.l  a0,plasma_list
        move.l  #PLASMA_PLACE,d0
        moveq   #PLASMA_ROWS-1,d1
.place: addq.l  #4,a0
        move.l  d0,(a0)+
        addq.l  #4,a0
        addi.l  #13*8,d0
        move.l  d0,(a0)+
        addi.l  #230-13*8,d0
        dbra    d1,.place
        clr.w   plasma_moved

        lea     plasma_screen,a0
        lea     plasma_colours,a1
plasma_nothing:
        rts

; plasma_frame: the brightness of the next picture, and how far the text has moved in it.
;
; In:       a5.l  its memory; d0.l  frame
; Changes:  d0-d1, a5
; Stack:    none beyond the return address
; Interrupts: safe with them on. Has to be done before the next one: see borders.s
plasma_frame:
        addq.w  #1,d0
        mulu.w  #PLASMA_SPEED,d0
        cmpi.l  #PLASMA_LAST,d0
        bls.s   .there
        move.w  #PLASMA_LAST,d0
.there: move.w  d0,plasma_moved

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
plasma_banks:   ds.l    16              ; the text, 0 to 15 pixels further to the left
plasma_banks_end:
plasma_list:    ds.l    1               ; for each half of a line: from where, and to where
plasma_stack:   ds.l    1               ; the stack pointer while plasma_vbl uses it for the list
plasma_moved:   ds.w    1               ; the first pixel of the text that is seen

; How long plasma_vbl waits before the top border, in turns of 12 cycles.
PLASMA_DELAY    equ     TOP_DELAY-861

; The switches of borders.s, at the same cycles, but with no 2 in a register: the addresses in
; a0 and a1 have the right bits (docs/borders.md). So d0 is free to count the lines.
plasma_left macro
        move.w  a0,(a0)
        nop
        move.w  d1,(a0)
        endm

plasma_right macro
        move.w  d1,(a1)
        move.w  a1,(a1)
        endm

; plasma_fetch: 100 cycles. The colours of the next line, in d2-d7 and a5-a6.
plasma_fetch macro
        move.w  (a2)+,d2
        add.w   (a3)+,d2
        movem.l (a4,d2.w),d2-d7/a5-a6
        endm

; plasma_line: 256 cycles, from cycle 272 of a line to 16 of the next one. After it 256 more
; are left, in which d2-d7 and a5-a6 are free.
plasma_line macro
        plasma_fetch
        plasma_right
        wait_nops 2
        movem.l d2-d5,palette.w         ; 44
        plasma_left                     ; the stabiliser
        movem.l d6-d7/a5-a6,palette+16.w ; 44
        nop
        plasma_left
        endm

; plasma_vbl: level 4 interrupt handler, in place of borders_vbl, which explains
; the borders and what this needs.
;
; Changes:  nothing
; Stack:    66 bytes beyond the exception frame. While the text is drawn, the stack pointer
;           goes through plasma_list. Nothing may need a stack then, and nothing does.
; Memory:   as borders_vbl, all of the palette, plasma_list, and plane 3 of plasma_screen
; PAL:      as borders_vbl. It draws the text while lines 35 to 170 are displayed. The text is
;           in lines 137 to 204, so each line of it is there before it is displayed.
; Takes:    until line 310; 512 cycles for every line
plasma_vbl:
        movem.l d0-d7/a0-a6,-(sp)
        addq.l  #1,_frclock.w
        bsr.w   music_tick              ; always takes the same time

; Where the waves are in this frame.
        move.l  _frclock.w,d6
        sub.l   effect_started,d6
        movea.l music_next,a2
        moveq   #0,d7
        move.b  PLAY_VOLUME_B(a2),d7
        add.w   d7,d7                   ; 2 lines per step of the volume
        add.w   d6,d7                   ; 3 lines per frame
        add.w   d6,d7
        add.w   d6,d7
        andi.w  #$ff,d7
        add.w   d7,d7

; Where each line of the text begins. It bends with the first wave. 148 cycles for each.
        lea     plasma_bend,a0
        adda.w  d7,a0
        lea     plasma_banks,a1
        movea.l plasma_list,a3
        move.w  plasma_moved,d1
        moveq   #0,d4                   ; from the first line of the text to this one
        move.w  #PLASMA_STRIDE,d5
        moveq   #PLASMA_ROWS-1,d0
.row:   move.w  (a0)+,d2
        add.w   d1,d2                   ; the first pixel
        moveq   #15,d3
        and.w   d2,d3
        add.w   d3,d3
        add.w   d3,d3
        movea.l (a1,d3.w),a2
        lsr.w   #4,d2
        add.w   d2,d2                   ; and the bytes to its word
        adda.w  d2,a2
        adda.l  d4,a2
        add.w   d5,d4
        move.l  a2,(a3)
        lea     13*2(a2),a2
        move.l  a2,8(a3)
        lea     16(a3),a3
        dbra    d0,.row

        lea     shift_mode.w,a0
        lea     sync_mode.w,a1
        moveq   #2,d0                   ; 50 Hz, for open_top
        moveq   #0,d1                   ; low resolution, 60 Hz
        lea     plasma_wave1,a2
        adda.w  d7,a2
        lea     plasma_wave2,a3         ; 2 lines per frame the other way
        move.w  d6,d3
        neg.w   d3
        add.w   d3,d3
        andi.w  #$ff,d3
        add.w   d3,d3
        adda.w  d3,a3
        movea.l plasma_shades,a4        ; 2 of 128 positions per frame
        move.w  d6,d3
        add.w   d3,d3
        andi.w  #$7f,d3
        lsl.w   #5,d3
        adda.w  d3,a4
        move.l  sp,plasma_stack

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
        movea.l plasma_list,sp          ; 20
        wait_nops 16
        plasma_fetch
        movem.l d2-d5,palette.w
        nop
        movem.l d6-d7/a5-a6,palette+16.w

        plasma_left
        move.w  #PLASMA_ROWS*2,d0       ; 8
        wait_nops 62
.text:  plasma_line
        movem.l (sp)+,a5-a6             ; 28
plasma_at       set     0
        rept    13
        move.w  (a5)+,plasma_at(a6)     ; 16
plasma_at       set     plasma_at+8
        endr
        nop
        subq.w  #1,d0                   ; 4
        bne.w   .text                   ; 12, taken or not

        plasma_line
        move.w  #LAST_LINE-FIRST_LINE-1-PLASMA_ROWS*2-1,d0
        wait_nops 62
.upper: plasma_line
        wait_nops 60
        subq.w  #1,d0
        bne.w   .upper

; Line 262, with the 60 Hz that opens the bottom border instead of colours 8 to 15.
        plasma_fetch
        plasma_right
        wait_nops 2
        movem.l d2-d5,palette.w
        plasma_left
        wait_nops 4
        move.w  d1,(a1)                 ; cycle 480
        wait_nops 6
; Line 263, with the way back to 50 Hz.
        plasma_left
        move.w  a1,(a1)                 ; cycle 20
        wait_nops 62
        plasma_line
        move.w  #END_LINE-LAST_LINE-2,d0
        wait_nops 62
.lower: plasma_line
        wait_nops 60
        subq.w  #1,d0
        bne.w   .lower

        movea.l plasma_stack,sp
.done:  movem.l (sp)+,d0-d7/a0-a6
        rte
