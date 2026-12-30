; Effect: the last part. A lake of blood below a moon that is a skull. Arms come out of it, notice you, and pull you in.
; What comes then is in deep.s. 25 pictures a second, 320 x 272, with the borders open above and below.
;
; Sky and moon are 8 colours in three planes and stay as they are. From line LAKE_MIXED on two planes are for the water, which has
; other colours in every line, and two for the arms. So the arms need no water behind them, and the water does not have to know
; about the arms. docs/ending.md has the reasons for all of it, and tools/graphics/lake.ts is a model with the same whole numbers.
;
; - lake_raster sets the colours of the water, line by line. In what is left of these lines it puts the next picture together,
;   40 bytes from another line of the sky and 40 from the arms: one half of the picture in one frame, the other one in the next.
; - Meanwhile the program draws what the arms look like next, which has four frames, and what is new above the water.
;
; Parameter: not used
; Memory:   LAKE_MEMORY; and from lake_mirror on what was the tape of samples: nobody needs that any more
; Screen:   two of them. Colour 0 is black, and below the surface it is blood, up to the edges of the monitor
; Interrupt: lake_vbl, and timer B, lake_raster
; PSG:      not used; plays a tune of its own
; Per frame: lake_frame does not return. This is the end

LAKE_MIXED      equ     128             ; the first line with two planes for the sky
LAKE_HORIZON    equ     148
LAKE_LINES      equ     272
LAKE_WATERS     equ     LAKE_LINES-LAKE_HORIZON
LAKE_MIXEDS     equ     LAKE_LINES-LAKE_MIXED
LAKE_PHASES     equ     64
LAKE_SPEED      equ     -815            ; of both waves in a picture, in 256ths of a phase
LAKE_SPEED2     equ     521
LAKE_STEPS      equ     96              ; of brightness
LAKE_ARM_COUNT  equ     22
LAKE_POSES      equ     8
LAKE_TURNS      equ     3
LAKE_PICTURES   equ     LAKE_POSES+LAKE_TURNS ; of each kind of arm
LAKE_STOPS      equ     900/4           ; layers: they stop,
LAKE_LAST       equ     984/4+6         ; and here all of them have turned

; For each step of light, as the host has worked it out:
LIGHT_SKY       equ     0               ; 8 colours
LIGHT_BETWEEN   equ     16              ; 4 where there are only two planes
LIGHT_STEPS     equ     24              ; by how much the water is darker, 8 for each step
LIGHT_ARMS      equ     26              ; 3 colours
LIGHT_BYTES     equ     32

; For each arm, words:
ARM_COLUMN      equ     0               ; 4 for each column
ARM_LINE        equ     2               ; from LAKE_MIXED on
ARM_SIZE        equ     4
ARM_KIND        equ     6
ARM_RISES       equ     8               ; layers
ARM_TURNS       equ     10
ARM_POSE        equ     12
ARM_SWAY        equ     14
ARM_BYTES       equ     16

; What belongs to each of the two screens:
VIEW_FIRST      equ     0               ; .w    the first line with colours of its own
VIEW_COUNT      equ     2               ; .w    the lowest byte of the video counter as the line before that begins
VIEW_LIGHT      equ     4               ; .l    its step of light
VIEW_SCREEN     equ     8               ; .l
VIEW_COLOURS    equ     12              ; a word for each line: where its four colours are
VIEW_BYTES      equ     VIEW_COLOURS+2*LAKE_LINES

; Below $8000 a word is enough for an address.
lake_mirror     equ     $1000           ; the sky with two planes, a long for 16 pixels
LAKE_LINE       equ     80
lake_ramp       equ     lake_mirror+LAKE_HORIZON*LAKE_LINE ; the water's colours, 4 for each step of brightness
lake_murk       equ     lake_ramp+8*LAKE_STEPS ; four times the same, from black to the brightest red
lake_lights     equ     lake_murk+8*8
lake_rows       equ     lake_lights+16*LIGHT_BYTES ; where each line is in lake_mirror
lake_views      equ     lake_rows+2*LAKE_HORIZON
lake_sources    equ     lake_views+2*VIEW_BYTES ; for each line .w the water, .l the arms
lake_wave       equ     lake_sources+6*LAKE_MIXEDS ; for each phase and line two bytes: line of the sky, step of brightness
lake_wave2      equ     lake_wave+2*LAKE_PHASES*LAKE_WATERS ; and a byte that is added to the line
lake_reversed   equ     lake_wave2+LAKE_PHASES*LAKE_WATERS ; for each byte the same with its bits the other way round
lake_tables     equ     lake_reversed+256

LAKE_SCREENS    equ     effect_memory
LAKE_SCREEN_BYTES equ   LAKE_LINES*SCREEN_LINE
LAKE_LAYERS     equ     LAKE_SCREENS+2*LAKE_SCREEN_BYTES ; the arms: a long for 16 pixels
LAKE_LAYER_BYTES equ    LAKE_MIXEDS*LAKE_LINE
LAKE_KINDS      equ     3
LAKE_DIRECTORY  equ     LAKE_LAYERS+2*LAKE_LAYER_BYTES ; for each size, kind and picture of an arm .l where it is, .l and its shape
LAKE_SHAPES     equ     LAKE_DIRECTORY+8*4*LAKE_KINDS*LAKE_PICTURES
LAKE_SHAPE_BYTES equ    LAKE_KINDS*LAKE_PICTURES*(2*31+4*52+8*78+8*108)
LAKE_SPRITES    equ     LAKE_SHAPES+LAKE_SHAPE_BYTES
LAKE_SPRITE_BYTES equ   112000
LAKE_TURNED     equ     LAKE_SPRITES+LAKE_SPRITE_BYTES ; an arm the other way round, while they are made
LAKE_ART        equ     LAKE_TURNED+4*4*104
LAKE_MEMORY     equ     (LAKE_ART+LAKE_ART_BYTES-effect_memory+3)&-4

