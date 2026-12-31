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

; What belongs to a picture: there are three, the one that is seen, the one that is put together, and the one after that.
VIEW_PICTURE    equ     0               ; .w    its number
VIEW_FIRST      equ     2               ; .w    the first line with colours of its own
VIEW_LIGHT      equ     4               ; .l    its step of light
VIEW_SKY        equ     8               ; .l    colours 0 to 7 above that line
VIEW_SCREEN     equ     12              ; .l
VIEW_FRONT      equ     16              ; .l    its arms
VIEW_BAND       equ     20              ; .w    the first line of LAKE_BAND in which there are both surface and picture
VIEW_STATE      equ     22              ; .w    8 for each screen: its place in lake_states
VIEW_PULL       equ     24              ; .w    by how many lines the hands are lower
VIEW_SOURCES    equ     26              ; from LAKE_MIXED on for each line .w the water, .l the arms
VIEW_COLOURS    equ     VIEW_SOURCES+6*LAKE_MIXEDS ; and a word: where its four colours are
VIEW_MURK       equ     VIEW_COLOURS+2*LAKE_MIXEDS ; above it below the surface a long for each line, twice its colour; -1 before 126
VIEW_MASKS      equ     VIEW_MURK+4*(LAKE_MIXED+1) ; the band: for 20 lines, the first 4 above it, a bit for each pixel that is still
VIEW_WATER      equ     VIEW_MASKS+20*40 ; the picture. Then its lines, the water
VIEW_ARMS       equ     VIEW_WATER+LAKE_BAND*LAKE_LINE ; and the arms
VIEW_BYTES      equ     VIEW_ARMS+LAKE_BAND*LAKE_LINE
LAKE_BAND       equ     16

; Below $8000 a word is enough for an address.
lake_mirror     equ     $1000           ; the sky with two planes, a long for 16 pixels
LAKE_LINE       equ     80
lake_ramp       equ     lake_mirror+LAKE_HORIZON*LAKE_LINE ; the water's colours, 4 for each step of brightness
lake_murk       equ     lake_ramp+8*LAKE_STEPS ; eight times the same, from black to the brightest red
lake_lights     equ     lake_murk+16*8
lake_rows       equ     lake_lights+16*LIGHT_BYTES ; where each line is in lake_mirror
lake_views      equ     lake_rows+2*LAKE_HORIZON
lake_wave       equ     lake_views+3*VIEW_BYTES ; for each phase and line two bytes: line of the sky, step of brightness
lake_wave2      equ     lake_wave+2*LAKE_PHASES*LAKE_WATERS ; and a byte that is added to the line
lake_reversed   equ     lake_wave2+LAKE_PHASES*LAKE_WATERS ; for each byte the same with its bits the other way round
lake_tables     equ     lake_reversed+256

LAKE_SCREENS    equ     effect_memory
LAKE_SCREEN_BYTES equ   LAKE_LINES*SCREEN_LINE
LAKE_LAYERS     equ     LAKE_SCREENS+2*LAKE_SCREEN_BYTES ; the arms: a long for 16 pixels
LAKE_LAYER_BYTES equ    LAKE_MIXEDS*LAKE_LINE
LAKE_GRIPS      equ     LAKE_LAYERS+2*LAKE_LAYER_BYTES ; the hands, the left one and the right one
GRIP_COLUMNS    equ     9
GRIP_LINES      equ     176
GRIP_BYTES      equ     2*2*GRIP_COLUMNS*GRIP_LINES
; As long as there are arms:
LAKE_KINDS      equ     3
LAKE_DIRECTORY  equ     LAKE_GRIPS+2*GRIP_BYTES ; for each size, kind and picture of an arm .l where it is, .l and its shape
LAKE_SHAPES     equ     LAKE_DIRECTORY+8*4*LAKE_KINDS*LAKE_PICTURES
LAKE_SHAPE_BYTES equ    LAKE_KINDS*LAKE_PICTURES*(2*31+4*52+8*78+8*108)
LAKE_SPRITES    equ     LAKE_SHAPES+LAKE_SHAPE_BYTES
LAKE_SPRITE_BYTES equ   112000
LAKE_TURNED     equ     LAKE_SPRITES+LAKE_SPRITE_BYTES ; an arm the other way round, while they are made
LAKE_ART        equ     LAKE_TURNED+4*4*104
; And after them:
LAKE_SCREENS2   equ     (LAKE_DIRECTORY+255)&-256 ; four screens
LAKE_LAYERS2    equ     LAKE_SCREENS2+4*LAKE_SCREEN_BYTES ; layers with arms and hands
LAKE_VARIANTS   equ     8
LAKE_ONLY       equ     LAKE_LAYERS2+LAKE_VARIANTS*LAKE_LAYER_BYTES ; one with nothing but hands, which has some more lines above
LAKE_ONLY_MORE  equ     5
LAKE_LATER      equ     LAKE_ONLY+LAKE_LAYER_BYTES+LAKE_ONLY_MORE*LAKE_LINE
        ifgt    LAKE_LATER-LAKE_ART-LAKE_ART_BYTES
LAKE_MEMORY     equ     (LAKE_LATER-effect_memory+3)&-4
        else
LAKE_MEMORY     equ     (LAKE_ART+LAKE_ART_BYTES-effect_memory+3)&-4
        endc
; Where the tune of the demo was:
lake_clean      equ     lake_spare      ; what is above LAKE_MIXED without any hands
lake_under      equ     lake_clean+LAKE_MIXED*SCREEN_LINE ; for each screen what the surface covers there
LAKE_UNDER_BYTES equ    LAKE_BAND*SCREEN_LINE
LAKE_SPARE_BYTES equ    LAKE_MIXED*SCREEN_LINE+6*LAKE_UNDER_BYTES

; Pictures
LAKE_GRABS      equ     1128/2          ; the first hand takes hold,
LAKE_GRABS2     equ     1168/2          ; the second one,
LAKE_PULLS      equ     1240/2          ; they pull for the first time, and then again and again
LAKE_PULL       equ     52/2
LAKE_PULL_COUNT equ     6
LAKE_UNDER      equ     1560/2          ; and here you are below
LAKE_BUILT      equ     600             ; there have to be all variants of the hands
HAND_TOP        equ     30              ; the first line of the left hand,
HAND_TOP2       equ     58              ; and of the right one
LAKE_DEEPEST    equ     284             ; where the surface is before
LAKE_ABOVE      equ     6               ; so far above its line the band begins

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

; lake_tune: the tune of this part, to lake_song. It is packed as differences, and one byte of every four after the other:
; tuneColumns in tools/sound/tune.ts.
;
; Changes:  d0-d3, a0-a3
; Stack:    none beyond the return address
; Memory:   lake_song; effect_memory as a place to unpack it
lake_tune:
        lea     tune_words_there,a0
        lea     tune_bytes_there,a2
        lea     effect_memory,a1
        jsr     unpack
        lea     effect_memory,a0
        lea     lake_song,a1
        rept    TUNE_HEADER/4
        move.l  (a0)+,(a1)+
        endr
        moveq   #0,d0
        moveq   #4-1,d2
