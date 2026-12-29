; Effect: the logo in its seal, over the whole monitor, all four borders open, and below
; it, from edge to edge, a text that waves past, 4 pixels per frame, 50 pictures a second.
; One light runs down over the letters, another one goes up over the seal: 16 new colours in
; every line. The goat's eyes light up on every beat.
;
; The colours of every line are in two tables, one for each light, and in both all lines are
; one after the other. A light moves because it starts at another line. The tables are there
; for each level of a fade.
;
; The text is a picture that is there twice, once 4 pixels further to the left, in
; columns of 8 pixels. movep.l puts one line of a column into all four planes at once,
; so every column can have a height of its own.
;
; Opening the side borders takes three switches in every line, each at its own cycle. The
; text is drawn in between them, a column in 5 lines, all of it always in the same time.
;
;       cycle   508  open the left border
;                16  268 cycles: 5 to 7 lines of a column of the text
;               284  fetch 16 colours
;               372  open the right border
;               396  colours 0 to 7         the right edge of the picture is at 420
;               440  the stabiliser
;               460  colours 8 to 15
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
TITLE_LIGHTS    equ     TITLE_TEXT+TITLE_COLUMNS*TITLE_COLUMN ; the colours of the lines
TITLE_CYCLE     equ     256             ; lines, from here on a light repeats
TITLE_LIGHT     equ     (TITLE_CYCLE+276)*16 ; bytes of one light, for the monitor's lines
TITLE_SHADES    equ     TITLE_LIGHTS+FADE_FULL*2*TITLE_LIGHT ; the 32 degrees of both
TITLE_DEGREES   equ     512             ; words of that for one brightness
TITLE_EYES      equ     TITLE_SHADES+FADE_FULL*TITLE_DEGREES*2
TITLE_GLOW      equ     8
TITLE_MEMORY    equ     TITLE_EYES+FADE_FULL*TITLE_GLOW*2
TITLE_EYES_AT   equ     123             ; the first line of the eyes, and how many there are
TITLE_EYES_LINES equ    5
; Columns of the text that are drawn before the bottom border is opened, and after it.
TITLE_UPPER     equ     45
TITLE_LOWER     equ     TITLE_SHOWN-TITLE_UPPER
; The text's first line, when the wave is at its highest: line 231 of the picture.
TITLE_PLACE     equ     160+230*TITLE_LINE
; How long title_vbl waits before the top border, in turns of 12 cycles. In Hatari, in all
; four wake-up states, one turn less and two more than this work as well.
TITLE_DELAY     equ     TOP_DELAY-407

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
; Takes:    4.3 million cycles, 27 frames, measured in Hatari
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

; The colours of both lights in every brightness, and those of the eyes.
        lea     title_shades,a1
        movea.l a5,a0
        adda.l  #TITLE_SHADES,a0
        move.w  #TITLE_DEGREES,d3
        bsr.w   fade_shades
        lea     title_eyes(pc),a1
        moveq   #TITLE_GLOW,d3          ; behind them, at TITLE_EYES
        bsr.w   fade_shades

; And from them the colours of every line, for each brightness and each light.
        movea.l a5,a0
        adda.l  #TITLE_LIGHTS,a0
        movea.l a5,a1
        adda.l  #TITLE_SHADES,a1
        moveq   #FADE_FULL-1,d3
.level: lea     title_degrees,a3
        moveq   #2-1,d2
.light: move.w  #TITLE_CYCLE-1,d1
.lit:   moveq   #0,d0
        move.b  (a3)+,d0
        lsl.w   #4,d0                   ; 8 words for each degree
        lea     (a1,d0.w),a2
        rept    16/4
        move.l  (a2)+,(a0)+
        endr
        dbra    d1,.lit
        lea     -TITLE_CYCLE*16(a0),a2
        move.w  #(TITLE_LIGHT-TITLE_CYCLE*16)/16-1,d1
.again: rept    16/4
        move.l  (a2)+,(a0)+
        endr
        dbra    d1,.again
        lea     TITLE_DEGREES(a1),a1    ; half of the words, twice as many bytes
        dbra    d2,.light
        dbra    d3,.level

        moveq   #0,d0                   ; for the first two calls of title_vbl
        move.w  #1,fade_level
        bsr.w   title_prepare

        movea.l a5,a0
        lea     loading_colours,a1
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
; Takes:    754 cycles, measured in Hatari. There are some 1,700 for it.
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