; Where the pictures are in LAKE_ART: columns of 16 pixels one after the other, and of each its planes.
LAKE_ART_LOW    equ     LAKE_ART+20*3*2*LAKE_MIXED
LAKE_ART_HAND   equ     LAKE_ART_LOW+20*2*2*(LAKE_HORIZON-LAKE_MIXED)
LAKE_ART_ARMS   equ     LAKE_ART_HAND+9*2*2*176

effect_lake:
        dc.l    lake_init
        dc.l    lake_frame
        dc.l    lake_shutdown
        dc.l    lake_vbl
        dc.l    LAKE_MEMORY
        dc.l    0

; lake_init: everything that is only moved about or worked out once.
;
; In:       a5.l  its memory: effect_memory
; Out:      a0, a1  as the contract says
; Changes:  all other registers but a7
; Stack:    24 bytes beyond the return address
; Memory:   its own, lake_mirror and what follows, the variables of this file, timer B
lake_init:
        lea     lake_words_there,a0
        lea     lake_bytes_there,a2
        lea     LAKE_ART,a1
        jsr     unpack
        lea     lake_tables,a1
        jsr     unpack

; Each byte the other way round.
        lea     lake_reversed,a0
        moveq   #0,d0
.byte:  move.w  d0,d1
        moveq   #8-1,d3
.bit:   add.b   d1,d1
        roxr.b  #1,d2
        dbra    d3,.bit
        move.b  d2,(a0)+
        addq.b  #1,d0
        bne.s   .byte

        lea     LAKE_SHAPES+LAKE_SHAPE_BYTES,a0
        move.l  #LAKE_SHAPE_BYTES,d1
        jsr     memory_clear
        bsr.w   lake_skies
        bsr.w   lake_waves
        bsr.w   lake_arms

; Colours.
        lea     lake_tables+LAKE_COLOURS,a0
        lea     lake_ramp.w,a1
        move.w  #2*LAKE_STEPS-1,d0
.ramp:  move.l  (a0)+,(a1)+
        dbra    d0,.ramp
        moveq   #0,d1
        moveq   #8-1,d0
.murk:  move.l  d1,(a1)+
        move.l  d1,(a1)+
        addi.l  #$01000100,d1
        dbra    d0,.murk
        lea     lake_tables+LAKE_LIGHTS,a0
        moveq   #16*LIGHT_BYTES/4-1,d0  ; behind that: lake_lights
.light: move.l  (a0)+,(a1)+
        dbra    d0,.light
        move.w  #lake_mirror,d0         ; and lake_rows
        move.w  #LAKE_HORIZON-1,d1
.row:   move.w  d0,(a1)+
        addi.w  #LAKE_LINE,d0
        dbra    d1,.row

; Both views: black.
        lea     lake_views.w,a0
        move.l  #LAKE_SCREENS,d0
        moveq   #2-1,d1
.view:  move.w  #LAKE_MIXED,(a0)+
        move.w  #((LAKE_MIXED-1)*SCREEN_LINE)&$ff,(a0)+
        move.l  #lake_lights,(a0)+
        move.l  d0,(a0)+
        addi.l  #LAKE_SCREEN_BYTES,d0
        move.w  #LAKE_LINES-1,d2
.line:  move.w  #lake_murk,(a0)+
        dbra    d2,.line
        dbra    d1,.view
        lea     lake_sources.w,a0
        move.w  #LAKE_MIXEDS-1,d0
.source: move.w #lake_mirror,(a0)+
        move.l  #LAKE_LAYERS,(a0)+
        dbra    d0,.source
        move.l  #lake_views,lake_shown
        move.l  #lake_views+VIEW_BYTES,lake_hidden
        move.l  #LAKE_LAYERS,lake_front
        move.l  #LAKE_LAYERS+LAKE_LAYER_BYTES,lake_back
        move.w  #1,lake_making
        clr.w   lake_halves
        clr.w   lake_upper              ; that is not to be seen before lake_frame says so
        move.w  #-1,lake_lower
        clr.w   lake_done
        lea     LAKE_LAYERS+2*LAKE_LAYER_BYTES,a0
        move.l  #2*LAKE_LAYER_BYTES,d1
        jsr     memory_clear

        move.b  #0,timer_b_control.w
        move.l  #lake_raster,timer_b_vector.w
        bclr    #TIMER_B_BIT,mfp_enable_a.w ; and what it may have asked for is forgotten
        bset    #TIMER_B_BIT,mfp_enable_a.w
        bset    #TIMER_B_BIT,mfp_mask_a.w
        lea     LAKE_SCREENS,a0
        lea     lake_black(pc),a1       ; lake_raster sets the colours
        rts
lake_black:     dcb.w   PALETTE_COLOURS,0

; lake_shutdown: is never called, as lake_frame does not return.
lake_shutdown:
        rts

; lake_skies: the upper part of both screens, and lake_mirror: of the sky every other shade.
;
; Changes:  d0-d7, a0-a6
; Stack:    none beyond the return address
lake_skies:
        lea     LAKE_ART,a0
        lea     LAKE_SCREENS,a1
        lea     LAKE_SCREENS+LAKE_SCREEN_BYTES,a2
        lea     lake_mirror.w,a3
        moveq   #20-1,d7
.column:
        lea     2*LAKE_MIXED(a0),a4
        lea     4*LAKE_MIXED(a0),a5
        moveq   #0,d3
        move.w  #LAKE_MIXED-1,d6