.column: lea    (a1),a2
        move.w  #(LAKE_SONG_BYTES-TUNE_HEADER)/4-1,d1
.byte:  add.b   (a0)+,d0                ; 8
        move.b  d0,(a2)                 ; 8
        addq.l  #4,a2                   ; 8
        dbra    d1,.byte                ; 12
        addq.l  #1,a1
        dbra    d2,.column
        lea     lake_song,a0
        jmp     music_prepare

; lake_init: everything that is only moved about or worked out once.
;
; In:       a5.l  its memory: effect_memory
; Out:      a0, a1  as the contract says
; Changes:  all other registers but a7
; Stack:    24 bytes beyond the return address
; Memory:   its own, lake_mirror and what follows, the variables of this file, timer B
lake_init:
        jsr     music_stop              ; the tune of the demo is over, and is not to begin again
        bsr.w   lake_tune
        lea     lake_words_there,a0
        lea     lake_bytes_there,a2
        lea     LAKE_ART,a1
        jsr     unpack
        lea     lake_tables,a1
        jsr     unpack
        bclr    #3,mfp_vectors.w        ; interrupts of the MFP end by themselves from now on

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
        bsr.w   lake_grips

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
        move.l  d1,(a1)+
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

; Two views, both black.
        lea     lake_views.w,a5
        move.l  a5,lake_shown
        clr.w   VIEW_STATE(a5)
        bsr.w   .black
        lea     VIEW_BYTES(a5),a5
        move.l  a5,lake_hidden
        move.w  #8,VIEW_STATE(a5)
        bsr.w   .black
        move.l  #LAKE_SCREENS+LAKE_SCREEN_BYTES,VIEW_SCREEN(a5)
        move.w  #1,VIEW_PICTURE(a5)
        lea     VIEW_BYTES(a5),a5
        move.l  a5,lake_third
        move.l  #LAKE_LAYERS,lake_front
        move.l  #LAKE_LAYERS+LAKE_LAYER_BYTES,lake_back
        clr.w   lake_halves
        clr.w   lake_upper              ; that is not to be seen before lake_frame says so
        clr.w   lake_sinks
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

; A view of the first screen, black. Changes d0, a0.
.black: clr.w   VIEW_PICTURE(a5)
        move.w  #LAKE_MIXED,VIEW_FIRST(a5)
        move.l  #lake_lights,VIEW_LIGHT(a5)
        move.l  #lake_lights,VIEW_SKY(a5)
        move.l  #LAKE_SCREENS,VIEW_SCREEN(a5)
        move.l  #LAKE_LAYERS,VIEW_FRONT(a5)
        clr.w   VIEW_PULL(a5)
        lea     VIEW_COLOURS(a5),a0
        move.w  #LAKE_MIXEDS-1,d0
.line:  move.w  #lake_murk,(a0)+
        dbra    d0,.line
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
        lea     lake_wave,a1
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
        lea     LAKE_TURNED,a1
        bsr.s   lake_turn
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

; lake_turn: a picture the other way round.
;
; In:       a0.l  the picture, in columns; d6.w  how many; d5.w  lines; a1.l  where to
; Changes:  d0-d3, a0, a1, a4
; Stack:    none beyond the return address
lake_turn:
        lea     lake_reversed,a4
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

; lake_grips: LAKE_GRIPS. Changes d0-d3, d5, d6, a0, a1, a4.
lake_grips:
        lea     LAKE_ART_HAND,a0
        lea     LAKE_GRIPS,a1
        move.w  #GRIP_BYTES/4-1,d0
.copy:  move.l  (a0)+,(a1)+
        dbra    d0,.copy
        lea     LAKE_ART_HAND,a0
        moveq   #GRIP_COLUMNS,d6
        move.w  #GRIP_LINES,d5
        bra.s   lake_turn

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

; lake_list: which lines and colours a picture has from LAKE_MIXED on.
;
; In:       a5.l  the view: VIEW_PICTURE, VIEW_LIGHT, VIEW_FRONT; d4.w  how many times four lines of the water, less 1
; Changes:  d0-d4, a0-a4
; Stack:    none beyond the return address
; Interrupts: a part of lake_vbl: takes always the same time for the same d4, as all multiplications have the number that their
;           time depends on in the instruction
lake_list:
        movea.l VIEW_LIGHT(a5),a0
        move.w  LIGHT_STEPS(a0),d3
        lea     LIGHT_BETWEEN(a0),a0
        move.w  a0,d0
        lea     VIEW_SOURCES(a5),a4
        lea     VIEW_COLOURS(a5),a3
        lea     lake_rows+2*LAKE_MIXED,a2
        move.l  VIEW_FRONT(a5),d1
        moveq   #LAKE_LINE,d2
; Lines of the sky are what they are.
        rept    LAKE_HORIZON-LAKE_MIXED
        move.w  (a2)+,(a4)+
        move.l  d1,(a4)+
        add.l   d2,d1
        move.w  d0,(a3)+
        endr
; For the water both waves say which one it is, and the first one how bright.
        move.w  VIEW_PICTURE(a5),d0
        muls.w  #LAKE_SPEED,d0
        lsr.w   #8,d0
        andi.w  #LAKE_PHASES-1,d0
        mulu.w  #2*LAKE_WATERS,d0
        lea     lake_wave,a0
        adda.l  d0,a0
        move.w  VIEW_PICTURE(a5),d0
        mulu.w  #LAKE_SPEED2,d0
        lsr.w   #8,d0
        andi.w  #LAKE_PHASES-1,d0
        mulu.w  #LAKE_WATERS,d0
        lea     lake_wave2,a1
        adda.l  d0,a1
        lea     lake_rows.w,a2
        addi.w  #lake_ramp,d3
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
        move.w  d0,(a3)+                ; 8
        endr
        dbra    d4,.water
        rts

; lake_vbl: interrupt handler, level 4, once per frame. Counts the frame, plays the music, writes down for lake_raster what the next
; picture consists of, opens the border above, and starts the timer that calls lake_raster. That one leaves the CPU in stop.
;
; It has to wait for the border anyway. What it does before that always takes the same time, also if it is done already.
;
; Changes:  nothing
; Stack:    68 bytes beyond the exception frame
; Memory:   _frclock, sync_mode, timer B, the view that is not seen, what music_tick changes
; PAL:      the border opens in line 33. Measured in Hatari: with LAKE_DELAY from 307 to 310
LAKE_DELAY      equ     308
lake_vbl:
        movem.l d0-d7/a0-a6,-(sp)
        addq.l  #1,_frclock.w
        jsr     music_tick
        movea.l lake_hidden(pc),a5
        moveq   #LAKE_WATERS/4-1,d4
        bsr.w   lake_list
        lea     shift_mode.w,a0
        lea     sync_mode.w,a1
        moveq   #2,d0
        moveq   #0,d1
        open_top LAKE_DELAY
