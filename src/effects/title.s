; Effect: the logo in its seal, over the whole monitor, all four borders open, and below
; it, from edge to edge, a text that waves past, 4 pixels per frame, 50 pictures a second.
; One light runs down over the letters, another one goes up over the seal: 16 new colours in
; every line. The goat's eyes light up on every beat.
;
; At first there is only the seal, and the letters are beamed onto it, two lines of one at a
; time (tools/graphics/beam.ts). A pair of lines is on its way for BEAM_FLIGHT frames. As long, a ghost
; of the lower one sways in plane 2, so it is violet and white like the light of the seal. Then
; both are there in all planes. All this is done in the time before the first line, always in the
; same number of cycles: before the first pair and after the last one there are some that are
; empty.
;
; The colours of every line are in two tables, one for each light, and in both all lines are
; one after the other. A light moves because it starts at another line. The tables are there
; for each level of a fade.
;
; The text is a picture in columns of 8 pixels, and there are other columns for the same text 4
; pixels further to the left. Many columns are alike, so each is there once, and a list says which
; one comes where. movep.l puts one line of a column into all four planes at once, so every
; column can have a height of its own.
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
; Memory:   TITLE_MEMORY: two screens, the columns of the text, the colours, the letters. Most of the
;           data is packed until then
; Screen:   all borders open, 230 bytes per line after the first
; Interrupt: title_vbl, which takes the CPU until the last line is drawn
; PSG:      not used; follows music_beat
; Per frame: next to nothing outside the interrupt
; Can be ended at any frame. The text stops after TITLE_LAST*2 frames, which is more than it is given.
TITLE_LINE      equ     230
TITLE_SCREEN    equ     249*256         ; the text's wave reaches beyond the last line
TITLE_COLUMN    equ     32*4            ; bytes
; Generated: how long the parts of title_words are; and how many columns the text has (TITLE_COLUMNS), how
; many of them are different (TITLE_DIFFERENT), and how many shifted ones (TITLE_PAIRED).
        include "title.i"