.line:  move.w  (a0)+,d0
        move.w  (a4)+,d1
        move.w  (a5)+,d2
        movem.w d0-d3,(a1)
        movem.w d0-d3,(a2)
        movem.w d1-d2,(a3)
        lea     SCREEN_LINE(a1),a1
        lea     SCREEN_LINE(a2),a2
        lea     LAKE_LINE(a3),a3
        dbra    d6,.line
        movea.l a5,a0
        lea     8-LAKE_MIXED*SCREEN_LINE(a1),a1
        lea     8-LAKE_MIXED*SCREEN_LINE(a2),a2
        lea     4-LAKE_MIXED*LAKE_LINE(a3),a3
        dbra    d7,.column

        lea     lake_mirror+LAKE_MIXED*LAKE_LINE,a3
        moveq   #20-1,d7
.low:   moveq   #LAKE_HORIZON-LAKE_MIXED-1,d6
.next:  move.w  2*(LAKE_HORIZON-LAKE_MIXED)(a0),2(a3)
        move.w  (a0)+,(a3)
        lea     LAKE_LINE(a3),a3
        dbra    d6,.next
        lea     2*(LAKE_HORIZON-LAKE_MIXED)(a0),a0
        lea     4-(LAKE_HORIZON-LAKE_MIXED)*LAKE_LINE(a3),a3
        dbra    d7,.low
        rts

; What is LAKE_WATER for a line of the water: words
WATER_FROM      equ     0
WATER_HIGH      equ     2
WATER_PHASE     equ     4               ; 8 for each of 256
WATER_HIGH2     equ     6
WATER_PHASE2    equ     8
WATER_BRIGHT    equ     10
WATER_BRIGHTER  equ     12
WATER_BYTES     equ     14

; lake_sine: \1 = \1 * the sine of a phase, \2, 8 for each of 256. a6 = vectors_sine
lake_sine macro
        muls.w  (a6,\2.w),\1
        add.l   \1,\1
        add.l   \1,\1
        swap    \1
        endm

; lake_waves: lake_wave and lake_wave2. A wave half a turn further on is the same downwards, so only half of the phases are
; worked out.
;
; Changes:  d0-d7, a0-a6
; Stack:    none beyond the return address
lake_waves:
        lea     vectors_sine,a6
        lea     lake_tables+LAKE_WATER,a0
        lea     lake_wave.w,a1
        lea     lake_wave2,a2
        lea     lake_tables+LAKE_BELOW,a5
        move.w  #LAKE_WATERS-1,d7
.line:  move.w  WATER_PHASE(a0),d5
        move.w  WATER_PHASE2(a0),d6
        movea.l a1,a3
        movea.l a2,a4
        moveq   #LAKE_PHASES/2-1,d4
.phase: andi.w  #8*255,d5
        move.w  WATER_HIGH(a0),d0
        lake_sine d0,d5
        move.w  WATER_FROM(a0),d1
        move.w  d1,d2
        add.w   d0,d1
        sub.w   d0,d2
        lsr.w   #8,d1
        lsr.w   #8,d2
        move.b  d1,(a3)
        move.b  d2,LAKE_PHASES*LAKE_WATERS(a3)
        move.w  WATER_BRIGHTER(a0),d0
        lake_sine d0,d5
        move.w  WATER_BRIGHT(a0),d1
        move.w  d1,d2
        add.w   d0,d1
        sub.w   d0,d2
        lsr.w   #8,d1
        lsr.w   #8,d2
        move.b  (a5,d1.w),1(a3)
        move.b  (a5,d2.w),1+LAKE_PHASES*LAKE_WATERS(a3)
        andi.w  #8*255,d6
        move.w  WATER_HIGH2(a0),d0
        lake_sine d0,d6
        move.w  #128,d1
        move.w  d1,d2
        add.w   d0,d1
        sub.w   d0,d2
        asr.w   #8,d1
        asr.w   #8,d2
        move.b  d1,(a4)
        move.b  d2,LAKE_PHASES/2*LAKE_WATERS(a4)
        addi.w  #8*256/LAKE_PHASES,d5
        addi.w  #8*256/LAKE_PHASES,d6
        lea     2*LAKE_WATERS(a3),a3
        lea     LAKE_WATERS(a4),a4
        dbra    d4,.phase
        addq.l  #2,a1
        addq.l  #1,a2
        lea     WATER_BYTES(a0),a0
        dbra    d7,.line
        rts

; An arm as it is drawn: for every 8 lines 4 bytes, SPAN_..., of which there are as many as it needs. Then these lines: for each
; column that has something in one of the 8 lines, twice the same mask, 0 where something is, and the two planes.
SPAN_DATA       equ     0               ; .w    where they are, from the beginning of the picture
SPAN_COLUMN     equ     2               ; .b    the first column, 4 for each
SPAN_COUNT      equ     3               ; .b    how many, 2 for each
; Its shape is for the reflection: a word for each column, 1 where something is, 8 bytes for a line if there are more than two, and
; so many empty lines above and below.
SHAPE_EMPTY     equ     2

; For a size, words:
SIZE_COLUMNS    equ     0
SIZE_LINES      equ     2
SIZE_SHIFT      equ     4               ; how far to shift the number of a line, for its place in the shape
SIZE_RISES      equ     6               ; lines that come out of the water
SIZE_REFLECT    equ     8               ; the code for its reflection, from lake_reflect1 on
SIZE_BYTES      equ     10
lake_sizes:
        dc.w    1,27,1,25,0
        dc.w    2,48,2,44,lake_reflect2-lake_reflect1
        dc.w    3,74,3,68,lake_reflect3-lake_reflect1
        dc.w    4,104,3,96,lake_reflect4-lake_reflect1

; lake_arms: LAKE_SPRITES, LAKE_SHAPES and LAKE_DIRECTORY. The third kind is the first one the other way round.
;
; Changes:  d0-d7, a0-a6
; Stack:    24 bytes beyond the return address
lake_arms:
        lea     LAKE_ART_ARMS,a0
        lea     LAKE_SPRITES,a1
        lea     LAKE_DIRECTORY,a2
        lea     lake_sizes(pc),a3
        move.l  #LAKE_SHAPES,lake_shape
        moveq   #4-1,d7