.done:  move.b  #0,timer_b_control.w
        move.b  #LAKE_MIXED-2,timer_b_data.w ; so many lines end before two before that one
        move.b  #COUNT_LINES,timer_b_control.w
        movem.l (sp)+,d0-d7/a0-a6
        rte

; lake_sinking: the same handler, for when you are pulled down. The program makes the lists itself, as it has nothing else to do,
; and has a6 for nothing: from the surface on lake_murk_line sets the colour of the blood in every line above LAKE_MIXED.
;
; Changes:  a6.l  where these colours are
; Stack:    40 bytes beyond the exception frame
; Memory:   _frclock, sync_mode, timer B, what music_tick changes
; PAL:      the border opens in line 33. Measured in Hatari: with LAKE_DELAY2 from 1357 to 1361
LAKE_DELAY2     equ     1359
lake_sinking:
        movem.l d0-d5/a0-a3,-(sp)
        addq.l  #1,_frclock.w
        jsr     music_tick
        movea.l lake_shown(pc),a2
        lea     shift_mode.w,a0
        lea     sync_mode.w,a1
        moveq   #2,d0
        moveq   #0,d1
        open_top LAKE_DELAY2
.done:  move.b  #0,timer_b_control.w
        move.w  VIEW_FIRST(a2),d0
        lea     VIEW_MURK(a2),a6
        move.l  #lake_murk_line,d1
        cmpi.w  #LAKE_MIXED-2,d0
        bcs.s   .line
        bhi.s   .last
        addq.l  #4,a6                   ; the end of the list, which it does not come across
        move.l  #lake_raster_murk,d1
        bra.s   .line
.last:  moveq   #LAKE_MIXED-2,d0
        move.l  #lake_raster,d1
.line:  move.l  d1,timer_b_vector.w
        move.b  d0,timer_b_data.w       ; so many lines end before the first one
        move.b  #COUNT_LINES,timer_b_control.w
        move.b  #1,timer_b_data.w       ; and then it is every one
        add.w   d0,d0
        add.w   d0,d0
        adda.w  d0,a6
        movem.l (sp)+,d0-d5/a0-a3
        rte

; lake_murk_line: interrupt handler, level 6: timer B, at the end of a line below the surface, above LAKE_MIXED. Colours 0 to 7 of the
; next one are all the same.
;
; Changes:  a6.l  goes on
; Stack:    none beyond the exception frame
; Memory:   the palette
; Takes:    184 cycles with the exception
lake_murk_line:
        move.l  (a6),palette.w          ; 24
        move.l  (a6),palette+4.w        ; 24
        move.l  (a6),palette+8.w        ; 24
        move.l  (a6)+,palette+12.w      ; 24
        tst.w   (a6)                    ; 8
        bmi.s   .last                   ; 8
        rte                             ; 20
.last:  addq.l  #4,a6
        move.l  #lake_raster_murk,timer_b_vector.w
        rte

LAKE_ALIGN      equ     38              ; nops until the end of the line. Measured in Hatari: with 34 to 43 the border below opens and all colours are in time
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
; Memory:   the screen that is not seen; the palette; sync_mode; the video base; what says which picture is next
; PAL:      each line is 512 cycles, in step with the video counter
lake_raster:
        move.b  #0,timer_b_control.w
        movem.l d0-d7/a0-a6,-(sp)
        moveq   #0,d6
        movea.l lake_shown(pc),a6
        cmpi.w  #LAKE_MIXED-1,VIEW_FIRST(a6)
        bne.s   lake_raster_begin
        moveq   #-1,d6                  ; the last line above LAKE_MIXED is the first one below the surface
        lea     VIEW_MURK+4*LAKE_MIXED(a6),a6
        bra.s   lake_raster_begin
; lake_raster_murk: the same if these two lines are below the surface. a6.l is where their colours are.
lake_raster_murk:
        move.l  (a6),palette.w
        move.l  (a6),palette+4.w
        move.l  (a6),palette+8.w
        move.l  (a6)+,palette+12.w
        move.b  #0,timer_b_control.w
        movem.l d0-d7/a0-a6,-(sp)
        moveq   #-1,d6
lake_raster_begin:
        move.l  sp,lake_stack
        movea.l lake_hidden(pc),a4
        movea.l VIEW_SCREEN(a4),a1
        lea     LAKE_MIXED*SCREEN_LINE(a1),a1
        lea     VIEW_SOURCES(a4),a4
        moveq   #0,d2                   ; which half
        tst.w   lake_halves
        beq.s   .left
        moveq   #40,d2
        lea     80(a1),a1
.left:  movea.l lake_shown(pc),a3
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
        lea     VIEW_COLOURS(a3),a3
        lea     video_count_low.w,a0
        lea     palette.w,a5
        lea     sync_mode.w,sp
        moveq   #0,d0
        move.w  #((LAKE_MIXED-1)*SCREEN_LINE)&$ff,d1

.before: cmp.b  (a0),d1                 ; the end of the line before
        bne.s   .before
        tst.w   d6
        beq.s   .sync
        move.l  (a6),d6                 ; there is some time until the next one begins
        move.l  d6,(a5)+
        move.l  d6,(a5)+
        move.l  d6,(a5)+
        move.l  d6,(a5)
        lea     -12(a5),a5
.sync:  move.b  (a0),d0                 ; 24 cycles
        sub.b   d1,d0
        beq.s   .sync
        neg.w   d0
        lsl.l   d0,d0
        moveq   #2,d0
        moveq   #0,d1
        wait_nops LAKE_ALIGN

; From here on colours 4 to 15 are those of the arms.
        lea     8(a5),a6                ; 8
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
; That was the last line. The next two are fetched as well, from whatever follows the screen: black.
        moveq   #0,d0
        moveq   #0,d1
        moveq   #0,d2
        moveq   #0,d3
        moveq   #0,d4
        moveq   #0,d5
        moveq   #0,d6
        moveq   #0,d7
        movem.l d0-d7,palette.w
; Is the next picture complete?
        tst.w   deep_begins
        bne.w   deep_seen
        addq.w  #1,lake_halves
        cmpi.w  #2,lake_halves
        bcs.s   .seen
        move.w  #1,lake_halves          ; if it is not, the second half is done once more
        movea.l lake_hidden(pc),a3
        move.w  VIEW_PICTURE(a3),d0
        cmp.w   lake_upper(pc),d0
        bhi.s   .seen
        bsr.s   lake_next