TITLE_SHOWN     equ     52              ; columns on the screen
TITLE_LAST      equ     TITLE_COLUMNS-TITLE_SHOWN-1 ; first column on the screen, at most
TITLE_LIGHTS    equ     2*TITLE_SCREEN  ; the colours of the lines
TITLE_CYCLE     equ     256             ; lines, from here on a light repeats
TITLE_LIGHT     equ     (TITLE_CYCLE+276)*16 ; bytes of one light, for the monitor's lines
; What title_init unpacks, in the order of tools/build/build.ts. The first part is only needed until
; the colours of the lines are made, and those are written over it.
TITLE_BEFORE    equ     TITLE_BORDER+TITLE_CHANGES+TITLE_HIDDEN+TITLE_BITS+4*TITLE_COLUMNS+TITLE_LIT
title_unpacked  equ     title_columns-TITLE_BEFORE ; the picture around the loading screen
; Words unlike the loading screen: all distances, then all values.
title_changes   equ     title_unpacked+TITLE_BORDER
title_hidden    equ     title_changes+TITLE_CHANGES ; what the letters hide, without the words that are 0
title_hidden_bits equ   title_hidden+TITLE_HIDDEN ; and which ones are not
title_order     equ     title_hidden_bits+TITLE_BITS ; for every 8 pixels of the text the number of a column
title_order_left equ    title_order+2*TITLE_COLUMNS ; and that of a shifted one
title_shades    equ     title_order_left+2*TITLE_COLUMNS ; both lights: 8 colours for each of 32 degrees
; And this stays:
title_columns   equ     effect_memory+TITLE_LIGHTS+FADE_FULL*2*TITLE_LIGHT ; the different columns
title_degrees   equ     title_columns+TITLE_DIFFERENT*TITLE_COLUMN ; the degree of each of 256 lines, twice
title_sway      equ     title_degrees+2*TITLE_CYCLE ; how far a ghost sways, 16 times twice 64 bytes
title_wave      equ     title_sway+TITLE_SWAY ; 256 words, 0 to 12 lines
; Then what title_init makes:
title_shifted   equ     title_wave+512  ; the different shifted columns
title_strips    equ     title_shifted+TITLE_PAIRED*TITLE_COLUMN ; the text: the place of each column, for both
TITLE_SHADES    equ     title_strips+2*4*TITLE_COLUMNS-effect_memory ; the 32 degrees of both lights
TITLE_DEGREES   equ     512             ; words of that for one brightness
TITLE_EYES      equ     TITLE_SHADES+FADE_FULL*TITLE_DEGREES*2
TITLE_GLOW      equ     8
TITLE_LETTERS   equ     TITLE_EYES+FADE_FULL*TITLE_GLOW*2 ; what changes when a line of a letter lands
TITLE_COPY      equ     TITLE_LETTERS+(BEAM_LINES+2)*BEAM_LINE ; plane 2 of the logo as far as it is there
TITLE_PAIRS     equ     TITLE_COPY+200*BEAM_COPY ; the pairs of lines, in the order in which they set out
TITLE_MEMORY    equ     (TITLE_PAIRS+(BEAM_BEFORE+BEAM_PAIRS+BEAM_AFTER)*BEAM_PAIR+3)&-4
TITLE_EYES_AT   equ     123             ; the first line of the eyes, and how many there are
TITLE_EYES_LINES equ    5
; The beam. The numbers have to be those of tools/graphics/beam.ts.
BEAM_START      equ     25              ; the frame in which the first pair sets out
BEAM_FLIGHT     equ     16              ; frames
BEAM_PAIRS      equ     505
BEAM_LINES      equ     2*BEAM_PAIRS
BEAM_LINE       equ     4*8             ; bytes of a line of a letter: four words of all planes
BEAM_COPY       equ     40              ; bytes of a line of plane 2
BEAM_BEFORE     equ     BEAM_FLIGHT+1   ; empty pairs before the first one
BEAM_AFTER      equ     BEAM_FLIGHT+2   ; and after the last: as many as are looked at in a frame
BEAM_STEPS      equ     BEAM_BEFORE+BEAM_PAIRS
BEAM_WAVE       equ     64              ; places in the wave of the ghosts
; A pair of lines:
BEAM_GHOST      equ     0               ; .w  where its ghost is on the screen, less BEAM_MIDDLE
BEAM_GHOST_COPY equ     2               ; .w  and in the copy of plane 2
BEAM_PHASE      equ     4               ; .b  its place in the wave
BEAM_SHIFT      equ     5               ; .b  pixels to the right when it does not sway
BEAM_SHAPE      equ     10              ; 4 words of the ghost, with 2 empty ones before and 1 after
BEAM_PLACE      equ     20              ; .w  where the pair is on the screen, less BEAM_MIDDLE
BEAM_PLACE_COPY equ     22              ; .w  and in the copy
BEAM_CHANGE     equ     24              ; .w  and in TITLE_LETTERS
BEAM_PAIR       equ     26
BEAM_MIDDLE     equ     $8000
; A letter in title_cells, all words:
BEAM_CELL_GROUPS equ    0               ; groups of 16 pixels it is in, less 1
BEAM_CELL_PAIRS equ     2               ; pairs of lines
BEAM_CELL_STEP  equ     4               ; from one pair to the next one
BEAM_CELL_PLACE equ     6               ; its first line on the screen, less BEAM_MIDDLE
BEAM_CELL_GHOST equ     8               ; from a pair to its ghost
BEAM_CELL_COPY  equ     10              ; its first line in the copy
BEAM_CELL_GHOST_COPY equ 12             ; from a pair to its ghost there
BEAM_CELL_LINE  equ     14              ; its first line in the logo
BEAM_CELL_SHIFT equ     16              ; see BEAM_SHIFT
BEAM_CELL_METAL equ     18              ; pixels before the metal begins
BEAM_CELL_MASKS equ     20              ; 4 words: which pixels are its own
BEAM_CELL       equ     28
; Columns of the text that are drawn before the bottom border is opened, and after it.
TITLE_UPPER     equ     45
TITLE_LOWER     equ     TITLE_SHOWN-TITLE_UPPER
; The text's first line, when the wave is at its highest: line 231 of the picture.
TITLE_PLACE     equ     160+230*TITLE_LINE
; How long title_vbl waits before the top border, in turns of 12 cycles. In Hatari, in all
; four wake-up states, one turn less and two more than this work as well.
TITLE_DELAY     equ     TOP_DELAY-1309