.size:  move.w  SIZE_COLUMNS(a3),d6
        move.w  SIZE_LINES(a3),d5
        moveq   #2*LAKE_PICTURES-1,d4
.picture:
        cmpi.w  #LAKE_PICTURES,d4
        blt.s   .drawn
        move.l  a0,-(sp)
        move.l  a1,-(sp)
        bsr.s   .turn
        movea.l (sp)+,a1
        lea     LAKE_TURNED,a0
        lea     2*8*LAKE_PICTURES(a2),a2
        bsr.w   lake_arm
        lea     -2*8*LAKE_PICTURES(a2),a2
        movea.l (sp)+,a0
.drawn: bsr.w   lake_arm
        addq.l  #8,a2
        dbra    d4,.picture
        lea     8*LAKE_PICTURES(a2),a2
        lea     SIZE_BYTES(a3),a3
        dbra    d7,.size
        rts

; The picture at a0 the other way round, to LAKE_TURNED. Changes d0-d3, a0, a1, a4.
.turn:  lea     lake_reversed,a4
        lea     LAKE_TURNED,a1
        move.w  d6,d0                   ; the last column of it is the first one here
        subq.w  #1,d0
        move.w  d5,d1
        add.w   d1,d1
        add.w   d1,d1
        mulu.w  d1,d0
        adda.l  d0,a1
        moveq   #0,d0
        move.w  d6,d3
        subq.w  #1,d3
.column: move.w d5,d2
        add.w   d2,d2
        subq.w  #1,d2
.word:  move.b  1(a0),d0
        move.b  (a4,d0.w),(a1)+
        move.b  (a0),d0
        move.b  (a4,d0.w),(a1)+
        addq.l  #2,a0
        dbra    d2,.word
        suba.w  d1,a1
        suba.w  d1,a1
        dbra    d3,.column
        rts

lake_shape:     ds.l    1               ; the end of what there is of LAKE_SHAPES

; lake_arm: a picture as it is drawn.
;
; In:       a0.l  the picture, in columns; a3.l  its size: d6.w  columns, d5.w  lines; a1.l  where to; a2.l  its place in
;           LAKE_DIRECTORY
; Out:      a0, a1  behind them
; Changes:  d0-d3, a4-a6
; Stack:    8 bytes beyond the return address
lake_arm:
        movem.l d4/d7,-(sp)
        move.l  a1,(a2)
; Its shape.
        moveq   #0,d0
        moveq   #1,d7                   ; bytes for a line
        move.w  SIZE_SHIFT(a3),d1
        lsl.w   d1,d7
        movea.l lake_shape(pc),a5
        lea     (a5,d7.w),a5
        lea     (a5,d7.w),a5            ; memory for the last part is empty at first: so are the lines above and below
        move.l  a5,4(a2)
        movea.l a0,a4
        move.w  d6,d3
        subq.w  #1,d3
.shape: movea.l a5,a6
        move.w  d5,d2
        subq.w  #1,d2
        move.w  d5,d1
        add.w   d1,d1
.solid: move.w  (a4,d1.w),d0
        or.w    (a4)+,d0
        move.w  d0,(a6)
        adda.w  d7,a6
        dbra    d2,.solid
        adda.w  d1,a4
        addq.l  #2,a5
        dbra    d3,.shape
        moveq   #2*SHAPE_EMPTY,d0
        add.w   d5,d0
        mulu.w  d7,d0
        add.l   d0,lake_shape

        movea.l a1,a5                   ; its beginning
        movea.l a1,a6                   ; the next span
        move.w  d5,d0
        addq.w  #7,d0
        lsr.w   #3,d0
        add.w   d0,d0
        add.w   d0,d0
        adda.w  d0,a1
        move.w  d5,d7                   ; lines that are left
.span:  move.l  a1,d0
        sub.l   a5,d0
        move.w  d0,(a6)+
; Which columns have something?
        move.w  d7,d4
        cmpi.w  #8,d4
        ble.s   .lines
        moveq   #8,d4
.lines: moveq   #-1,d1                  ; the first one
        moveq   #-1,d2                  ; the last one
        moveq   #0,d0
        movea.l a0,a4
.column: move.w d4,d3
        subq.w  #1,d3
        move.l  d0,-(sp)
        moveq   #0,d0
.or:    or.w    (a4)+,d0
        move.w  d5,-(sp)
        add.w   d5,d5
        or.w    -2(a4,d5.w),d0
        move.w  (sp)+,d5
        dbra    d3,.or
        tst.w   d0
        beq.s   .empty
        move.l  (sp),d2
        tst.w   d1
        bpl.s   .empty
        move.w  d2,d1
.empty: suba.w  d4,a4
        suba.w  d4,a4
        adda.w  d5,a4
        adda.w  d5,a4
        adda.w  d5,a4
        adda.w  d5,a4
        move.l  (sp)+,d0
        addq.w  #1,d0
        cmp.w   d6,d0
        bne.s   .column
        tst.w   d1
        bpl.s   .some
        clr.w   (a6)+
        bra.s   .next
.some:  move.w  d1,d0
        add.w   d0,d0
        add.w   d0,d0
        move.b  d0,(a6)+
        sub.w   d1,d2                   ; columns, less 1
        move.w  d2,d0
        addq.w  #1,d0
        add.w   d0,d0
        move.b  d0,(a6)+
; And its lines.
        move.w  d4,-(sp)
        subq.w  #1,d4
        mulu.w  d5,d1
        add.w   d1,d1
        add.w   d1,d1
.line:  movea.l a0,a4
        adda.w  d1,a4
        move.w  d2,-(sp)