.seen:  moveq   #1100/12,d0             ; until those two lines are over
.over:  dbra    d0,.over
        movea.l lake_shown(pc),a3
        movea.l VIEW_SKY(a3),a0
        lea     palette.w,a1
        movem.l (a0),d0-d3
        movem.l d0-d3,(a1)
        lea     16(a1),a1
        movea.l VIEW_LIGHT(a3),a0
        lea     LIGHT_ARMS(a0),a0
        clr.w   (a1)+
        move.w  (a0)+,(a1)+
        move.l  (a0),(a1)+
        move.l  #$02000311,(a1)+        ; blood, and its edge
        move.l  #$06320000,(a1)
        movem.l (sp)+,d0-d7/a0-a6
        stop    #$2300                  ; so that lake_vbl finds the CPU asleep
        rte

; lake_next: the picture that was put together is seen from the next frame on. Which one is the next?
;
; Changes:  d0-d3, d7, a3-a5
; Stack:    4 bytes beyond the return address
; Interrupts: a part of lake_raster
lake_next:
        tst.w   lake_sinks
        bne.s   .sinks
        move.l  lake_shown(pc),a5
        bsr.s   .show
        move.l  a5,lake_hidden
        move.l  _frclock.w,d7
        sub.l   lake_begun(pc),d7
        addq.l  #3,d7
        lsr.w   #1,d7                   ; the frame that comes and the one after it are for the picture that is seen now
; New arms?
        tst.w   lake_done
        beq.s   lake_describe
        move.w  d7,d0
        lsr.w   #1,d0
        cmp.w   lake_layer(pc),d0
        bcs.s   lake_describe
        move.l  lake_front(pc),d0
        move.l  lake_back(pc),lake_front
        move.l  d0,lake_back
        clr.w   lake_done
        bra.s   lake_describe
; The program has described it already?
.sinks: tst.w   lake_ready
        beq.s   .none
        move.l  lake_shown(pc),d0
        bsr.s   .show
        move.l  lake_third(pc),lake_hidden
        move.l  d0,lake_third
        clr.w   lake_ready
.none:  rts
; lake_hidden is seen from now on. Changes d1, a3; a3.l is that.
.show:  clr.w   lake_halves
        movea.l lake_hidden(pc),a3
        move.l  a3,lake_shown
        move.w  VIEW_PICTURE(a3),lake_picture
        move.l  VIEW_SCREEN(a3),d1
        lsr.l   #8,d1
        move.b  d1,video_base_low.w
        lsr.w   #8,d1
        move.b  d1,video_base_high.w
        rts

; lake_describe: light, arms and hands of a picture.
;
; In:       d7.w  its number; a5.l  the view; a3.l  that of the picture before it
; Changes:  d0-d3, a4
; Stack:    none beyond the return address
; Interrupts: a part of lake_raster
lake_describe:
        move.w  d7,VIEW_PICTURE(a5)
        move.w  #LAKE_MIXED,VIEW_FIRST(a5)
; It gets light, and later darker again.
        moveq   #0,d0
        move.w  d7,d0
        divu.w  #6,d0
        cmpi.w  #FADE_FULL,d0
        bls.s   .level
        moveq   #0,d0
        move.w  d7,d0
        subi.w  #LAKE_GRABS,d0
        bcs.s   .light
        divu.w  #20,d0
        cmpi.w  #8,d0
        bls.s   .dusk
        moveq   #8,d0
.dusk:  addq.w  #FADE_FULL,d0
        bra.s   .level
.light: moveq   #FADE_FULL,d0
.level: lsl.w   #5,d0                   ; LIGHT_BYTES
        addi.w  #lake_lights,d0
        ext.l   d0
        move.l  d0,VIEW_LIGHT(a5)
        move.l  d0,VIEW_SKY(a5)
; d0.w  what the hands look like
        move.w  d7,d0
        subi.w  #LAKE_GRABS,d0
        bcs.s   .none
        addq.w  #1,d0
        cmpi.w  #3,d0
        bls.s   .hands
        subi.w  #LAKE_GRABS2-LAKE_GRABS-3,d0
        cmpi.w  #3,d0
        bgt.s   .one
        moveq   #3,d0
        bra.s   .hands
.one:   cmpi.w  #6,d0
        bls.s   .hands
        moveq   #0,d0
        move.w  d7,d0
        subi.w  #LAKE_PULLS,d0
        bcs.s   .both
        divu.w  #LAKE_PULL,d0
        cmpi.w  #LAKE_PULL_COUNT,d0
        bcc.s   .both
        swap    d0
        cmpi.w  #9,d0
        bcc.s   .both
        move.b  lake_pulls(pc,d0.w),d0
        bra.s   .hands
.none:  moveq   #0,d0
        bra.s   .hands
.both:  moveq   #6,d0
; There are one or two screens for that. Not the one that has just been put together.
.hands: lsl.w   #3,d0
        lea     lake_variants(pc,d0.w),a4
        move.l  (a4)+,d1
        bne.s   .front
        move.l  lake_front(pc),d1
.front: move.l  d1,VIEW_FRONT(a5)
        moveq   #0,d1
        move.b  (a4)+,d1
        move.w  d1,VIEW_PULL(a5)
        move.b  (a4)+,d1
        cmp.w   VIEW_STATE(a3),d1
        bne.s   .screen
        move.b  (a4),d1
.screen: move.w d1,VIEW_STATE(a5)
        lea     lake_states(pc,d1.w),a4
        move.l  (a4),VIEW_SCREEN(a5)
        rts
; What a pull looks like: variants from picture to picture.
lake_pulls:     dc.b    6,7,8,8,7,7,7,7,7,0
; For each variant: .l its layer, 0 for lake_front; .b by how much the hands are lower; .b, .b its screens, 8 for each
lake_variant macro
        dc.l    \1
        dc.b    \2,8*(\3),8*(\4),0
        endm
lake_variants:
        lake_variant 0,0,0,1
        lake_variant LAKE_LAYERS2,0,2,2                         ; 1     the left one comes
        lake_variant LAKE_LAYERS2+LAKE_LAYER_BYTES,0,3,3        ; 2
        lake_variant LAKE_LAYERS2+2*LAKE_LAYER_BYTES,0,4,5      ; 3     is there
        lake_variant LAKE_LAYERS2+3*LAKE_LAYER_BYTES,0,0,0      ; 4     the right one comes
        lake_variant LAKE_LAYERS2+4*LAKE_LAYER_BYTES,0,1,1      ; 5
        lake_variant LAKE_LAYERS2+5*LAKE_LAYER_BYTES,0,2,3      ; 6     is there
        lake_variant LAKE_LAYERS2+6*LAKE_LAYER_BYTES,3,4,5      ; 7     they pull
        lake_variant LAKE_LAYERS2+7*LAKE_LAYER_BYTES,5,0,1      ; 8