effect_title:
        dc.l    title_init
        dc.l    title_frame
        dc.l    title_nothing
        dc.l    title_vbl
        dc.l    TITLE_MEMORY
        dc.l    0                       ; title_init does that where it matters

; title_init
;
; In:       a5.l  its memory, not cleared
; Out:      a0, a1  as the contract says
; Changes:  d0-d5, a2-a4
; Stack:    12 bytes beyond the return address
; Takes:    40 frames, measured in Hatari, 11 of them to unpack
title_init:
; The middle of the picture is the loading screen, but for some words near its edge. The
; rest is packed, with everything else.
        lea     title_words,a0
        lea     title_unpacked,a1
        lea     title_bytes,a2
        bsr.w   unpack
        lea     title_unpacked,a0
        lea     loading_picture,a1
        movea.l a5,a2
        move.w  #(160+28*TITLE_LINE)/20-1,d0
.top:   rept    20/4
        move.l  (a0)+,(a2)+
        endr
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
        lea     TITLE_CHANGES/2(a0),a1
        movea.l a5,a2
        move.w  #TITLE_CHANGES/4-1,d1
.change: adda.w (a0)+,a2
        move.w  (a1)+,(a2)
        dbra    d1,.change
        lea     effect_memory+TITLE_MEMORY,a0 ; what title_bare makes: it leaves out what is 0
        move.l  #TITLE_MEMORY-TITLE_LETTERS,d1
        bsr.w   memory_clear
        bsr.w   title_bare
        lea     effect_memory+TITLE_SCREEN,a0 ; and what is below the picture
        move.l  #TITLE_SCREEN-160-228*TITLE_LINE,d1
        bsr.w   memory_clear

        movea.l a5,a0                   ; and all of it once more
        movea.l a5,a2
        adda.l  #TITLE_SCREEN,a2
        move.w  #(160+228*TITLE_LINE)/8-1,d0
.copy:  move.l  (a0)+,(a2)+
        move.l  (a0)+,(a2)+
        dbra    d0,.copy
        lea     effect_memory+2*TITLE_SCREEN,a0
        move.l  #TITLE_SCREEN-160-228*TITLE_LINE,d1
        bsr.w   memory_clear

; The columns that are 4 pixels further to the left, each made from two that are beside each other. They
; are numbered as they come, so where the next number is there is a new one.
        lea     title_sums(pc),a0
        bsr.w   unpack_sums
        lea     title_order,a3
        lea     title_order_left,a4
        lea     title_shifted,a2
        moveq   #0,d5
        move.l  #$f0f0f0f0,d2
        move.l  #$0f0f0f0f,d3
        move.w  #TITLE_COLUMNS-1,d1
.shift: moveq   #0,d0
        move.w  (a3)+,d0
        cmp.w   (a4)+,d5
        bne.w   .known
        addq.w  #1,d5
        lsl.l   #7,d0                   ; times TITLE_COLUMN
        lea     title_columns,a0
        lea     (a0),a1
        adda.l  d0,a0
        moveq   #0,d0
        move.w  (a3),d0                 ; behind the last one a 0, for an empty column
        lsl.l   #7,d0
        adda.l  d0,a1
        rept    TITLE_COLUMN/4
        move.l  (a0)+,d0
        lsl.l   #4,d0
        and.l   d2,d0
        move.l  (a1)+,d4
        lsr.l   #4,d4
        and.l   d3,d4
        or.l    d4,d0
        move.l  d0,(a2)+
        endr
.known: dbra    d1,.shift

; Where the columns of the text are, one after the other, and then those of the text further left.
        lea     title_order,a0
        lea     title_strips,a2
        move.l  #title_columns,d2
        bsr.w   title_places_of
        move.l  #title_shifted,d2
        bsr.w   title_places_of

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