.pair:  move.w  (a4),d0
        adda.w  d5,a4
        adda.w  d5,a4
        move.w  (a4),d3
        swap    d0
        move.w  d3,d0
        swap    d3
        clr.w   d3
        or.l    d0,d3                   ; the upper word has both
        swap    d3
        not.w   d3
        move.w  d3,(a1)+
        move.w  d3,(a1)+
        move.l  d0,(a1)+
        adda.w  d5,a4
        adda.w  d5,a4
        dbra    d2,.pair
        move.w  (sp)+,d2
        addq.l  #2,a0
        dbra    d4,.line
        move.w  (sp)+,d4
        suba.w  d4,a0
        suba.w  d4,a0
.next:  adda.w  d4,a0
        adda.w  d4,a0
        sub.w   d4,d7
        bne.w   .span
        move.w  d6,d0                   ; behind the picture: from the end of its first plane
        add.w   d0,d0
        subq.w  #1,d0
        mulu.w  d5,d0
        add.l   d0,d0
        adda.l  d0,a0
        movem.l (sp)+,d4/d7
        rts

; lake_vbl: interrupt handler, level 4, once per frame. Counts the frame, plays the music, writes down for lake_raster what the next
; picture consists of, opens the border above, and starts the timer that calls lake_raster. That one leaves the CPU in stop.
;
; It has to wait for the border anyway. What it does before that always takes the same time, also if it is done already: it is a
; whole table each time, and all multiplications have the number that their time depends on in the instruction.
;
; Changes:  nothing
; Stack:    64 bytes beyond the exception frame
; Memory:   _frclock, sync_mode, timer B, lake_sources and the colours of the view that is not seen, what music_tick changes
; PAL:      the border opens in line 33. Measured in Hatari: with LAKE_DELAY from 311 to 314
LAKE_DELAY      equ     312
lake_vbl:
        movem.l d0-d7/a0-a6,-(sp)
        addq.l  #1,_frclock.w
        bsr.w   music_tick

; Lines of the sky are what they are.
        movea.l lake_hidden(pc),a5
        movea.l VIEW_LIGHT(a5),a6
        lea     VIEW_COLOURS+2*LAKE_MIXED(a5),a5
        lea     lake_sources.w,a4
        lea     lake_rows+2*LAKE_MIXED,a2
        move.l  lake_front(pc),d1
        moveq   #LAKE_LINE,d2
        move.w  a6,d3
        addi.w  #LIGHT_BETWEEN,d3
        rept    LAKE_HORIZON-LAKE_MIXED
        move.w  (a2)+,(a4)+
        move.l  d1,(a4)+
        add.l   d2,d1
        move.w  d3,(a5)+
        endr
; For the water both waves say which one it is, and the first one how bright.
        move.w  lake_making(pc),d7
        move.w  d7,d0
        muls.w  #LAKE_SPEED,d0
        lsr.w   #8,d0
        andi.w  #LAKE_PHASES-1,d0
        mulu.w  #2*LAKE_WATERS,d0
        lea     lake_wave.w,a0
        adda.l  d0,a0
        mulu.w  #LAKE_SPEED2,d7
        lsr.w   #8,d7
        andi.w  #LAKE_PHASES-1,d7
        mulu.w  #LAKE_WATERS,d7
        lea     lake_wave2,a1
        adda.l  d7,a1
        lea     lake_rows.w,a2
        move.w  LIGHT_STEPS(a6),d3
        addi.w  #lake_ramp,d3
        moveq   #LAKE_WATERS/4-1,d4
.water: rept    4
        moveq   #0,d0                   ; 4
        move.b  (a0)+,d0                ; 8
        add.b   (a1)+,d0                ; 8
        add.w   d0,d0                   ; 4
        move.w  (a2,d0.w),(a4)+         ; 20
        move.l  d1,(a4)+                ; 12
        add.l   d2,d1                   ; 8
        moveq   #0,d0                   ; 4
        move.b  (a0)+,d0                ; 8
        add.w   d3,d0                   ; 4
        move.w  d0,(a5)+                ; 8
        endr
        dbra    d4,.water

        lea     shift_mode.w,a0
        lea     sync_mode.w,a1
        moveq   #2,d0
        moveq   #0,d1
        open_top LAKE_DELAY
.done:  movea.l lake_shown(pc),a2
        move.w  VIEW_FIRST(a2),d4
        subq.w  #2,d4
        move.b  #0,timer_b_control.w
        move.b  d4,timer_b_data.w       ; so many lines end before two before that one
        move.b  #COUNT_LINES,timer_b_control.w
        movem.l (sp)+,d0-d7/a0-a6
        rte

LAKE_ALIGN      equ     32              ; nops until the end of the line. Measured in Hatari: with 26 to 38 the border below opens
LAKE_BOTTOM     equ     LAST_LINE-FIRST_LINE ; the line whose end opens the border below

; lake_colours: the four colours of a line.
lake_colours macro
        movea.w (a3)+,a0                ; 8
        move.l  (a0)+,(a5)              ; 20
        move.l  (a0),(a6)               ; 20
        endm

; lake_places and lake_half: half a line of the next picture. With lake_colours 492 cycles.
lake_half macro
        rept    10
        move.l  (a0)+,(a1)+             ; 20
        move.l  (a2)+,(a1)+             ; 20
        endr
        lea     80(a1),a1               ; 8
        endm
lake_places macro
        movea.w (a4)+,a0                ; 8
        adda.w  d2,a0                   ; 8
        movea.l (a4)+,a2                ; 12
        adda.w  d2,a2                   ; 8
        endm

