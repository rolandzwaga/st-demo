; Effect: the logo in its seal, over the whole monitor, all four borders open, and below
; it, from edge to edge, a text that waves past, 4 pixels per frame, 50 pictures a second.
; The goat's eyes light up on every beat.
;
; The text is a picture that is there twice, once 4 pixels further to the left, in
; columns of 8 pixels. movep.l puts one line of a column into all four planes at once,
; so every column can have a height of its own.
;
; Opening the side borders takes three switches in every line, each at its own cycle. The
; text is drawn in between them, a column in 4 lines, all of it always in the same time.
;
; Parameter: not used
; Memory:   TITLE_MEMORY: two screens, the two pictures of the text, the colours
; Screen:   all borders open, 230 bytes per line after the first
; Interrupt: title_vbl, which takes the CPU until the last line is drawn
; PSG:      not used; follows music_beat
; Per frame: next to nothing outside the interrupt
; Can be ended at any frame. The text is over after TITLE_LAST*2 frames, and stays away.
TITLE_LINE      equ     230
TITLE_SCREEN    equ     249*256         ; the text's wave reaches beyond the last line
TITLE_COLUMN    equ     32*4            ; bytes
TITLE_COLUMNS   equ     (title_order_end-title_order)/2
TITLE_SHOWN     equ     52              ; columns on the screen
TITLE_LAST      equ     TITLE_COLUMNS-TITLE_SHOWN-1 ; first column on the screen, at most
TITLE_STRIP     equ     2*TITLE_SCREEN  ; the text
TITLE_TEXT      equ     TITLE_STRIP+TITLE_COLUMNS*TITLE_COLUMN ; and once more
TITLE_SHADES    equ     TITLE_TEXT+TITLE_COLUMNS*TITLE_COLUMN
TITLE_EYES      equ     TITLE_SHADES+FADE_FULL*32
TITLE_GLOW      equ     8
TITLE_MEMORY    equ     TITLE_EYES+FADE_FULL*TITLE_GLOW*2
; The text's first line, when the wave is at its highest: line 231 of the picture.
TITLE_PLACE     equ     160+230*TITLE_LINE
; How long title_vbl waits before the top border, in turns of 12 cycles. In Hatari, in all
; four wake-up states, one turn more and two fewer than this work as well.
TITLE_DELAY     equ     TOP_DELAY-16

effect_title:
        dc.l    title_init
        dc.l    title_frame
        dc.l    title_nothing
        dc.l    title_vbl
        dc.l    TITLE_MEMORY

; title_init
;
; In:       a5.l  its memory, cleared
; Out:      a0, a1  as the contract says
; Changes:  d0-d5, a2-a4
; Stack:    12 bytes beyond the return address
; Takes:    3.0 million cycles, 20 frames, measured in Hatari
title_init:
; The middle of the picture is the loading screen, but for some words near its edge. The
; rest has a file of its own.
        lea     title_border,a0
        lea     loading_picture,a1
        movea.l a5,a2
        move.w  #(160+28*TITLE_LINE)/4-1,d0
.top:   move.l  (a0)+,(a2)+
        dbra    d0,.top
        move.w  #200-1,d1
.line:  rept    24/4
        move.l  (a0)+,(a2)+
        endr
        moveq   #160/16-1,d0
.logo:  rept    4
        move.l  (a1)+,(a2)+
        endr
        dbra    d0,.logo
        rept    44/4
        move.l  (a0)+,(a2)+
        endr
        move.w  (a0)+,(a2)+
        dbra    d1,.line

        lea     title_changes,a0
        movea.l a5,a2
        move.w  #(title_changes_end-title_changes)/4-1,d1
.change: adda.w (a0)+,a2
        move.w  (a0)+,(a2)
        dbra    d1,.change

        movea.l a5,a0                   ; and all of it once more
        movea.l a5,a2
        adda.l  #TITLE_SCREEN,a2
        move.w  #(160+228*TITLE_LINE)/8-1,d0
.copy:  move.l  (a0)+,(a2)+
        move.l  (a0)+,(a2)+
        dbra    d0,.copy