; For each screen: .l where it is; .w, .w the first line of which there is something in lake_under, and how many
lake_states:
        dc.l    LAKE_SCREENS,0
        dc.l    LAKE_SCREENS+LAKE_SCREEN_BYTES,0
        dc.l    LAKE_SCREENS2,0
        dc.l    LAKE_SCREENS2+LAKE_SCREEN_BYTES,0
        dc.l    LAKE_SCREENS2+2*LAKE_SCREEN_BYTES,0
        dc.l    LAKE_SCREENS2+3*LAKE_SCREEN_BYTES,0

lake_stack:     ds.l    1
lake_shown:     ds.l    1               ; the view that is seen
lake_hidden:    ds.l    1               ; the one that is put together
lake_third:     ds.l    1               ; and the one after that
lake_front:     ds.l    1               ; the layer of arms that is put together with the water
lake_back:      ds.l    1               ; and the one that is drawn
lake_begun:     ds.l    1               ; _frclock when it began
lake_halves:    ds.w    1               ; of the next picture that are there
lake_upper:     ds.w    1               ; the last picture of which there is all that is above LAKE_MIXED
lake_sinks:     ds.w    1               ; whether the program describes the pictures
lake_ready:     ds.w    1               ; whether there is one that has not been taken
lake_picture:   ds.w    1               ; the picture that is seen
lake_layer:     ds.w    1               ; the number of the layer that is drawn or ready
lake_done:      ds.w    1               ; whether that is ready

; lake_frame: all of it. Does not return.
lake_frame:
        move.l  _frclock.w,lake_begun
        lea     lake_song,a0
        jsr     music_play              ; from now on what was the tune is lake_spare
        move.w  #1,lake_layer           ; both layers are empty
        move.w  #1,lake_done
        move.w  #-1,lake_upper          ; nothing to wait for
.layer: tst.w   lake_done               ; is there one that has not been taken?
        bne.s   .layer
        movea.l lake_hidden(pc),a0
        move.w  VIEW_PICTURE(a0),d0
        lsr.w   #1,d0
        addq.w  #1,d0
        cmpi.w  #LAKE_LAST+1,d0
        bhi.s   .still
        move.w  d0,lake_layer
        bsr.w   lake_draw
        move.w  #1,lake_done
        bra.s   .layer
; They do not move any more. Everything with hands is made now.
.still: bsr.s   lake_build
        bsr.w   deep_moon               ; what will be seen from below
        bsr.w   lake_sink
        bra.w   deep_frame

; lake_wait: until a picture is seen: its number is in d0.w.
lake_wait:
        cmp.w   lake_picture(pc),d0
        bhi.s   lake_wait
        rts

; lake_build: the layers and screens of lake_variants. Those that are seen are done when others are.
;
; Changes:  all registers but a7
; Stack:    16 bytes beyond the return address
lake_build:
        lea     LAKE_SCREENS,a0
        lea     lake_clean,a1
        move.w  #LAKE_MIXED*SCREEN_LINE/32-1,d0
        bsr.w   lake_copy
        lea     LAKE_LAYERS2,a2
        lea     lake_layer_hands(pc),a6
.layer: movea.l a2,a1
        movea.l lake_front(pc),a0
        move.w  #LAKE_LAYER_BYTES/32-1,d0
        bsr.w   lake_copy
        movem.w (a6)+,d3-d5
        move.w  #LAKE_MIXED,d6
        move.w  #LAKE_MIXEDS,d7
        lea     lake_hand_column(pc),a3
        bsr.w   lake_hands
        lea     LAKE_LAYER_BYTES(a2),a2
        cmpa.l  #LAKE_ONLY,a2
        bne.s   .layer
        lea     LAKE_LATER,a0
        move.l  #LAKE_LATER-LAKE_ONLY,d1
        jsr     memory_clear
        moveq   #GRIP_COLUMNS,d3
        moveq   #GRIP_COLUMNS,d4
        moveq   #0,d5
        moveq   #LAKE_MIXED-LAKE_ONLY_MORE,d6
        move.w  #LAKE_MIXEDS+LAKE_ONLY_MORE,d7
        bsr.w   lake_hands
; Screens.
        lea     lake_screen_hands(pc),a6
        moveq   #4-1,d0
        bsr.s   .screens
        moveq   #0,d0
        move.w  #LAKE_GRABS+4,d0        ; and now screens 0 and 1 are not seen any more
        bsr.w   lake_wait
        moveq   #4-1,d0
        bsr.s   .screens
        move.w  #LAKE_GRABS2+4,d0
        bsr.w   lake_wait
        moveq   #4-1,d0
.screens:
        move.w  d0,-(sp)
        movea.l (a6)+,a2
        lea     lake_clean,a0
        movea.l a2,a1
        move.w  #LAKE_MIXED*SCREEN_LINE/32-1,d0
        bsr.w   lake_copy
        movem.w (a6)+,d3-d5
        moveq   #0,d6
        move.w  #LAKE_MIXED,d7
        lea     lake_hand_column4(pc),a3
        bsr.w   lake_hands
        move.w  (sp)+,d0
        dbra    d0,.screens
        rts
; For each: how many columns of the left hand and of the right one are there, and by how much they are lower.
lake_layer_hands:
        dc.w    3,0,0, 6,0,0, 9,0,0, 9,3,0, 9,6,0, 9,9,0, 9,9,3, 9,9,5
lake_screen_hands:
        dc.l    LAKE_SCREENS2
        dc.w    3,0,0
        dc.l    LAKE_SCREENS2+LAKE_SCREEN_BYTES
        dc.w    6,0,0
        dc.l    LAKE_SCREENS2+2*LAKE_SCREEN_BYTES
        dc.w    9,0,0
        dc.l    LAKE_SCREENS2+3*LAKE_SCREEN_BYTES
        dc.w    9,0,0
        dc.l    LAKE_SCREENS
        dc.w    9,3,0
        dc.l    LAKE_SCREENS+LAKE_SCREEN_BYTES
        dc.w    9,6,0
        dc.l    LAKE_SCREENS2
        dc.w    9,9,0
        dc.l    LAKE_SCREENS2+LAKE_SCREEN_BYTES
        dc.w    9,9,0
        dc.l    LAKE_SCREENS2+2*LAKE_SCREEN_BYTES
        dc.w    9,9,3
        dc.l    LAKE_SCREENS2+3*LAKE_SCREEN_BYTES
        dc.w    9,9,3
        dc.l    LAKE_SCREENS
        dc.w    9,9,5
        dc.l    LAKE_SCREENS+LAKE_SCREEN_BYTES
        dc.w    9,9,5

; lake_copy: 32 bytes d0.w+1 times from a0 to a1. Changes d0-d7, a0, a1, a4: leaves a0 and a1 behind.
lake_copy:
        movea.w d0,a4
.copy:  movem.l (a0)+,d0-d7
        movem.l d0-d7,(a1)
        lea     32(a1),a1
        move.w  a4,d0
        subq.w  #1,a4
        dbra    d0,.copy
        rts

