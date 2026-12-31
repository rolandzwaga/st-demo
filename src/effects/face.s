; Effect: the face in the dark, over the whole monitor, all four borders open, 50 pictures a second. A flame goes
; past a demon of stone, and its light with real shadows. Then the eyes open and follow the flame, until it goes out.
;
; The picture stands still. Its pixels belong to groups that get bright and dark together, wherever the flame is: 14 in
; every line, colours 2 to 15. So the light moves because every line gets 14 new colours in every frame. They are not worked out
; beforehand, nor in the vertical blank: each line does it itself, while it is displayed. It has 356 cycles for that,
; and needs 216. There are 57 places of the flame, with a brightness for each group of each line, and two of these are the
; index for a table that gives both colours in one long. There is such a table for each strength of the flame,
; which flickers.
;
; Between two places there are 4 steps: in each one more line out of 4 has gone on to the next place. face_strides knows
; which. Lines with an odd number have the next higher strength, so there are more shades than colours.
;
; Colour 1 is the flame's, and that of the eyes. It is another one in every line, too. Both are drawn while nothing is displayed, always
; in the same time, as the handler then opens the top border.
;
;       cycle   508  open the left border
;                16  the 14 colours of the next line, 216 cycles, and 124 that are free, and 16 for the loop
;               372  open the right border
;               396  colours 0 to 7
;               440  the stabiliser
;               460  colours 8 to 15
;
; Everything follows the place in the tune. What is where in each frame is in a table from tools/graphics/face.ts, which also has
; a model of all of it.
;
; Parameter: which still picture this is: the face in the dark, or one of the two parts of the wall that isn't a wall, where the
;           light stands still and the skin moves (tools/graphics/wall.ts). All have the same layout, and the wall has no flame.
; Memory:   FACE_MEMORY: what was packed, and what is made from it. And face_spare
; Screen:   all borders open, 230 bytes per line after the first
; Interrupt: face_vbl, which takes the CPU until the last line is drawn
; PSG:      not used
; Per frame: nothing outside the interrupt
; Can be ended at any frame. It does not follow the fades: it begins and ends in the dark.
        include "face.i"                ; generated: how long the parts are

FACE_GROUPS     equ     14
FACE_LINES      equ     273             ; colours for so many: the first line has those of the second
FACE_PLACE      equ     FACE_LINES*FACE_GROUPS ; bytes: a word for two groups
FACE_PLACES     equ     2*FACE_LIGHTS-1
FACE_TABLE      equ     FACE_LEVEL*FACE_LEVEL*4 ; the colours for any two brightnesses, a long. The tables of two strengths lie
                                        ; in each other: for each first one FACE_LEVEL longs of the one, then of the other
FACE_FLAME      equ     16              ; lines, and pixels in a line, of the flame
FACE_LINE       equ     230             ; bytes from one line of the screen to the next
FACE_EYE        equ     40              ; bytes for a line of the eyes: 16 of the left one, 24 of the right one

; The effect's memory. First the picture and what is unpacked behind it, in the order of stillParts in still.ts:
face_screen     equ     effect_memory
face_eyes       equ     face_screen+FACE_SCREEN
face_flames     equ     face_eyes+FACE_EYES
face_burns      equ     face_flames+FACE_FLAMES ; a long for each line of the flame: black and colour 1
face_rows       equ     face_burns+FACE_BURNS ; the same for each line of the monitor, without the flame
face_strides    equ     face_rows+FACE_ROWS
face_shades     equ     face_strides+FACE_STRIDES ; for each strength the colours of all brightnesses
face_script     equ     face_shades+FACE_SHADES ; 8 bytes for each frame
face_levels     equ     face_script+FACE_SCRIPT ; for each place, line and two groups what face_tables is to be read with
; There the picture is unpacked before that, column by column, and then the differences between the brightnesses, at the end:
face_columns    equ     face_levels
face_steps      equ     face_levels+(FACE_PLACES-FACE_LIGHTS)*FACE_PLACE
; Then what is made from it. The last line of a handler reads what comes behind the last place, so that has to be even.
face_tables     equ     face_levels+FACE_PLACES*FACE_PLACE+FACE_GROUPS+2
FACE_MEMORY     equ     face_tables+FACE_STRENGTHS*FACE_TABLE-effect_memory
; And what does not fit there, where main.s has room for FACE_SPARE bytes:
face_shifted    equ     face_spare              ; the flame, 0 to 15 pixels further to the right, longs
FACE_SHIFTED    equ     FACE_SHAPES*16*FACE_FLAME*4
face_lit        equ     face_shifted+FACE_SHIFTED ; face_rows with the flame
face_behind     equ     face_lit+FACE_ROWS+4    ; what the flame covers
FACE_SPARE      equ     face_behind+FACE_FLAME*16-face_spare