; lake_raster: interrupt handler, level 6: timer B, two lines before the first one with colours of its own. Sets the colours of
; all lines from there on, opens the border below, and puts half of the next picture together. After the last line it shows the next
; picture if that is complete, sets the colours above the water for the next frame, and waits for that.
;
; Changes:  nothing
; Stack:    60 bytes beyond the exception frame, and lake_vbl comes on top. Has a7 for something else meanwhile
; Memory:   the screen that is not seen; the palette; sync_mode; the video base; lake_state and what else belongs to that
; PAL:      each line is 512 cycles, in step with the video counter
lake_raster:
        move.b  #0,timer_b_control.w
        movem.l d0-d7/a0-a6,-(sp)
        move.l  sp,lake_stack
        movea.l lake_hidden,a0
        movea.l VIEW_SCREEN(a0),a1
        lea     LAKE_MIXED*SCREEN_LINE(a1),a1
        moveq   #0,d2                   ; which half
        move.w  lake_lower(pc),d0       ; is all there that is needed for it?
        cmp.w   lake_making(pc),d0
        scs     lake_early
        tst.w   lake_halves
        beq.s   .left
        moveq   #40,d2
        lea     80(a1),a1
.left:  movea.l lake_shown,a3
        movea.l VIEW_LIGHT(a3),a0
        lea     LIGHT_ARMS(a0),a0
        movem.w (a0),d3-d5
        move.w  d3,d0
        swap    d3
        move.w  d0,d3
        move.w  d4,d0
        swap    d4
        move.w  d0,d4
        move.w  d5,d0
        swap    d5
        move.w  d0,d5
        move.w  #LAKE_MIXED,d6
        sub.w   VIEW_FIRST(a3),d6       ; lines above LAKE_MIXED
        move.w  VIEW_COUNT(a3),d1
        move.w  VIEW_FIRST(a3),d0
        add.w   d0,d0
        lea     VIEW_COLOURS(a3,d0.w),a3
        lea     video_count_low.w,a0
        lea     palette.w,a5
        lea     lake_sources.w,a4
        lea     sync_mode.w,sp
        moveq   #0,d0

.before: cmp.b  (a0),d1                 ; the end of the line before
        bne.s   .before
.sync:  move.b  (a0),d0                 ; 24 cycles
        sub.b   d1,d0
        beq.s   .sync
        neg.w   d0
        lsl.l   d0,d0
        moveq   #2,d0
        moveq   #0,d1
        wait_nops LAKE_ALIGN

; Lines above the water are only below the surface: one colour for all but the hands. 512 cycles.
.upper: subq.w  #1,d6                   ; 4
        bmi.s   .mixed                  ; 8, or 12
        movea.w (a3)+,a0                ; 8
        move.l  (a0),d7                 ; 12
        move.l  d7,(a5)+                ; 12
        move.l  d7,(a5)+
        move.l  d7,(a5)+
        move.l  d7,(a5)+
        lea     -16(a5),a5              ; 8
        moveq   #32,d7                  ; 4
.wait:  dbra    d7,.wait                ; 12, the last one 16
        nop
        nop
        bra.s   .upper                  ; 12

; From here on colours 4 to 15 are those of the arms.
.mixed: lea     8(a5),a6                ; 8
        move.l  d3,(a6)+                ; 12
        move.l  d3,(a6)+
        move.l  d4,(a6)+
        move.l  d4,(a6)+
        move.l  d5,(a6)+
        move.l  d5,(a6)+
        lea     4(a5),a6                ; 8
        move.w  #LAKE_BOTTOM-LAKE_MIXED,d7 ; 8
.line:  lake_colours
        lake_places
        lake_half
        nop
        subq.w  #1,d7                   ; 4
        bne.w   .line                   ; 12

        lake_colours                    ; LAST_LINE
        lake_places
        lake_half
        move.w  #LAKE_LINES-LAKE_BOTTOM-2,d7 ; 8
        nop
        nop
        nop
        move.b  d1,(sp)                 ; 8     60 Hz over its end
        lake_colours
        move.b  d0,(sp)                 ; 8
        lake_places
        lake_half
        nop
.below: lake_colours
        lake_places
        lake_half
        nop
        subq.w  #1,d7
        bne.w   .below

        movea.l lake_stack(pc),sp
; That was the last line. Is the next picture complete?
        tst.b   lake_early
        bne.s   .seen
        addq.w  #1,lake_halves
        cmpi.w  #2,lake_halves
        bcs.s   .seen
        move.w  #1,lake_halves          ; if it is not, the second half is done once more
        move.w  lake_making(pc),d0
        cmp.w   lake_upper(pc),d0
        bhi.s   .seen
        bsr.s   lake_next
.seen:  movea.l lake_shown(pc),a3
        movea.l VIEW_LIGHT(a3),a0
        lea     palette.w,a1
        movem.l (a0),d0-d3
        movem.l d0-d3,(a1)
        lea     16(a1),a1
        lea     LIGHT_ARMS(a0),a0
        clr.w   (a1)+
        move.w  (a0)+,(a1)+
        move.l  (a0),(a1)+
        move.l  #$02000311,(a1)+        ; blood, and its edge
        move.l  #$06320000,(a1)
        bclr    #TIMER_B_BIT,mfp_service_a.w
        movem.l (sp)+,d0-d7/a0-a6
        stop    #$2300                  ; so that lake_vbl finds the CPU asleep
        rte

; lake_next: the picture that was put together is seen from the next frame on. Which one is the next?
;
; Changes:  d0-d1, d7, a3, a5
; Stack:    none beyond the return address
; Interrupts: a part of lake_raster
lake_next:
        clr.w   lake_halves
        move.w  lake_making(pc),lake_picture
        move.l  lake_shown(pc),d0
        movea.l lake_hidden(pc),a3
        move.l  a3,lake_shown
        move.l  d0,lake_hidden
        movea.l d0,a5
        move.l  VIEW_SCREEN(a3),d0
        lsr.l   #8,d0
        move.b  d0,video_base_low.w
        lsr.w   #8,d0
        move.b  d0,video_base_high.w
        move.l  _frclock.w,d7
        sub.l   lake_begun(pc),d7
        addq.l  #3,d7
        lsr.w   #1,d7                   ; the frame that comes and the one after it are for the picture that is seen now
        move.w  d7,lake_making