; lake_hands: both hands.
;
; In:       a2.l  the first line; d6.w  its number; d7.w  how many lines there are; d3.w, d4.w  columns of the left hand and of the
;           right one; d5.w  by how many lines they are lower; a3.l  lake_hand_column, or for four planes lake_hand_column4
; Changes:  d0-d2, a0, a1, a4, a5
; Stack:    24 bytes beyond the return address
lake_hands:
        movem.l d3-d7,-(sp)
        move.w  d4,-(sp)
        lea     LAKE_GRIPS,a0           ; of the left one the last columns are seen
        moveq   #GRIP_COLUMNS,d0
        sub.w   d3,d0
        mulu.w  #2*2*GRIP_LINES,d0
        adda.l  d0,a0
        movea.l a2,a5
        moveq   #HAND_TOP,d1
        bsr.s   .hand
        move.w  (sp)+,d3                ; and of the right one the first ones
        lea     LAKE_GRIPS+GRIP_BYTES,a0
        moveq   #20,d0
        sub.w   d3,d0
        lsl.w   #2,d0
        cmpa.l  #lake_hand_column4,a3
        bne.s   .layer
        add.w   d0,d0
.layer: lea     (a2,d0.w),a5
        moveq   #HAND_TOP2,d1
        bsr.s   .hand
        movem.l (sp)+,d3-d7
        rts

; d3.w columns from a0 on, whose first line is d1, to a5.
.hand:  subq.w  #1,d3
        bmi.s   .done
        add.w   d5,d1
        sub.w   d6,d1                   ; its first line
        move.w  #GRIP_LINES,d2          ; lines
        tst.w   d1
        bpl.s   .below
        add.w   d1,d2                   ; without those that are above
        neg.w   d1
        adda.w  d1,a0
        adda.w  d1,a0
        moveq   #0,d1
.below: move.w  d7,d0
        sub.w   d1,d0
        cmp.w   d0,d2
        bls.s   .fits
        move.w  d0,d2
.fits:  subq.w  #1,d2
        jmp     (a3)
.done:  rts

; The columns, for a layer: d1.w  the line, d2.w  lines, less 1.
lake_hand_column:
        mulu.w  #LAKE_LINE,d1
        adda.w  d1,a5
.column: movea.l a5,a1
        movea.l a0,a4
        move.w  d2,d4
.line:  move.w  2*GRIP_LINES(a4),d1
        move.w  (a4)+,d0
        or.w    d0,d1
        beq.s   .next
        not.w   d1
        and.w   d1,(a1)
        and.w   d1,2(a1)
        or.w    d0,(a1)
        move.w  2*GRIP_LINES-2(a4),d0
        or.w    d0,2(a1)
.next:  lea     LAKE_LINE(a1),a1
        dbra    d4,.line
        lea     2*2*GRIP_LINES(a0),a0
        addq.l  #4,a5
        dbra    d3,.column
        rts

; And for the upper part of a screen: colours from 8 on.
lake_hand_column4:
        mulu.w  #SCREEN_LINE,d1
        adda.w  d1,a5
.column: movea.l a5,a1
        movea.l a0,a4
        move.w  d2,d4
.line:  move.w  2*GRIP_LINES(a4),d1
        move.w  (a4)+,d0
        or.w    d0,d1
        beq.s   .next
        or.w    d1,6(a1)
        not.w   d1
        and.w   d1,(a1)
        and.w   d1,2(a1)
        and.w   d1,4(a1)
        or.w    d0,(a1)
        move.w  2*GRIP_LINES-2(a4),d0
        or.w    d0,2(a1)
.next:  lea     SCREEN_LINE(a1),a1
        dbra    d4,.line
        lea     2*2*GRIP_LINES(a0),a0
        addq.l  #8,a5
        dbra    d3,.column
        rts

; lake_sink: from the first pull until you are below. The surface comes up in front of the picture. a6 is lake_murk_line's now.
;
; Changes:  all registers but a7
; Stack:    12 bytes beyond the return address
lake_sink:
        lea     lake_views.w,a0         ; what is the same in all pictures
        moveq   #3-1,d1
.view:  lea     VIEW_MASKS(a0),a1
        moveq   #6*40/4-1,d0            ; 4 lines above the band, and 2 more
.above: move.l  #-1,(a1)+
        dbra    d0,.above
        move.l  #-1,VIEW_MURK+4*(LAKE_MIXED-2)(a0)
        move.w  #LAKE_DEEPEST,VIEW_BAND(a0)
        lea     VIEW_BYTES(a0),a0
        dbra    d1,.view
        move.w  #LAKE_BUILT,d0
        bsr.w   lake_wait
; From now on the program describes the pictures. lake_vbl has just done that for the one that is put together.
        move.l  _frclock.w,d0
.tick:  cmp.l   _frclock.w,d0
        beq.s   .tick
        movea.l lake_hidden(pc),a3
        move.w  VIEW_PICTURE(a3),d7
        move.w  d7,lake_upper
        addq.w  #1,d7
        movea.l lake_third(pc),a5
        bsr.s   lake_prepare
        move.w  #1,lake_ready
        move.w  #1,lake_sinks
        move.l  #lake_sinking,vbl_vector.w

.picture: tst.w lake_ready              ; has that been taken?
        bne.s   .picture
        move.l  _frclock.w,d7
        sub.l   lake_begun(pc),d7
        addq.l  #4,d7
        lsr.w   #1,d7
        move.w  d7,-(sp)
        movea.l lake_hidden(pc),a5
        bsr.w   lake_surface            ; then its screen is not seen any more
        move.w  VIEW_PICTURE(a5),lake_upper
        move.w  (sp)+,d7
        movea.l lake_shown(pc),a0
        cmpi.w  #-LAKE_BAND,VIEW_BAND(a0) ; nothing of the picture is left? Then deep.s needs the time
        ble.s   .below
        movea.l a5,a3
        movea.l lake_third(pc),a5
        bsr.s   lake_prepare
        move.w  #1,lake_ready
        bra.s   .picture
.below: rts

; lake_prepare: describe a picture into which the surface comes, and draw the part of that which is below LAKE_MIXED.
;
; In:       d7.w  its number; a5.l  the view; a3.l  that of the picture before it
; Changes:  d0-d7, a0-a4
; Stack:    8 bytes beyond the return address
lake_prepare:
        bsr.w   lake_describe
        move.w  #LAKE_DEEPEST,d6
        move.w  d7,d0
        subi.w  #LAKE_PULLS,d0
        bcs.s   .deep
        moveq   #-40,d6
        cmpi.w  #LAKE_UNDER-LAKE_PULLS,d0
        bcc.s   .deep
        add.w   d0,d0
        lea     lake_tables+LAKE_SURFACE,a0
        move.w  (a0,d0.w),d6