; The lights at this brightness: that of the seal goes up by 2 lines per frame, that of the
; letters goes down by 3.
        move.w  fade_level(pc),d1
        subq.w  #1,d1
        move.w  d1,d2
        mulu.w  #2*TITLE_LIGHT,d1
        movea.l a5,a0
        adda.l  #TITLE_LIGHTS,a0
        adda.l  d1,a0
        move.w  d0,d1
        add.w   d1,d1
        andi.w  #TITLE_CYCLE-1,d1
        lsl.w   #4,d1
        lea     (a0,d1.w),a1
        move.l  a1,title_seal
        move.w  d0,d1
        add.w   d1,d1
        add.w   d0,d1
        neg.w   d1
        andi.w  #TITLE_CYCLE-1,d1
        lsl.w   #4,d1
        lea     TITLE_LIGHT(a0),a0
        adda.w  d1,a0
        move.l  a0,title_metal

; The eyes glow by themselves. Nothing else has colour 15, so it is put into the lines where
; they are now, and it does not matter that these are other ones in the next frame.
        moveq   #0,d0
        move.b  music_beat,d0
        cmpi.w  #TITLE_GLOW-1,d0
        bls.s   .glow
        moveq   #TITLE_GLOW-1,d0
.glow:  add.w   d0,d0
        lsl.w   #4,d2                   ; TITLE_GLOW words
        add.w   d2,d0
        movea.l a5,a1
        adda.l  #TITLE_EYES,a1
        move.w  (a1,d0.w),d0
        lea     TITLE_EYES_AT*16+14(a0),a0
        rept    TITLE_EYES_LINES
        move.w  d0,(a0)
        lea     16(a0),a0
        endr
        rts

title_text:     ds.l    1               ; the first column of the text to draw
title_place:    ds.l    1               ; and where to
title_seal:     ds.l    1               ; the colours of the first line: 0 to 7
title_metal:    ds.l    1               ; and 8 to 15
title_stack:    ds.l    1               ; the stack pointer while title_vbl reads the text with it
title_phase:    ds.w    1               ; the first column's place in the wave
title_places:   ds.l    TITLE_SHOWN     ; where each column goes in this frame

title_eyes:
        dc.w    $0770,$0750,$0730,$0710,$0700,$0600,$0500,$0400

; The switches of borders.s, at the same cycles, without a 2 in a register: see plasma.s.
title_left macro
        move.w  a0,(a0)
        nop
        move.w  d1,(a0)
        endm

title_right macro
        move.w  d1,(a1)
        move.w  a1,(a1)
        endm

; title_fetch: 88 cycles. The colours of the next line, in d2-d7 and a5-a6.
title_fetch macro
        movem.l (a2)+,d2-d5
        movem.l (a3)+,d6-d7/a5-a6
        endm

; title_line: 244 cycles, from cycle 284 of a line to 16 of the next one. After it 268 more
; are left, in which d2-d7 and a5-a6 are free.
title_line macro
        title_fetch
        title_right
        wait_nops 2
        movem.l d2-d5,palette.w         ; 44
        title_left                      ; the stabiliser
        movem.l d6-d7/a5-a6,palette+16.w ; 44
        nop
        title_left
        endm

; title_row: \1 into the next line of a column. 24 cycles.
title_row macro
        movep.l \1,title_at(a4)
title_at        set     title_at+TITLE_LINE
        endm

; title_six: 6 lines of a column. 204 cycles.
title_six macro
        movem.l (sp)+,d2-d7             ; 60
        title_row d2
        title_row d3
        title_row d4
        title_row d5
        title_row d6
        title_row d7
        endm

; title_seven: 7 lines. 240 cycles.
title_seven macro
        title_six
        move.l  (sp)+,d2                ; 12
        title_row d2
        endm

; title_column: draw a column, 32 lines, and clear 2 above and 2 below it, which is as far as
; the wave takes it in 2 frames. Takes 5 lines of the monitor. d0.w: 4 times its number;
; goes on from \1 as long as that is less than \2.
title_column macro
        title_line
        lea     title_places,a5         ; 12
        movea.l (a5,d0.w),a4            ; 20
        addq.w  #4,d0                   ; 4
        moveq   #0,d4                   ; 4
        movep.l d4,-2*TITLE_LINE(a4)    ; 24
        movep.l d4,-TITLE_LINE(a4)      ; 24