; The numbers of the columns are only differences when they are unpacked: for unpack_sums.
TITLE_SUMS      equ     (2*TITLE_COLUMNS-1)&-16
title_sums:
        dc.l    title_order+2*(2*TITLE_COLUMNS-TITLE_SUMS-1)
        dc.w    TITLE_SUMS,2
        dc.l    0

; title_places_of: from the numbers of the columns to where they are.
;
; In:       a0.l  TITLE_COLUMNS numbers; d2.l  column 0; a2.l  where to
; Out:      a0, a2  behind them
; Changes:  d0, d1
title_places_of:
        move.w  #TITLE_COLUMNS-1,d1
.column: moveq  #0,d0
        move.w  (a0)+,d0
        lsl.l   #7,d0                   ; times TITLE_COLUMN
        add.l   d2,d0
        move.l  d0,(a2)+
        dbra    d1,.column
        rts

; title_bare: take the letters off the logo, and prepare the beam that puts them back.
;
; In:       a5.l  the title's memory, with the whole logo in the first screen
; Changes:  d0-d7, a0-a4, a6
; Stack:    4 bytes beyond the return address
; Takes:    6 of the frames of title_init
; Memory:   the first screen, TITLE_LETTERS, TITLE_COPY, TITLE_PAIRS
; Interrupts: safe with them on
title_bare:
; What a letter hides is there line by line, for each group of 16 pixels planes 0 to 2, and only
; the words that are not 0. A letter's own pixels are those with colour 7 or more. Others
; under it are black now, and what is hidden there can be added.
        lea     title_cells,a6
        lea     title_hidden,a2
        lea     title_hidden_bits,a3
        movea.l a5,a1
        adda.l  #TITLE_LETTERS,a1
        move.w  #$8000,d7               ; the first bit has to be fetched
.cell:  movea.l a5,a0
        adda.l  #BEAM_MIDDLE,a0
        adda.w  BEAM_CELL_PLACE(a6),a0
        move.w  BEAM_CELL_PAIRS(a6),d0
        add.w   d0,d0
        move.w  d0,-(sp)                ; lines
.line:  move.w  BEAM_CELL_GROUPS(a6),-(sp)
        lea     BEAM_CELL_MASKS(a6),a4
.group: movem.w (a0),d0-d3
        move.w  d0,d4
        and.w   d1,d4
        and.w   d2,d4
        or.w    d3,d4
        and.w   (a4)+,d4                ; the letter's own pixels
        move.w  d4,d5
        not.w   d5
title_plane macro
        move.w  \1,d6
        and.w   d5,d6
        add.w   d7,d7
        bne.s   .bit\@
        move.w  (a3)+,d7
        addx.w  d7,d7                   ; the bit that was last marks the end again
.bit\@: bcc.s   .none\@
        or.w    (a2)+,d6
.none\@: eor.w  d6,\1
        move.w  d6,(a0)+                ; what is behind it
        move.w  \1,(a1)+                ; and what the letter changes
        endm
        title_plane d0
        title_plane d1
        title_plane d2
        and.w   d4,d3
        eor.w   d3,(a0)+
        move.w  d3,(a1)+
        subq.w  #1,(sp)
        bpl.s   .group
        move.w  (sp)+,d0
        move.w  BEAM_CELL_GROUPS(a6),d0
        addq.w  #1,d0
        lsl.w   #3,d0                   ; bytes of this line
        lea     TITLE_LINE(a0),a0
        suba.w  d0,a0
        lea     BEAM_LINE(a1),a1
        suba.w  d0,a1
        subq.w  #1,(sp)
        bne.s   .line
        addq.l  #2,sp
        lea     BEAM_CELL(a6),a6
        cmpa.l  #title_cells_end,a6
        bne.w   .cell

; The copy of plane 2.
        lea     160+28*TITLE_LINE+24+4(a5),a0
        movea.l a5,a1
        adda.l  #TITLE_COPY,a1
        move.w  #200-1,d1
.copy:
title_at        set     0
        rept    BEAM_COPY/2
        move.w  title_at(a0),(a1)+
title_at        set     title_at+8
        endr
        lea     TITLE_LINE(a0),a0
        dbra    d1,.copy