.deep:  subq.w  #LAKE_ABOVE,d6          ; d6.w  the first line of the band
        move.w  d6,VIEW_BAND(a5)
        move.w  d6,d0
        subi.w  #LAKE_HORIZON-LAKE_BAND,d0 ; lines of the water above its end
        bls.s   .list
        cmpi.w  #LAKE_WATERS,d0
        bls.s   .some
        move.w  #LAKE_WATERS,d0
.some:  move.w  d0,d4
        addq.w  #3,d4
        lsr.w   #2,d4
        subq.w  #1,d4
        bra.s   .water
.list:  moveq   #0,d4
.water: bsr.w   lake_list
        cmpi.w  #LAKE_LINES-2,d6
        bge.w   .done
        bsr.w   lake_masks
        bsr.w   lake_band
; Everything below the band is blood.
        addi.w  #LAKE_BAND,d6           ; its first line
        lea     lake_tables+LAKE_PULSE,a0
        moveq   #38,d1
        add.b   (a0,d7.w),d1
        lsl.w   #8,d1                   ; how bright it is, in 256ths of a 16th
        move.w  d6,d0
        bmi.s   .above
        cmpi.w  #LAKE_LINES,d6
        bge.w   .done
        cmpi.w  #6,d6
        bge.s   .first
.above: moveq   #6,d6                   ; no line of its own before that
.first: sub.w   d6,d0
        muls.w  #13,d0
        add.w   d0,d1
        moveq   #13,d3
        move.w  d6,d0
        add.w   d0,d0
        lea     lake_bias(pc),a2
        adda.w  d0,a2
        cmpi.w  #LAKE_MIXED,d6
        bge.s   .lower
        move.w  d6,VIEW_FIRST(a5)
        lea     lake_murk.w,a3
        cmpi.w  #6-LAKE_BAND,VIEW_BAND(a5)
        bge.s   .sky
        move.w  d1,d0
        add.w   (a2),d0
        lsr.w   #8,d0
        andi.w  #$70,d0
        lea     (a3,d0.w),a0
        move.l  a0,VIEW_SKY(a5)
.sky:   move.w  d6,d0
        add.w   d0,d0
        add.w   d0,d0
        lea     VIEW_MURK(a5),a1
        adda.w  d0,a1
        cmpi.w  #LAKE_MIXED-2,d6
        blt.s   .many
        addq.l  #4,a1
        move.w  #LAKE_MIXED,d4
        sub.w   d6,d4
        move.w  #LAKE_MIXED,d6
        bra.s   .rest
.many:  move.w  #LAKE_MIXED-2,d4
        sub.w   d6,d4
        move.w  #LAKE_MIXED,d6
        bsr.s   .lines
        addq.l  #4,a1
        moveq   #2,d4
.rest:  bsr.s   .lines
; And from LAKE_MIXED on.
.lower: move.w  d6,d0
        subi.w  #LAKE_MIXED,d0
        move.w  #LAKE_MIXEDS-1,d4
        sub.w   d0,d4
        bmi.s   .done
        add.w   d0,d0
        lea     VIEW_COLOURS(a5),a1
        adda.w  d0,a1
        lea     VIEW_SOURCES(a5),a4
        adda.w  d0,a4
        add.w   d0,d0
        adda.w  d0,a4
        move.w  d6,d2
        subi.w  #LAKE_MIXED-LAKE_ONLY_MORE,d2
        sub.w   VIEW_PULL(a5),d2
        mulu.w  #LAKE_LINE,d2
        addi.l  #LAKE_ONLY,d2
        moveq   #LAKE_LINE,d5
        move.w  #lake_murk,d6
.blood: move.w  d1,d0                   ; 4
        add.w   (a2)+,d0                ; 8
        lsr.w   #8,d0                   ; 24
        andi.w  #$70,d0                 ; 8
        add.w   d6,d0                   ; 4
        move.w  d0,(a1)+                ; 8
        addq.l  #2,a4                   ; 8
        move.l  d2,(a4)+                ; 12
        add.l   d5,d2                   ; 8
        sub.w   d3,d1                   ; 4
        dbra    d4,.blood               ; 12
.done:  rts
; d4.w lines above LAKE_MIXED
.lines: subq.w  #1,d4
.line:  move.w  d1,d0
        add.w   (a2)+,d0
        lsr.w   #8,d0
        andi.w  #$70,d0
        move.l  (a3,d0.w),(a1)+
        sub.w   d3,d1
        dbra    d4,.line
        rts
; For each line, so that the steps between two shades are not seen as such.
lake_bias:
        rept    LAKE_LINES/8
        dc.w    -7*256,1*256,-3*256,5*256,-5*256,3*256,-1*256,7*256
        endr

; lake_masks: for each line of the band the pixels that are still above the surface. VIEW_MASKS of the view at a5: what is always
; the same there has been done.
;
; In:       d7.w  the picture
; Changes:  d0-d5, a0-a2
; Stack:    4 bytes beyond the return address
; Takes:    about 6,000 cycles
lake_masks:
        lea     VIEW_MASKS+6*40(a5),a0
        moveq   #0,d0
        moveq   #14*40/8-1,d1           ; lines 2 to 15
.clear: move.l  d0,(a0)+
        move.l  d0,(a0)+
        dbra    d1,.clear
        lea     VIEW_MASKS+6*40(a5),a0
        lea     lake_tables+LAKE_WAVE,a1
        move.w  d7,d2                   ; where the first wave is
        mulu.w  #10,d2
        move.w  d7,d3                   ; and the second one
        muls.w  #-7,d3
        andi.w  #255,d2
        andi.w  #255,d3
        moveq   #40-1,d4
        moveq   #-1,d1
.column: move.b (a1,d2.w),d0
        add.b   (a1,d3.w),d0
        addi.b  #22,d2
        addi.b  #37,d3
        ext.w   d0                      ; lines 2 to 5 and so many more
        add.w   d0,d0
        add.w   d0,d0
        neg.w   d0
        jmp     .jump(pc,d0.w)
        move.b  d1,9*40(a0)             ; 4 bytes each
        move.b  d1,8*40(a0)
        move.b  d1,7*40(a0)
        move.b  d1,6*40(a0)
        move.b  d1,5*40(a0)
        move.b  d1,4*40(a0)
.jump:  move.b  d1,3*40(a0)
        move.b  d1,2*40(a0)
        move.b  d1,1*40(a0)
        move.b  d1,0*40+0(a0)
        addq.l  #1,a0
        dbra    d4,.column
        rts

; lake_band: the lines of the band from LAKE_MIXED on, instead of water and arms: the picture, in front of it the surface, and in
; front of that the hands.
;
; In:       a5.l  the view; d6.w  the first line of the band
; Changes:  d0-d5, a0-a4
; Stack:    8 bytes beyond the return address
lake_band:
        moveq   #2,d4                   ; the lines above are not covered yet
        move.w  #LAKE_MIXED,d0
        sub.w   d6,d0
        cmp.w   d4,d0
        ble.s   .first
        move.w  d0,d4                   ; d4.w  the first one
        cmpi.w  #LAKE_BAND,d4
        bge.w   .none