; New arms?
        tst.w   lake_done
        beq.s   .arms
        move.w  d7,d0
        lsr.w   #1,d0
        cmp.w   lake_layer(pc),d0
        bcs.s   .arms
        move.l  lake_front(pc),d0
        move.l  lake_back(pc),lake_front
        move.l  d0,lake_back
        clr.w   lake_done
.arms:
; Its light.
        moveq   #0,d0
        move.w  d7,d0
        divu.w  #6,d0
        cmpi.w  #FADE_FULL,d0
        bls.s   .level
        moveq   #FADE_FULL,d0
.level: lsl.w   #5,d0                   ; LIGHT_BYTES
        addi.w  #lake_lights,d0
        ext.l   d0
        move.l  d0,VIEW_LIGHT(a5)
        move.w  #LAKE_MIXED,VIEW_FIRST(a5)
        move.w  #((LAKE_MIXED-1)*SCREEN_LINE)&$ff,VIEW_COUNT(a5)
        rts

lake_stack:     ds.l    1
lake_shown:     ds.l    1               ; the view that is seen
lake_hidden:    ds.l    1               ; and the other one
lake_front:     ds.l    1               ; the layer of arms that is put together with the water
lake_back:      ds.l    1               ; and the one that is drawn
lake_begun:     ds.l    1               ; _frclock when it began
lake_halves:    ds.w    1               ; of the next picture that are there
lake_lower:     ds.w    1               ; up to this picture there is all that lake_raster needs for it,
lake_upper:     ds.w    1               ; and what is above the water
lake_early:     ds.w    1               ; .b    whether lake_raster came before that
lake_picture:   ds.w    1               ; the picture that is seen
lake_making:    ds.w    1               ; the next one
lake_layer:     ds.w    1               ; the number of the layer that is drawn or ready
lake_done:      ds.w    1               ; whether that is ready

; lake_frame: all of it. Does not return.
lake_frame:
        move.l  _frclock.w,lake_begun
        clr.w   lake_picture
        move.w  #1,lake_layer           ; both layers are empty
        move.w  #1,lake_done
        move.w  #-1,lake_upper          ; nothing to wait for
.layer: tst.w   lake_done               ; is there one that has not been taken?
        bne.s   .layer
        move.w  lake_making(pc),d0
        lsr.w   #1,d0
        addq.w  #1,d0
        move.w  d0,lake_layer
        bsr.s   lake_draw
        move.w  #1,lake_done
        bra.s   .layer

; lake_draw: a layer, with all arms, from the farthest to the nearest.
;
; Changes:  all registers but a7
; Stack:    20 bytes beyond the return address
; Memory:   the layer at lake_back
lake_draw:
        movea.l lake_back(pc),a0
        lea     LAKE_LAYER_BYTES(a0),a0
        move.l  #LAKE_LAYER_BYTES,d1
        jsr     memory_clear
        move.w  lake_layer(pc),d7
        cmpi.w  #LAKE_LAST,d7
        bls.s   .number
        move.w  #LAKE_LAST,d7
.number: lea    lake_tables+LAKE_ARMS,a5
        moveq   #LAKE_ARM_COUNT-1,d6
.arm:   movem.l d6-d7/a5,-(sp)
        bsr.s   lake_draw_arm
        movem.l (sp)+,d6-d7/a5
        lea     ARM_BYTES(a5),a5
        dbra    d6,.arm
        rts

; lake_draw_arm: an arm and its reflection.
;
; In:       a5.l  the arm; d7.w  the layer
; Changes:  d0-d6, a0-a4, a6
; Stack:    16 bytes beyond the return address
lake_draw_arm:
        move.w  d7,d5                   ; where it is in its movement
        cmpi.w  #LAKE_STOPS,d5
        bls.s   .moves
        move.w  #LAKE_STOPS,d5
.moves: move.w  d5,d0
        sub.w   ARM_RISES(a5),d0
        bhi.s   .there
        rts
.there: cmpi.w  #33,d0
        bls.s   .rising
        moveq   #33,d0
.rising: add.w  d0,d0
        lea     lake_tables+LAKE_RISE,a0
        move.w  (a0,d0.w),d6
        move.w  ARM_SIZE(a5),d1
        mulu.w  #SIZE_BYTES,d1
        lea     lake_sizes(pc),a6
        adda.w  d1,a6
        mulu.w  SIZE_RISES(a6),d6
        lsr.l   #8,d6                   ; lines that are out of the water
        move.w  d5,d0
        mulu.w  #9,d0
        add.w   ARM_SWAY(a5),d0
        lsr.w   #2,d0
        andi.w  #63,d0
        lea     lake_tables+LAKE_SWAY,a0
        move.b  (a0,d0.w),d0
        ext.w   d0
        muls.w  d6,d0
        asr.l   #8,d0
        add.w   d0,d6
        cmp.w   SIZE_LINES(a6),d6
        bls.s   .lines
        move.w  SIZE_LINES(a6),d6
.lines: tst.w   d6
        beq.w   .none
; Its picture.
        move.w  d7,d0
        sub.w   ARM_TURNS(a5),d0
        bcs.s   .pose
        cmpi.w  #LAKE_TURNS-1,d0
        bls.s   .turns
        moveq   #LAKE_TURNS-1,d0
.turns: addq.w  #LAKE_POSES,d0
        bra.s   .picture
.pose:  move.w  d5,d0
        mulu.w  #143,d0
        add.w   ARM_POSE(a5),d0
        lsr.w   #8,d0
        andi.w  #LAKE_POSES-1,d0