; The pairs. They follow the copy.
        moveq   #BEAM_BEFORE-1,d0
        bsr.w   title_empty
        lea     title_cells,a6
        movea.l a5,a2
        adda.l  #TITLE_LETTERS,a2       ; the letter's first line
        moveq   #0,d7                   ; and how far that is
.letter: move.w BEAM_CELL_PAIRS(a6),d6
        subq.w  #1,d6
        moveq   #0,d5                   ; the pair's number from above
.pair:  move.w  d5,d0
        mulu.w  #2*TITLE_LINE,d0
        add.w   BEAM_CELL_PLACE(a6),d0
        move.w  d0,BEAM_PLACE(a1)
        add.w   BEAM_CELL_GHOST(a6),d0
        move.w  d0,BEAM_GHOST(a1)
        move.w  d5,d0
        mulu.w  #2*BEAM_COPY,d0
        add.w   BEAM_CELL_COPY(a6),d0
        move.w  d0,BEAM_PLACE_COPY(a1)
        add.w   BEAM_CELL_GHOST_COPY(a6),d0
        move.w  d0,BEAM_GHOST_COPY(a1)
        move.w  d5,d0                   ; 3 places in the wave for 2 lines
        add.w   d0,d0
        add.w   BEAM_CELL_LINE(a6),d0
        addq.w  #1,d0
        move.w  d0,d1
        add.w   d0,d0
        add.w   d1,d0
        lsr.w   #1,d0
        andi.w  #BEAM_WAVE-1,d0
        move.b  d0,BEAM_PHASE(a1)
        move.b  BEAM_CELL_SHIFT+1(a6),BEAM_SHIFT(a1)
        move.w  d5,d0
        mulu.w  #2*BEAM_LINE,d0
        lea     BEAM_LINE+6(a2,d0.w),a0 ; plane 3 of the lower line, the metal
        add.w   d7,d0
        move.w  d0,BEAM_CHANGE(a1)
; The ghost begins with the first pixel of metal.
        move.w  (a0),d0
        move.w  8(a0),d1
        move.w  16(a0),d2
        move.w  24(a0),d3
        move.w  BEAM_CELL_METAL(a6),d4
        cmpi.w  #16,d4
        blo.s   .near
        subi.w  #16,d4
        move.w  d1,d0
        move.w  d2,d1
        move.w  d3,d2
        moveq   #0,d3
.near:  lea     BEAM_SHAPE(a1),a0
title_ghost macro
        swap    \1
        move.w  \2,\1
        lsl.l   d4,\1
        swap    \1
        move.w  \1,(a0)+
        endm
        title_ghost d0,d1
        title_ghost d1,d2
        title_ghost d2,d3
        lsl.w   d4,d3
        move.w  d3,(a0)
        lea     BEAM_PAIR(a1),a1

        add.w   BEAM_CELL_STEP(a6),d5
        cmp.w   BEAM_CELL_PAIRS(a6),d5
        blo.s   .same
        sub.w   BEAM_CELL_PAIRS(a6),d5
.same:  dbra    d6,.pair
        move.w  BEAM_CELL_PAIRS(a6),d0
        mulu.w  #2*BEAM_LINE,d0
        adda.w  d0,a2
        add.w   d0,d7
        lea     BEAM_CELL(a6),a6
        cmpa.l  #title_cells_end,a6
        bne.w   .letter
        moveq   #BEAM_AFTER-1,d0
        ; fall through

; title_empty: pairs in which nothing happens, between the words of the logo, where
; no letter ever is.
;
; In:       a1.l  where to; the memory there is clear; d0.w  how many, less 1
; Out:      a1.l  behind them
; Changes:  d0
title_empty:
.pair:  move.w  #160+(28+125)*TITLE_LINE+24+4-BEAM_MIDDLE,BEAM_GHOST(a1)
        move.w  #125*BEAM_COPY,BEAM_GHOST_COPY(a1)
        move.b  #16,BEAM_SHIFT(a1)
        move.w  #160+(28+124)*TITLE_LINE+24-BEAM_MIDDLE,BEAM_PLACE(a1)
        move.w  #124*BEAM_COPY,BEAM_PLACE_COPY(a1)
        move.w  #BEAM_LINES*BEAM_LINE,BEAM_CHANGE(a1)
        lea     BEAM_PAIR(a1),a1
        dbra    d0,.pair
        rts