.first: move.w  #LAKE_LINES,d5
        sub.w   d6,d5
        cmpi.w  #LAKE_BAND,d5
        ble.s   .last
        moveq   #LAKE_BAND,d5
.last:  sub.w   d4,d5
        subq.w  #1,d5                   ; d5.w  lines, less 1
        bmi.w   .none
        movem.l d6-d7,-(sp)
        move.w  d4,d0
        mulu.w  #LAKE_LINE,d0
        lea     VIEW_WATER(a5),a0
        adda.w  d0,a0
        lsr.w   #1,d0
        lea     VIEW_MASKS+4*40(a5),a1
        adda.w  d0,a1
        add.w   d6,d4                   ; the line
        move.w  d4,d0
        subi.w  #LAKE_MIXED-LAKE_ONLY_MORE,d0
        sub.w   VIEW_PULL(a5),d0
        mulu.w  #LAKE_LINE,d0
        movea.l #LAKE_ONLY,a4
        adda.l  d0,a4
        subi.w  #LAKE_MIXED,d4
        mulu.w  #6,d4
        move.l  a5,-(sp)
        lea     VIEW_SOURCES(a5),a5
        adda.w  d4,a5
.line:  movea.w (a5),a2                 ; the water,
        move.w  a0,(a5)+
        movea.l (a5),a3                 ; and the arms
        lea     VIEW_ARMS-VIEW_WATER(a0),a0
        move.l  a0,(a5)+
        lea     VIEW_WATER-VIEW_ARMS(a0),a0
        moveq   #20-1,d7
.cell:  move.w  (a1),d0                 ; above it
        swap    d0
        move.w  (a1)+,d0
        move.l  (a2)+,d1
        move.l  (a3)+,d2
        and.l   d0,d1
        and.l   d0,d2
        not.l   d0                      ; and below: colour 1,
        move.l  d0,d3
        clr.w   d3
        or.l    d3,d1
        move.l  d1,(a0)+
        move.w  -2*40-2(a1),d3          ; two bright lines, two darker ones
        swap    d3
        move.w  -4*40-2(a1),d3
        and.l   d0,d3
        move.l  (a4)+,d4
        beq.s   .free
        move.l  d4,d6                   ; and hands in front of them
        swap    d6
        or.l    d4,d6
        not.l   d6
        and.l   d6,d3
        and.l   d0,d4
        or.l    d4,d3
.free:  or.l    d3,d2
        move.l  d2,VIEW_ARMS-VIEW_WATER-4(a0)
        dbra    d7,.cell
        dbra    d5,.line
        movea.l (sp)+,a5
        movem.l (sp)+,d6-d7
.none:  rts

; lake_surface: the lines of the band above LAKE_MIXED, on the screen of a picture. What is covered there is kept, and is put back the
; next time: a hand is in front of it.
;
; In:       a5.l  the view
; Changes:  d0-d7, a0-a4
; Stack:    12 bytes beyond the return address
lake_surface:
        lea     lake_states(pc),a0
        adda.w  VIEW_STATE(a5),a0
        move.l  a0,-(sp)
        movea.l (a0)+,a1
        move.w  VIEW_STATE(a5),d0
        lsr.w   #3,d0
        mulu.w  #LAKE_UNDER_BYTES,d0
        addi.l  #lake_under,d0
        move.l  d0,-(sp)
        move.w  (a0)+,d1
        move.w  (a0),d0
        beq.s   .restored
        mulu.w  #SCREEN_LINE,d1
        adda.l  d1,a1
        movea.l (sp),a0
        bsr.w   lake_lines
.restored:
        movea.l (sp)+,a1
        movea.l (sp)+,a2
        clr.w   6(a2)
        moveq   #2,d4                   ; the lines above are not covered yet
        move.w  VIEW_BAND(a5),d6
        move.w  d6,d0
        neg.w   d0
        cmp.w   d4,d0
        ble.s   .first
        move.w  d0,d4                   ; d4.w  the first one
        cmpi.w  #LAKE_BAND,d4
        bge.w   .none
.first: move.w  #LAKE_MIXED,d5
        sub.w   d6,d5
        cmpi.w  #LAKE_BAND,d5
        ble.s   .last
        moveq   #LAKE_BAND,d5
.last:  sub.w   d4,d5                   ; d5.w  lines
        ble.w   .none
        add.w   d4,d6                   ; d6.w  the first one on the screen
        movea.l (a2)+,a0
        move.w  d6,(a2)+
        move.w  d5,(a2)
        mulu.w  #SCREEN_LINE,d6
        adda.l  d6,a0
        movem.l d4-d5/a0,-(sp)
        move.w  d5,d0
        bsr.w   lake_lines
        movem.l (sp)+,d4-d5/a0
        mulu.w  #40,d4
        lea     VIEW_MASKS+4*40(a5),a1
        adda.w  d4,a1
        subq.w  #1,d5
.line:  moveq   #20-1,d7
.cell:  move.w  (a1)+,d0
        not.w   d0                      ; below the surface
        beq.s   .next
        move.w  6(a0),d3
        not.w   d3
        and.w   d3,d0                   ; and not a hand
        move.w  -2*40-2(a1),d1
        and.w   d0,d1                   ; the bright lines
        move.w  -4*40-2(a1),d2
        and.w   d0,d2
        eor.w   d1,d2                   ; and the darker ones
        move.w  d0,d3
        not.w   d3
        move.w  (a0),d4
        and.w   d3,d4
        or.w    d2,d4
        move.w  d4,(a0)+
        move.w  (a0),d4
        and.w   d3,d4
        or.w    d1,d4
        move.w  d4,(a0)+
        or.w    d0,(a0)+
        or.w    d0,(a0)+
        dbra    d7,.cell
        dbra    d5,.line
.none:  rts
.next:  addq.l  #8,a0
        dbra    d7,.cell
        dbra    d5,.line
        rts

; lake_lines: d0.w lines of a screen from a0 to a1. Changes d0-d7, a0-a4.
lake_lines:
        subq.w  #1,d0
.line:  movem.l (a0)+,d1-d7/a2-a4
        movem.l d1-d7/a2-a4,(a1)
        movem.l (a0)+,d1-d7/a2-a4
        movem.l d1-d7/a2-a4,40(a1)
        movem.l (a0)+,d1-d7/a2-a4
        movem.l d1-d7/a2-a4,80(a1)
        movem.l (a0)+,d1-d7/a2-a4
        movem.l d1-d7/a2-a4,120(a1)
        lea     SCREEN_LINE(a1),a1
        dbra    d0,.line
        rts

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