; In a record of face_script:
FACE_AT         equ     0               ; .b    the place of the flame, for the light
FACE_QUARTER    equ     1               ; .b    and how many quarters further on
FACE_STRONG     equ     2               ; .b    its strength
FACE_LOOK       equ     3               ; .b    the picture of the eyes
FACE_SHAPE      equ     4               ; .b    that of the flame, times 16, and how far it is shifted
FACE_ROW        equ     5               ; .b    its first line, less 1
FACE_WHERE      equ     6               ; .w    and where that is in the picture

effect_face:
        dc.l    face_init
        dc.l    face_nothing
        dc.l    face_nothing
        dc.l    face_vbl
        dc.l    FACE_MEMORY
        dc.l    0                       ; face_init overwrites all of it

; For each of them: what is packed, words and bytes, and the frame of the tune with which it begins.
face_dark:
        dc.l    face_words_there,face_bytes_there
        dc.w    FACE_BEGINS
face_hands:
        dc.l    hands_words_there,hands_bytes_there
        dc.w    HANDS_BEGINS
face_scream:
        dc.l    scream_words_there,scream_bytes_there
        dc.w    SCREAM_BEGINS

; face_init
;
; In:       a5.l  its memory, not cleared; d0.l  one of the three above
; Out:      a0, a1  as the contract says
; Changes:  d0-d7, a2-a4
; Stack:    4 bytes beyond the return address
; Interrupts: safe with them on
; Takes:    52 frames for the face, 42 and 44 for the parts of the wall, measured in Hatari; 28, 19 and 21 of them to unpack
face_init:
        movea.l d0,a3
        movea.l (a3)+,a0
        movea.l (a3)+,a2
        move.w  (a3)+,d0
        addq.w  #1,d0
        add.w   d0,d0
        add.w   d0,d0
        add.w   music_length(pc),d0
        move.w  d0,face_base
        lea     face_columns,a1
        bsr.w   unpack
        lea     face_eyes,a1
        bsr.w   unpack
        lea     face_steps,a1
        bsr.w   unpack

; The picture. A column of words begins in every line.
        lea     face_columns,a0
        lea     face_screen,a1
        moveq   #160/4-1,d7
.top:   move.l  (a0)+,(a1)+
        dbra    d7,.top
        move.l  #FACE_SCREEN-160-2,d5
        moveq   #FACE_COLUMNS-1,d7
.column:
        moveq   #(FACE_SCREEN-160)/FACE_LINE/25-1,d6
.down:
line    set     0
        rept    25
        move.w  (a0)+,line(a1)          ; 16
line    set     line+FACE_LINE
        endr
        lea     line(a1),a1
        dbra    d6,.down
        suba.l  d5,a1
        dbra    d7,.column
        ifne    ((FACE_SCREEN-160)/FACE_LINE)%25
        fail    "face_init: that is not a multiple of 25 lines"
        endc
        lea     face_sums(pc),a0
        bsr.w   unpack_sums

; The disk has every second place, and of its lines what is different from the line above. Each goes to where it belongs.
        lea     face_steps,a0
        lea     face_levels,a1
        moveq   #0,d0
        moveq   #0,d1
        moveq   #0,d2
        moveq   #0,d3
        moveq   #0,d4
        moveq   #0,d5
        moveq   #0,d6
        lea     face_levels+FACE_PLACE,a3
        moveq   #FACE_LIGHTS-1,d7
.lines:
line    set     0
        rept    21
        add.w   (a0)+,d0                ; 8 each
        add.w   (a0)+,d1
        add.w   (a0)+,d2
        add.w   (a0)+,d3
        add.w   (a0)+,d4
        add.w   (a0)+,d5
        add.w   (a0)+,d6
        movem.w d0-d6,line(a1)          ; 40