; The text, column by column.
        lea     title_order,a0
        movea.l a5,a2
        adda.l  #TITLE_STRIP,a2
        move.w  #TITLE_COLUMNS-1,d1
.column: moveq  #0,d0
        move.w  (a0)+,d0
        lsl.l   #7,d0                   ; times TITLE_COLUMN
        lea     title_columns,a1
        adda.l  d0,a1
        rept    TITLE_COLUMN/4
        move.l  (a1)+,(a2)+
        endr
        dbra    d1,.column

; And once more, 4 pixels to the left. a2 is there already.
        movea.l a5,a0
        adda.l  #TITLE_STRIP,a0
        lea     TITLE_COLUMN(a0),a1
        move.l  #$f0f0f0f0,d2
        move.l  #$0f0f0f0f,d3
        move.w  #(TITLE_COLUMNS-1)*TITLE_COLUMN/4-1,d1
.shift: move.l  (a0)+,d0
        lsl.l   #4,d0
        and.l   d2,d0
        move.l  (a1)+,d4
        lsr.l   #4,d4
        and.l   d3,d4
        or.l    d4,d0
        move.l  d0,(a2)+
        dbra    d1,.shift

; Its colours in every brightness, and those of the eyes.
        lea     loading_colours,a1
        movea.l a5,a0
        adda.l  #TITLE_SHADES,a0
        moveq   #PALETTE_COLOURS,d3
        bsr.w   fade_shades
        lea     title_eyes(pc),a1
        moveq   #TITLE_GLOW,d3          ; behind them, at TITLE_EYES
        bsr.w   fade_shades

        moveq   #0,d0                   ; for the first two calls of title_vbl
        move.w  #1,fade_level
        bsr.w   title_prepare

        movea.l a5,a0
        movea.l title_shade(pc),a1
title_nothing:
        rts

; title_frame: have the picture shown that title_vbl has just drawn, and tell it what to
; draw in the next frame.
;
; In:       a5.l  its memory; d0.l  frame
; Changes:  d0-d2, a0-a1
; Stack:    4 bytes beyond the return address
; Memory:   the video base address; the variables of title_vbl
; Interrupts: safe with them on. Has to be done before the next one: see borders.s
; Takes:    548 cycles, measured in Hatari. There are some 1,700 for it.
title_frame:
        move.w  d0,d2
        movea.l a5,a0
        btst    #0,d0
        beq.s   .shown
        adda.l  #TITLE_SCREEN,a0
.shown: bsr.w   screen_address
        move.w  d2,d0
        ; fall through

; title_prepare: the variables of title_vbl for the frame after d0.w.
title_prepare:
        addq.w  #1,d0
        move.w  d0,d1                   ; where in the wave the first column is
        add.w   d1,d1
        add.w   d1,d1
        add.w   d0,d1
        move.w  d1,title_phase

        movea.l a5,a1                   ; even: the first screen, and the text as it is
        movea.l a5,a0
        adda.l  #TITLE_STRIP,a0
        btst    #0,d0
        beq.s   .even
        adda.l  #TITLE_SCREEN,a1        ; odd: the second one, and 4 pixels further on
        movea.l a5,a0
        adda.l  #TITLE_TEXT,a0
.even:  adda.l  #TITLE_PLACE,a1
        move.l  a1,title_place
        moveq   #0,d1                   ; 4 pixels per frame: the first column
        move.w  d0,d1
        lsr.w   #1,d1
        cmpi.w  #TITLE_LAST,d1
        bls.s   .there
        move.w  #TITLE_LAST,d1
.there: lsl.l   #7,d1                   ; times TITLE_COLUMN
        adda.l  d1,a0
        move.l  a0,title_text

        moveq   #0,d0
        move.b  music_beat,d0
        cmpi.w  #TITLE_GLOW-1,d0
        bls.s   .glow
        moveq   #TITLE_GLOW-1,d0