; title_frame: have the picture shown that title_vbl has just drawn, and tell it what to
; draw in the next frame.
;
; In:       a5.l  its memory; d0.l  frame
; Changes:  d0-d2, a0-a2
; Stack:    4 bytes beyond the return address
; Memory:   the video base address; the variables of title_vbl
; Interrupts: safe with them on. Has to be done before the next one: see borders.s
; Takes:    1,112 cycles, measured in Hatari. There are some 1,700 for it.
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
        lea     title_strips,a0
        btst    #0,d0
        beq.s   .even
        adda.l  #TITLE_SCREEN,a1        ; odd: the second one, and 4 pixels further on
        lea     4*TITLE_COLUMNS(a0),a0
.even:  movea.l a1,a2
        adda.l  #BEAM_MIDDLE,a2
        move.l  a2,title_screen
        adda.l  #TITLE_PLACE,a1
        move.l  a1,title_place
        moveq   #0,d1                   ; 4 pixels per frame: the first column
        move.w  d0,d1
        lsr.w   #1,d1
        cmpi.w  #TITLE_LAST,d1
        bls.s   .there
        move.w  #TITLE_LAST,d1
.there: add.w   d1,d1
        add.w   d1,d1
        adda.w  d1,a0
        move.l  a0,title_text

; The beam: the first of the pairs to look at, and where their wave is.
        move.w  d0,d1
        subi.w  #BEAM_START,d1
        bpl.s   .begun
        moveq   #0,d1
.begun: cmpi.w  #BEAM_STEPS,d1          ; from then on there are only empty ones
        bls.s   .beamed
        move.w  #BEAM_STEPS,d1
.beamed: move.w d1,d2
        add.w   d2,d2
        add.w   d1,d2
        andi.w  #BEAM_WAVE-1,d2
        lea     title_sway,a0
        adda.w  d2,a0
        move.l  a0,title_waving
        mulu.w  #BEAM_PAIR,d1
        movea.l a5,a0
        adda.l  #TITLE_LETTERS,a0
        move.l  a0,title_changing
        adda.l  #TITLE_COPY-TITLE_LETTERS,a0
        move.l  a0,title_copied
        lea     TITLE_PAIRS-TITLE_COPY(a0),a0
        adda.l  d1,a0
        move.l  a0,title_pair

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
        lsr.w   #BEAT_SHIFT,d0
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

title_text:     ds.l    1               ; in title_strips: the first column of the text to draw
title_place:    ds.l    1               ; and where to
title_seal:     ds.l    1               ; the colours of the first line: 0 to 7
title_metal:    ds.l    1               ; and 8 to 15
title_pair:     ds.l    1               ; the beam: the first of its pairs in this frame
title_waving:   ds.l    1               ; how far the oldest ghost sways, by its place in the wave
title_screen:   ds.l    1               ; the screen to draw on, plus BEAM_MIDDLE
title_copied:   ds.l    1               ; TITLE_COPY
title_changing: ds.l    1               ; TITLE_LETTERS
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
        movea.l title_text(pc),a6       ; 16
        movea.l -4(a6,d0.w),sp          ; 20
title_at        set     0
        movem.l (sp)+,d2-d6             ; 52
        title_row d2
        title_row d3
        title_row d4
        title_row d5
        title_row d6
        wait_nops 6

        title_line
        title_seven
        moveq   #0,d4                   ; 4
        movep.l d4,-2*TITLE_LINE(a4)    ; 24

        title_line
        title_seven
        moveq   #0,d4
        movep.l d4,-TITLE_LINE(a4)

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

; title_land: a pair of lines lands on this screen. If \1 is 1 it is the first of the two, and the
; copy of plane 2 has to follow. Then the ghost goes: plane 2 of its line is read from the copy.
; a0 = the pair, and the next one afterwards; a1 = title_screen, a2 = the copy, a3 = TITLE_LETTERS
title_land macro
        move.w  BEAM_CHANGE(a0),d0
        lea     (a3,d0.w),a5
        ifne    \1
        move.w  BEAM_PLACE_COPY(a0),d0
        lea     (a2,d0.w),a6