line    set     line+FACE_GROUPS
        endr
        lea     line(a1),a1
        cmpa.l  a3,a1
        bne.w   .lines
        lea     FACE_PLACE(a1),a1
        lea     2*FACE_PLACE(a3),a3
        dbra    d7,.lines
        moveq   #0,d0                   ; what the last line reads behind the last place has to be even
        moveq   #0,d1
        moveq   #0,d2
        moveq   #0,d3
        movem.l d0-d3,-FACE_PLACE(a1)
        ifne    FACE_LINES%21
        fail    "face_init: that is not a multiple of 21 lines"
        endc

; Those between them are the mean of both neighbours, two groups at a time. Between and below the brightnesses there is a bit that
; is free for the half that is lost.
        move.l  #$1f7c1f7c,d7
        lea     face_levels,a1
        lea     2*FACE_PLACE(a1),a0
        lea     FACE_PLACE(a1),a3
        moveq   #FACE_LIGHTS-1-1,d6
.place: moveq   #FACE_PLACE/(4*20)-1,d5
face_mean macro
        move.l  (a0)+,d0                ; 12
        add.l   (a1)+,d0                ; 16
        lsr.l   #1,d0                   ; 12
        and.l   d7,d0                   ; 8
        move.l  d0,(a3)+                ; 12
        endm
.words: rept    20
        face_mean
        endr
        dbra    d5,.words
        rept    FACE_PLACE%(4*20)/4
        face_mean
        endr
        move.w  (a0)+,d0
        add.w   (a1)+,d0
        lsr.w   #1,d0
        and.w   d7,d0
        move.w  d0,(a3)+
        ifne    FACE_PLACE%4-2
        fail    "face_init: that is not the length of a place"
        endc
        lea     FACE_PLACE(a0),a0
        lea     FACE_PLACE(a1),a1
        lea     FACE_PLACE(a3),a3
        dbra    d6,.place

; The colours of any two brightnesses.
        lea     face_shades,a0
        movea.l #face_tables,a2
        moveq   #FACE_STRENGTHS/2-1,d7
.pair:  movea.l a0,a3                   ; the colours of a strength
        lea     FACE_LEVEL*2(a0),a4     ; and of the next one
        moveq   #FACE_LEVEL-1,d6
.first: movea.l a0,a1
        move.w  (a3)+,d0
        swap    d0
        rept    FACE_LEVEL
        move.w  (a1)+,d0
        move.l  d0,(a2)+
        endr
        move.w  (a4)+,d0
        swap    d0
        rept    FACE_LEVEL
        move.w  (a1)+,d0
        move.l  d0,(a2)+
        endr
        dbra    d6,.first
        movea.l a1,a0
        dbra    d7,.pair

; The flame in all 16 places within 16 pixels.
        lea     face_flames,a0
        movea.l #face_shifted,a2
        moveq   #FACE_SHAPES-1,d7
.shape: moveq   #0,d6
.shift: movea.l a0,a1
        moveq   #FACE_FLAME-1,d5
.line:  move.w  (a1)+,d0
        swap    d0
        clr.w   d0
        lsr.l   d6,d0
        move.l  d0,(a2)+
        dbra    d5,.line
        addq.w  #1,d6
        cmpi.w  #16,d6
        bne.s   .shift
        movea.l a1,a0
        dbra    d7,.shape

        lea     face_rows,a0            ; a2 = face_lit
        move.w  #FACE_ROWS/4-1,d7
.row:   move.l  (a0)+,(a2)+
        dbra    d7,.row
        clr.l   (a2)+
; The first frame puts back what the flame has covered before.
        movea.l #face_screen+FACE_FIRST,a0
        move.l  a0,face_was
        clr.w   face_was_row            ; a2 = face_behind
        moveq   #FACE_FLAME-1,d7
.under: movem.l (a0),d0-d3
        movem.l d0-d3,(a2)
        lea     16(a2),a2
        lea     FACE_LINE(a0),a0
        dbra    d7,.under

        lea     face_screen,a0
        lea     face_rows,a1            ; black
face_nothing:
        rts