title_at        set     0
        movem.l (sp)+,d2-d6             ; 52
        title_row d2
        title_row d3
        title_row d4
        title_row d5
        title_row d6
        wait_nops 2

        title_line
        title_seven
        wait_nops 7

        title_line
        title_seven
        wait_nops 7

        title_line
        title_seven
        moveq   #0,d4
        movep.l d4,33*TITLE_LINE(a4)

        title_line
        title_six
        moveq   #0,d4
        movep.l d4,32*TITLE_LINE(a4)
        wait_nops 4
        cmpi.w  #4*\2,d0                ; 8
        bne.w   \1                      ; 12, taken or not
        endm

; title_vbl: level 4 interrupt handler, in place of borders_vbl, which explains the
; borders and what this needs.
;
; Changes:  nothing
; Stack:    66 bytes beyond the exception frame. While the text is drawn, the stack pointer goes
;           through the text. Nothing may need a stack then, and nothing does.
; Memory:   as borders_vbl, all of the palette, title_places, and the screen that is not shown
; PAL:      as borders_vbl. It draws while lines 35 to 298 are displayed.
; Takes:    until line 308; 512 cycles for every line, whatever is drawn
title_vbl:
        movem.l d0-d7/a0-a6,-(sp)
        addq.l  #1,_frclock.w
        bsr.w   music_tick              ; always takes the same time

; Where each column of the text goes. 88 cycles for each.
        movea.l title_place(pc),a0
        lea     title_wave,a1
        lea     title_places,a2
        move.w  title_phase(pc),d2
        add.w   d2,d2
        moveq   #1,d3                   ; from an even column to the next, then 7
        moveq   #TITLE_SHOWN-1,d0
.place: andi.w  #$1fe,d2
        move.w  (a1,d2.w),d1
        lea     (a0,d1.w),a3
        move.l  a3,(a2)+
        adda.w  d3,a0
        eori.w  #1^7,d3
        addi.w  #6*2,d2
        dbra    d0,.place

        lea     shift_mode.w,a0
        lea     sync_mode.w,a1
        moveq   #2,d0                   ; 50 Hz, for open_top
        moveq   #0,d1                   ; low resolution, 60 Hz
        movea.l title_seal(pc),a2
        movea.l title_metal(pc),a3
        move.l  sp,title_stack

; The first line has its side borders closed and no time for colours before it. It gets
; those of the second.
        movem.l (a2),d2-d5
        movem.l (a3),d6-d7/a5-a6
        movem.l d2-d5,palette.w
        movem.l d6-d7/a5-a6,palette+16.w

        open_top TITLE_DELAY

; In the first line. From here it is 276 cycles to the next.
        movea.l title_text,sp           ; 20
        wait_nops 19
        title_fetch
        movem.l d2-d5,palette.w
        nop
        movem.l d6-d7/a5-a6,palette+16.w

        title_left
        moveq   #0,d0                   ; the first column
        wait_nops 66
.upper: title_column .upper,TITLE_UPPER
        rept    LAST_LINE-FIRST_LINE-1-5*TITLE_UPPER
        title_line
        wait_nops 67
        endr

; Line 262, with the 60 Hz that opens the bottom border instead of colours 8 to 15.
        title_fetch
        title_right
        wait_nops 2
        movem.l d2-d5,palette.w
        title_left
        wait_nops 4
        move.w  d1,(a1)                 ; cycle 480
        wait_nops 6
; Line 263, with the way back to 50 Hz.
        title_left
        move.w  a1,(a1)                 ; cycle 20
        wait_nops 65
.lower: title_column .lower,TITLE_SHOWN

; Not the last two lines that are displayed: they are in the vertical blank, and
; title_frame needs the time.
        title_line
        move.w  #BLANK_LINE-LAST_LINE-2-5*TITLE_LOWER,d0   ; 8
        wait_nops 65
.idle:  title_line
        wait_nops 63
        subq.w  #1,d0                   ; 4
        bne.w   .idle                   ; 12, taken or not

.done:  movea.l title_stack,sp
        movem.l (sp)+,d0-d7/a0-a6
        rte