.glow:  add.w   d0,d0
        move.w  fade_level(pc),d1
        subq.w  #1,d1
        lsl.w   #4,d1                   ; TITLE_GLOW words
        add.w   d1,d0
        movea.l a5,a0
        adda.l  #TITLE_EYES,a0
        move.w  (a0,d0.w),title_eye
        add.w   d1,d1                   ; 16 words
        lea     TITLE_SHADES-TITLE_EYES(a0),a0
        adda.w  d1,a0
        move.l  a0,title_shade
        rts

title_shade:    ds.l    1               ; the palette
title_text:     ds.l    1               ; the first column of the text to draw
title_place:    ds.l    1               ; and where to
title_phase:    ds.w    1               ; its place in the wave
title_eye:      ds.w    1               ; colour 15

title_eyes:
        dc.w    $0770,$0750,$0730,$0710,$0700,$0600,$0500,$0400

; title_rows: \1 lines of a column. 36 cycles each.
title_rows macro
        rept    \1
        move.l  (a2)+,d2
        movep.l d2,title_line(a4)
title_line      set     title_line+TITLE_LINE
        endr
        endm

; title_vbl: level 4 interrupt handler, in place of borders_vbl, which explains the
; borders and what this needs.
;
; Changes:  nothing
; Stack:    64 bytes beyond the exception frame
; Memory:   as borders_vbl, all of the palette, and the screen that is not shown
; PAL:      as borders_vbl. It draws while lines 35 to 242 are displayed.
; Takes:    until line 308; 512 cycles for every line, whatever is drawn
title_vbl:
        movem.l d0-d7/a0-a6,-(sp)
        addq.l  #1,_frclock.w
        bsr.w   music_tick              ; always takes the same time
        movea.l title_shade(pc),a2
        movem.l (a2),d0-d7
        movem.l d0-d7,palette.w
        move.w  title_eye(pc),palette+30.w
        lea     shift_mode.w,a0
        lea     sync_mode.w,a1
        moveq   #2,d0                   ; high resolution, 50 Hz
        moveq   #0,d1                   ; low resolution, 60 Hz

        open_top TITLE_DELAY

        movea.l title_text,a2           ; 20
        movea.l title_place,a5          ; 20
        move.w  title_phase,d6          ; 16
        lea     title_wave,a3           ; 12
        moveq   #1,d5                   ; 4, from an even column to the next, then 7
        moveq   #0,d4                   ; 4
        move.w  #TITLE_SHOWN,d7         ; 8
        wait_nops SYNC_NOPS+2-21

; A column. Lines 35 to 242.
.column:
        switch_left
        andi.w  #$ff,d6                 ; 8
        move.w  d6,d2                   ; 4
        add.w   d2,d2                   ; 4
        move.w  (a3,d2.w),d2            ; 16
        lea     (a5,d2.w),a4            ; 16: both of its pauses are rounded up
        movep.l d4,-2*TITLE_LINE(a4)    ; 24, what is left of the one before
        movep.l d4,-TITLE_LINE(a4)      ; 24
title_line      set     0
        title_rows 7
        wait_nops 2
        switch_right
        wait_nops 13
        switch_stabilise
        wait_nops 12

        switch_left
        title_rows 9
        adda.w  d5,a5                   ; 8
        eori.w  #1^7,d5                 ; 8
        addq.w  #6,d6                   ; 4
        wait_nops 3
        switch_right
        wait_nops 13
        switch_stabilise
        wait_nops 12

        switch_left
        title_rows 9
        wait_nops 8
        switch_right
        wait_nops 13
        switch_stabilise
        wait_nops 12

        switch_left
        title_rows 7
        movep.l d4,32*TITLE_LINE(a4)
        movep.l d4,33*TITLE_LINE(a4)
        wait_nops 14
        switch_right
        wait_nops 13
        switch_stabilise
        wait_nops 8
        subq.w  #1,d7
        bne.w   .column

        line_setting_d7 LAST_LINE-FIRST_LINE-1-4*TITLE_SHOWN-1
        lines_idle
; Not the last two lines that are displayed: they are in the vertical blank, and
; title_frame needs the time.
        open_bottom BLANK_LINE-LAST_LINE-2
        lines_idle

.done:  movem.l (sp)+,d0-d7/a0-a6
        rte