FACE_FIRST      equ     160             ; the second line of the screen

face_sums:
        dc.l    face_script+FACE_SCRIPT-2*FACE_SCRIPT_SUMS-8
        dc.w    FACE_SCRIPT_SUMS,8
        dc.l    0

face_was:       ds.l    1               ; where the flame is in the picture
face_stack:     ds.l    1               ; the stack pointer while face_vbl uses it for its own ends
face_was_row:   ds.w    1               ; its first line, times 4
face_base:      ds.w    1               ; what music_at is in its frame 0

; What face_vbl still has to wait for the top border, in turns of 12 cycles.
FACE_DELAY      equ     431

; face_colours: 216 cycles. The colours of the next line, in d2-d7 and a5-a6.
;
; In:       a2 = its brightnesses; a3 = the tables of its strength; a4 = colours 0 and 1; sp = how much further on the
;           brightnesses and the tables of the line after it are
face_colours macro
        movem.w (a2)+,d3-d7/a5-a6       ; 40
        move.l  (a4)+,d2                ; 12
        move.l  (a3,d3.w),d3            ; 20 each
        move.l  (a3,d4.w),d4
        move.l  (a3,d5.w),d5
        move.l  (a3,d6.w),d6
        move.l  (a3,d7.w),d7
        movea.l (a3,a5.w),a5
        movea.l (a3,a6.w),a6
        adda.w  (sp)+,a2                ; 12
        adda.w  (sp)+,a3                ; 12
        endm

; face_line: a line of 512 cycles, from cycle 16 to 16 of the next one, less those for which \1 nops are not enough.
; The switches are those of plasma.s.
face_line macro
        face_colours
        wait_nops \1
        plasma_right
        wait_nops 2
        movem.l d2-d5,palette.w         ; 44
        plasma_left                     ; the stabiliser
        movem.l d6-d7/a5-a6,palette+16.w ; 44
        nop
        plasma_left
        endm

; face_vbl: level 4 interrupt handler, in place of borders_vbl, which explains the borders and what this needs.
;
; Changes:  nothing
; Stack:    64 bytes beyond the exception frame. While the picture is displayed the stack pointer goes through
;           face_strides. Nothing may need a stack then, and nothing does.
; Memory:   as borders_vbl, all of the palette, face_screen where the flame and the eyes are, face_lit, face_behind, face_was,
;           face_was_row
; PAL:      as borders_vbl. Until the top border is opened everything takes the same time in every frame.
; Takes:    until line 308; 512 cycles for every line
face_vbl:
        movem.l d0-d7/a0-a6,-(sp)
        addq.l  #1,_frclock.w
        bsr.w   music_tick

; Which frame it is. Before and behind this part it is the first one, which is black.
        move.w  music_at(pc),d7         ; that is what is played next
        sub.w   face_base(pc),d7
        lsr.w   #2,d7
        wait_nops 2                     ; for a whole number of turns
        move.w  d7,d6
        subi.w  #FACE_FRAMES,d6
        subx.w  d6,d6                   ; -1 if it is one of them, else 0
        and.w   d6,d7
        lsl.w   #3,d7
        movea.l #face_script,a6
        adda.w  d7,a6

; The flame goes.
        movea.l face_was(pc),a1
        lea     face_behind,a0
line    set     0
        rept    FACE_FLAME
        movem.l (a0)+,d0-d3
        movem.l d0-d3,line(a1)
line    set     line+FACE_LINE
        endr
        move.w  face_was_row(pc),d7
        lea     face_rows,a0
        adda.w  d7,a0
        lea     face_lit,a1
        adda.w  d7,a1
        movem.l (a0)+,d0-d6/a2
        movem.l d0-d6/a2,(a1)
        movem.l (a0)+,d0-d6/a2
        movem.l d0-d6/a2,32(a1)

; The eyes. All of their picture, whether it is another one or not.
        moveq   #0,d0
        move.b  FACE_LOOK(a6),d0
        mulu.w  #FACE_EYE_LINES*FACE_EYE,d0
        lea     face_eyes,a0
        adda.w  d0,a0
        lea     face_screen+FACE_EYE_PLACE,a1