title_at        set     4
        rept    4
        move.w  title_at(a5),d0
        eor.w   d0,(a6)+
title_at        set     title_at+8
        endr
        lea     BEAM_COPY-8(a6),a6
        rept    4
        move.w  title_at(a5),d0
        eor.w   d0,(a6)+
title_at        set     title_at+8
        endr
        endc
        move.w  BEAM_PLACE(a0),d0
        lea     (a1,d0.w),a4
        movem.l (a5)+,d0-d7
        title_change
        lea     TITLE_LINE-BEAM_LINE(a4),a4
        movem.l (a5)+,d0-d7
        title_change
        move.w  (a0),d0
        lea     (a1,d0.w),a4
        move.w  BEAM_GHOST_COPY(a0),d0
        lea     (a2,d0.w),a6
title_at        set     0
        rept    5
        move.w  (a6)+,title_at(a4)
title_at        set     title_at+8
        endr
        lea     BEAM_PAIR(a0),a0
        endm

title_change macro
        eor.l   d0,(a4)+
        eor.l   d1,(a4)+
        eor.l   d2,(a4)+
        eor.l   d3,(a4)+
        eor.l   d4,(a4)+
        eor.l   d5,(a4)+
        eor.l   d6,(a4)+
        eor.l   d7,(a4)+
        endm

; title_shift: the next word of a ghost into plane 2. The multiplication shifts it, always in the
; same time, as the number it is multiplied by has a single bit. \1 is free, \2.w has what was shifted
; out of the word before; afterwards it is the other way round.
title_shift macro
        move.w  (a5)+,\1
        mulu.w  d7,\1
        swap    \1
        or.w    \2,\1
        or.w    (a6)+,\1
        move.w  \1,title_at(a4)
        swap    \1
title_at        set     title_at+8
        endm

; title_shifts: for every distance from 0 to 47 the number to multiply with, for one more pixel
; to the right, and where the ghost's first word is, counted from the pair's fourth.
title_shifts:
title_at        set     0
        rept    48
        dc.w    1<<(15-(title_at&15)),BEAM_SHAPE-6-2*(title_at>>4)
title_at        set     title_at+1
        endr

; title_vbl: level 4 interrupt handler, in place of borders_vbl, which explains the
; borders and what this needs.
;
; Changes:  nothing
; Stack:    66 bytes beyond the exception frame. While the text is drawn, the stack pointer goes
;           through the text. Nothing may need a stack then, and nothing does.
; Memory:   as borders_vbl, all of the palette, title_places, TITLE_COPY, and the screen that is not shown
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

; The beam: two pairs that land, this one on the second screen and that one on the first, and
; BEAM_FLIGHT ghosts, the oldest first. Always the same time: 10,824 cycles.
        movea.l title_pair(pc),a0
        movea.l title_screen(pc),a1
        movea.l title_copied(pc),a2
        movea.l title_changing(pc),a3
        title_land 0
        title_land 1
        movea.l title_waving(pc),a3
        moveq   #BEAM_FLIGHT-1,d6
.ghost: move.w  (a0)+,d0
        lea     (a1,d0.w),a4
        move.w  (a0)+,d0
        lea     (a2,d0.w),a6
        moveq   #0,d2
        move.b  (a0)+,d2
        move.b  (a3,d2.w),d2            ; how far it sways
        add.b   (a0)+,d2
        add.w   d2,d2
        add.w   d2,d2
        lea     title_shifts(pc),a5
        move.w  (a5,d2.w),d7
        movea.w 2(a5,d2.w),a5
        adda.l  a0,a5
        moveq   #0,d1
title_at        set     0
        title_shift d0,d1
        title_shift d1,d0
        title_shift d0,d1
        title_shift d1,d0
        title_shift d0,d1
        lea     BEAM_PAIR-6(a0),a0
        lea     2*BEAM_WAVE(a3),a3
        dbra    d6,.ghost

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
        wait_nops 24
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