.picture:
        move.w  ARM_SIZE(a5),d1
        mulu.w  #LAKE_KINDS,d1
        add.w   ARM_KIND(a5),d1
        mulu.w  #LAKE_PICTURES,d1
        add.w   d1,d0
        lsl.w   #3,d0
        lea     LAKE_DIRECTORY,a0
        adda.w  d0,a0
        movea.l (a0)+,a4                ; a4.l  the picture
        move.l  (a0),-(sp)              ; and its shape
        move.l  a6,-(sp)
        move.w  ARM_LINE(a5),d0
        mulu.w  #LAKE_LINE,d0
        movea.l lake_back(pc),a6
        adda.l  d0,a6
        adda.w  ARM_COLUMN(a5),a6       ; a6.l  the line it stands in
        movea.l a6,a3
        move.w  d6,d0
        mulu.w  #LAKE_LINE,d0
        suba.l  d0,a3                   ; a3.l  its first line

        move.l  d6,-(sp)
        movea.l a4,a2
        moveq   #0,d2
.span:  movea.l a4,a0
        adda.w  (a2)+,a0
        move.b  (a2)+,d2
        lea     (a3,d2.w),a1
        move.b  (a2)+,d2
        lea     8*LAKE_LINE(a3),a3
        subq.w  #8,d6
        bmi.s   .last
        beq.s   .full
        move.w  lake_span_jumps(pc,d2.w),d2
        jsr     lake_span_jumps(pc,d2.w)
        moveq   #0,d2
        bra.s   .span
.full:  move.w  lake_span_jumps(pc,d2.w),d2
        jsr     lake_span_jumps(pc,d2.w)
        bra.s   .drawn
.last:  neg.w   d6                      ; lines that are missing
        mulu.w  lake_span_sizes(pc,d2.w),d6
        add.w   lake_span_jumps(pc,d2.w),d6
        jsr     lake_span_jumps(pc,d6.w)
.drawn: move.l  (sp)+,d6
        movea.l (sp)+,a3
        movea.l (sp)+,a4
        bra.w   lake_reflect
.none:  rts

; For 0 to 4 columns: bytes of code for a line,
lake_span_sizes: dc.w   0,12,20,28,36
; where the code for 8 lines begins,
lake_span_jumps:
        dc.w    lake_span0-lake_span_jumps
        dc.w    lake_span1-lake_span_jumps
        dc.w    lake_span2-lake_span_jumps
        dc.w    lake_span3-lake_span_jumps
        dc.w    lake_span4-lake_span_jumps

; and 8 lines of it.
lake_word macro
        move.l  (a1),d0                 ; 12
        and.l   (a0)+,d0                ; 16
        or.l    (a0)+,d0                ; 16
        move.l  d0,(a1)+                ; 12
        endm
lake_span macro
        rept    8
        rept    \1
        lake_word
        endr
        lea     LAKE_LINE-4*(\1)(a1),a1 ; 8
        endr
        endm
lake_span0: rts
lake_span1: lake_span 1
        rts
lake_span2: lake_span 2
        rts
lake_span3: lake_span 3
        rts
lake_span4: lake_span 4
        rts

; lake_reflect: an arm in the water: upside down, half as high, in every other line, black.
;
; In:       a4.l  its shape; a3.l  its size; a6.l  the line it stands in; d6.w  how many of its lines are out of the water;
;           d7.w  the layer; a5.l  the arm
; Changes:  d0-d6, a0-a2, a6
; Stack:    none beyond the return address
lake_reflect:
        move.w  d6,d3
        mulu.w  #35,d3
        lsr.w   #7,d3                   ; lines
        move.w  #LAKE_MIXEDS+1,d0       ; and no more than there are
        sub.w   ARM_LINE(a5),d0
        lsr.w   #1,d0
        cmp.w   d0,d3
        bls.s   .fits
        move.w  d0,d3
.fits:  subq.w  #1,d3
        bmi.s   .none
        moveq   #0,d4                   ; the line of the arm, from its last one on upwards
        move.w  d6,d4
        swap    d4
        subi.l  #65536/64,d4
        move.l  #230*65536/64,d5        ; from one to the next
        move.w  SIZE_SHIFT(a3),d6
        lea     lake_ripple(pc),a2      ; where its wave is
        moveq   #7,d0
        moveq   #0,d1
        sub.w   d7,d1
        and.w   d1,d0
        lsr.w   #1,d0
        bcc.s   .even
        lea     lake_ripple1-lake_ripple(a2),a2
.even:  add.w   d0,d0
        adda.w  d0,a2
        move.w  SIZE_REFLECT(a3),d0
        jmp     lake_reflect1(pc,d0.w)
.none:  rts

; \1 columns. For each line 72 cycles, 56 for a column in which something is, 28 for the others.
lake_reflected macro
.line\@: move.l d4,d0
        swap    d0
        sub.l   d5,d4
        add.w   (a2)+,d0
        lsl.w   d6,d0
        lea     (a4,d0.w),a0
        movea.l a6,a1
        rept    \1
        move.w  (a0)+,d0
        beq.s   *+10
        or.w    d0,(a1)
        not.w   d0
        and.w   d0,2(a1)
        addq.l  #4,a1
        endr
        lea     2*LAKE_LINE(a6),a6
        dbra    d3,.line\@
        rts
        endm
lake_reflect1:  lake_reflected 1
lake_reflect2:  lake_reflected 2
lake_reflect3:  lake_reflected 3
lake_reflect4:  lake_reflected 4

; Every other step of a wave with 8, from an even one on and from an odd one on, for as many lines as an arm has.
lake_ripple:    rept    8
        dc.w    0,2,0,-2
        endr
lake_ripple1:   rept    8
        dc.w    1,1,-1,-1
        endr