line    set     0
        rept    FACE_EYE_LINES
        movem.l (a0)+,d0-d7/a2-a3
        movem.l d0-d3,line(a1)
        movem.l d4-d7/a2-a3,line+FACE_EYE_APART(a1)
line    set     line+FACE_LINE
        endr

; The flame comes: colour 1 where it is, and what was there is kept.
        moveq   #0,d0
        move.w  FACE_WHERE(a6),d0
        movea.l #face_screen,a1
        adda.l  d0,a1
        move.l  a1,face_was
        lea     face_behind,a0
        moveq   #0,d0
        move.b  FACE_SHAPE(a6),d0
        lsl.w   #6,d0
        lea     face_shifted,a2
        adda.w  d0,a2
line    set     0
        rept    FACE_FLAME
        movem.l line(a1),d0-d3
        movem.l d0-d3,line/FACE_LINE*16(a0)
        move.l  (a2)+,d4                ; the first 16 pixels and the next
        move.l  d4,d5
        swap    d5
        move.l  d4,d6
        move.w  d5,d6                   ; the first ones twice, for two planes
        move.l  d5,d7
        move.w  d4,d7                   ; and the next ones
        not.l   d6
        not.l   d7
        and.l   d6,d0
        and.l   d6,d1
        and.l   d7,d2
        and.l   d7,d3
        clr.w   d4                      ; plane 0 only
        clr.w   d5
        or.l    d4,d0
        or.l    d5,d2
        movem.l d0-d3,line(a1)
line    set     line+FACE_LINE
        endr
        moveq   #0,d7
        move.b  FACE_ROW(a6),d7
        add.w   d7,d7
        add.w   d7,d7
        move.w  d7,face_was_row
        lea     face_burns,a0
        lea     face_lit,a1
        adda.w  d7,a1
        movem.l (a0)+,d0-d6/a2
        movem.l d0-d6/a2,(a1)
        movem.l (a0)+,d0-d6/a2
        movem.l d0-d6/a2,32(a1)

; Where the lines get their colours from.
        moveq   #0,d0
        move.b  FACE_AT(a6),d0
        mulu.w  #FACE_PLACE,d0
        movea.l #face_levels,a2
        adda.l  d0,a2
        moveq   #0,d0
        move.b  FACE_STRONG(a6),d0
        lsr.w   #1,d0
        subx.w  d1,d1                   ; -1 if it is odd
        swap    d0
        lsr.l   #3,d0
        movea.l #face_tables,a3
        adda.l  d0,a3
        move.w  d1,d2
        andi.w  #FACE_LEVEL*4,d2
        adda.w  d2,a3
        ifne    FACE_TABLE-4096
        fail    "face_vbl: the tables are not of 4,096 bytes"
        endc
        moveq   #0,d0
        move.b  FACE_QUARTER(a6),d0
        mulu.w  #4*FACE_LINES,d0
        move.l  sp,face_stack
        movea.l #face_strides,sp
        adda.w  d0,sp
        andi.w  #4*4*FACE_LINES,d1      ; the second half is for odd strengths
        adda.w  d1,sp
        lea     face_lit,a4
        lea     shift_mode.w,a0
        lea     sync_mode.w,a1

; The first line has its side borders closed and no time for a palette. It gets that of the second, and both get it now.
        face_colours
        movem.l d2-d5,palette.w
        movem.l d6-d7/a5-a6,palette+16.w
        moveq   #2,d0                   ; 50 Hz, for open_top
        moveq   #0,d1                   ; low resolution, 60 Hz

        open_top FACE_DELAY
        move.w  #LAST_LINE-FIRST_LINE-1,d0
        wait_nops 67                    ; 276 cycles
        plasma_left
        wait_nops 4                     ; as long as subq and bne
.upper: face_line 31
        subq.w  #1,d0                   ; 4
        bne.w   .upper                  ; 12, taken or not

; Line 262, with the 60 Hz that opens the bottom border instead of colours 8 to 15.
        face_colours
        wait_nops 31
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
        move.w  #BLANK_LINE-LAST_LINE-2,d0 ; 8
        face_line 31
        wait_nops 4
.lower: face_line 31
        subq.w  #1,d0
        bne.w   .lower

.done:  movea.l face_stack,sp
        movem.l (sp)+,d0-d7/a0-a6
        rte
