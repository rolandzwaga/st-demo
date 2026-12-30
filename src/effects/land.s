; Effect: a flight up a river of lava, between mountains. 25 pictures a second.
;
; The picture is 80 columns of 4 pixels, and 60 rows of 2 lines. For each column the program walks away from the eye
; over a map of heights, in 25 steps. What is seen higher than all that was nearer is drawn, from there down to
; that. So the mountains hide what is behind them. docs/landscape.md has the reasons.
;
; The map and all tables would take 220 KB on the disk. So land_init works them out while a voice speaks in the
; dark. tools/graphics/land.ts is a model of all of it, with the same whole numbers.
;
; Every cycle in the inner loop is there more than a thousand times in a picture, so:
;
; - Whether something is hidden is one comparison: for each row and step there is the height that is just not seen.
; - The way over the map is a table of steps, which are added to an address.
; - Two columns are drawn together, as they share bytes of the screen. While the program walks it only notes in
;   which row something else begins: the difference between what it was and what it is. Then it adds these up from the
;   top to the bottom, in an address register: that is where the pixels of both columns are in a table.
; - The row, where its difference is, and where its limits are, are one address.
; - The six nearest steps are the same for both columns.
; - Where the land is everywhere the second line of a row is copied from the first, 40 bytes at a time.
;   More would be faster, but an instruction that takes longer lets the interrupt of the sky's colours come too late.
;
; The tune goes on elsewhere meanwhile: where the drop would come there are bars with drums from before the second
; drop, and then those that lead to the first one again.
;
; Parameter: not used
; Memory:   LAND_MEMORY; and LAND_LOW_BYTES at land_changes, where the tape of samples is, which gets it back
; Screen:   320 x 200, two of them. Colour 0 is black, 1 is the sky
; Interrupt: land_vbl; and timer B, land_timer, which stands still whenever the engine sleeps
; PSG:      not used; moves the tune
; Per frame: land_vbl, and a picture in every other frame. One that is late is counted in frames_missed
; Can be ended at any frame. It draws nothing any more that would not be seen.

LAND_FRAMES     equ     2
LAND_STEPS      equ     25
LAND_SHARED     equ     6               ; steps in which two columns look the same way
LAND_DARKER     equ     8               ; from this step on it is darker
LAND_DARK       equ     16              ; and from this one on still darker
LAND_KINDS      equ     21              ; by so much the numbers of its looks are higher then. The sky is the first dark one
LAND_LOOKS      equ     3*LAND_KINDS
LAND_COPIED     equ     28              ; from this row on the second lines are copied
LAND_ROWS       equ     60
LAND_PAIRS      equ     40
LAND_TOP        equ     40              ; the first line
LAND_HORIZON    equ     22              ; its row
LAND_EYE        equ     58              ; the height of the eye
LAND_STEEP      equ     1092266         ; so many rows, times 65536, a unit of height is at distance 1
LAND_RAYS       equ     480
LAND_RAY        equ     2*LAND_STEPS    ; bytes in LAND_WAYS for each
LAND_TURN       equ     190             ; between two rays, in 256ths of a step in vectors_sine
LAND_AHEAD      equ     34              ; so many rows ahead the eye looks at the river
LAND_SKY_LINES  equ     4               ; lines with the same colour
LAND_FLOW       equ     6               ; frames until the lava's colours move on
; What the tune does: its frames.
LAND_LEAVES     equ     1024            ; bar 12, the drop
LAND_DRUMS      equ     3584            ; bar 42
LAND_RETURNS    equ     3926            ; bar 46
LAND_AGAIN      equ     683             ; bar 8

; Its memory. First the map, two screens, and what is only needed to make the map. Then the tables take its place.
LAND_MAP        equ     effect_memory   ; 256 x 256 words, and 128 rows of them once more
LAND_MAP_BYTES  equ     256*256*2
LAND_SCREENS    equ     LAND_MAP+LAND_MAP_BYTES*3/2
LAND_WORK       equ     LAND_SCREENS+2*SCREEN_BYTES
LAND_PATCH      equ     LAND_WORK       ; 128 x 128 words, the mountains, and one row of them once more
LAND_PATCH_BYTES equ    128*128*2
LAND_FRACTAL    equ     LAND_PATCH+LAND_PATCH_BYTES+256 ; as many
LAND_RIDGES     equ     LAND_FRACTAL+LAND_PATCH_BYTES ; 128 x 128 bytes, and a row more on both sides
LAND_SHAPE      equ     LAND_RIDGES+128*130 ; 256 bytes
LAND_LIGHTS     equ     LAND_SHAPE+256  ; 128 words
LAND_WALLS      equ     LAND_FRACTAL    ; for each side, light and height 32 words
LAND_WALL_BYTES equ     8*64*64
LAND_RISING     equ     LAND_WALLS+2*LAND_WALL_BYTES ; for each height 32 words
LAND_BANKS      equ     LAND_RISING+64*64 ; for each side and light 32 words
LAND_BANK_LIGHTS equ    11
LAND_LAVA       equ     LAND_BANKS+2*LAND_BANK_LIGHTS*64 ; 66 times 32 words
LAND_LAVA_ROWS  equ     66
LAND_STRIPES    equ     LAND_LAVA+LAND_LAVA_ROWS*64 ; 64 words
LAND_MEMORY     equ     LAND_STRIPES+128-effect_memory

LAND_PATTERNS   equ     LAND_WORK       ; for what two columns look like, as a word: their pixels
LAND_PLACES     equ     LAND_PATTERNS+512*LAND_LOOKS ; for each height and step, 256 bytes for a height: the row's place in land_changes
LAND_WAYS       equ     LAND_PLACES+128*256 ; for each ray and step: how far that is in the map
LAND_TOPS       equ     LAND_WAYS+LAND_RAYS*LAND_RAY ; for each screen and pair: .w where the land began, in
                                        ; land_changes, .l the pair's first byte on the screen. Then .w 0
LAND_TOPS_BYTES equ     6*LAND_PAIRS+2
LAND_SHADES     equ     LAND_TOPS+2*LAND_TOPS_BYTES ; land_colours in every brightness
LAND_SAVED      equ     LAND_SHADES+FADE_FULL*LAND_SHADE ; what was at land_changes
LAND_FULL       equ     LAND_SAVED+LAND_LOW_BYTES ; for a while also what the looks are

; What land_colours has, in words: the palette, what the lava goes through, the sky and the end.
LAND_FLOWS      equ     2*16
LAND_SKY        equ     LAND_FLOWS+2*10
LAND_SKY_END    equ     LAND_SKY+2*17
LAND_SHADE      equ     LAND_SKY_END+2

; Below $8000 a word is enough for an address. For each row a word in all of these, so one pointer is enough too:
land_changes    equ     $1000           ; by how much what the row looks like differs from the row above it
LAND_JUMPS      equ     $80             ; and so far behind it, where land_draw begins if this is the first row
LAND_CLEARS     equ     $100            ; the same for clearing
LAND_LIMITS     equ     $180            ; and for each step the height, and what is there, that is just not seen above it
LAND_LIMIT_ROW  equ     2*(LAND_ROWS+1)
LAND_LOW_BYTES  equ     LAND_LIMITS+LAND_STEPS*LAND_LIMIT_ROW

; The timer that counts lines. The Concise Atari ST Reference Guide, 1.24 and 1.26, and "Interrupts,
; rasters, borders and other stuff" by Stefan Posthuma, ST NEWS volume 4 issue 3.
mfp_enable_a    equ     $fffffa07
mfp_service_a   equ     $fffffa0f
timer_b_control equ     $fffffa1b
timer_b_data    equ     $fffffa21
timer_b_vector  equ     $120
TIMER_B_BIT     equ     0
COUNT_LINES     equ     8

effect_land:
        dc.l    land_init
        dc.l    land_frame
        dc.l    land_shutdown
        dc.l    land_vbl
        dc.l    LAND_MEMORY

; land_frame: the next picture, or nothing if it would not be seen any more. It takes nearly two frames, so the engine
; calls this in every other one. Picture n is seen from frame 2n+1 on.
;
; In:       d0.l  the frame of the effect
; Changes:  all registers but a7
; Stack:    8 bytes beyond the return address
; Memory:   as land_draw; the video base, land_begun, land_next, frames_missed
land_frame:
        move.w  #1,land_begun
        move.l  sequence_due,d1
        sub.l   _frclock.w,d1
        cmpi.l  #LAND_FRAMES,d1
        bls.s   .sky
        move.l  d0,d1
        sub.l   land_next(pc),d1
        add.l   d1,frames_missed        ; land_vbl does not let the engine count
        move.l  d0,d1
        addq.l  #LAND_FRAMES,d1
        move.l  d1,land_next
        addq.w  #1,d0
        lsr.w   #1,d0
        bsr.w   land_draw
        bsr.s   land_show
.sky:   tst.b   timer_b_control.w       ; an interrupt of it would wake the engine, which waits for a frame
        bne.s   .sky
        rts

; land_show: the screen that has been drawn is seen from the next frame on, and the other one is hidden.
;
; Out:      a0.l  the screen
; Changes:  d0
; Stack:    4 bytes beyond the return address
; Memory:   land_hidden, the video base
land_show:
        moveq   #0,d0
        move.w  land_hidden(pc),d0
        eori.w  #1,land_hidden
        mulu.w  #SCREEN_BYTES,d0
        lea     LAND_SCREENS,a0
        adda.l  d0,a0
        bra.w   screen_address

; land_shutdown: the timer as it was, and the samples back in their place.
;
; Changes:  d0, a0, a1
; Stack:    none beyond the return address
land_shutdown:
        move.b  #0,timer_b_control.w
        bclr    #TIMER_B_BIT,mfp_mask_a.w
        bclr    #TIMER_B_BIT,mfp_enable_a.w
        move.l  land_vector(pc),timer_b_vector.w
        lea     LAND_SAVED,a0
        lea     land_changes.w,a1
land_copy_low:
        move.w  #LAND_LOW_BYTES/2-1,d0
.next:  move.w  (a0)+,(a1)+
        dbra    d0,.next
        rts

; land_vbl: interrupt handler, level 4, once per frame. Counts the frame, plays the music, does for the engine what
; it cannot do while a picture is drawn, lets the lava flow, and starts the colours of the sky.
;
; Changes:  nothing
; Stack:    36 bytes beyond the exception frame
; Memory:   _frclock, the palette, music_next and what music_tick changes, effect_frame, fade_level, land_flow,
;           land_sky_next, land_timer, timer B
land_vbl:
        addq.l  #1,_frclock.w
        movem.l d0-d2/a0-a1,-(sp)
        clr.w   (palette+2).w

        bsr.w   music_position
        move.w  #LAND_AGAIN,d1
        cmpi.w  #LAND_RETURNS,d0
        bcc.s   .jump
        cmpi.w  #LAND_LEAVES,d0
        bcs.s   .tick
        cmpi.w  #LAND_DRUMS,d0
        bcc.s   .tick
        move.w  d0,d1                   ; even if this began late the way round is as long as ever
        addi.w  #LAND_DRUMS-LAND_LEAVES,d1
.jump:  mulu.w  #PLAY_BYTES,d1
        movea.l music_start,a0
        move.l  -4(a0,d1.l),music_next  ; as the frame before that one has it
.tick:  bsr.w   music_tick
        tst.w   land_begun
        beq.s   .colours
        bsr.w   solid_follow

.colours:
        move.w  fade_level,d0
        mulu.w  #LAND_SHADE,d0
        lea     LAND_SHADES-LAND_SHADE,a0
        adda.l  d0,a0
        lea     (palette+4).w,a1
        move.l  4(a0),(a1)+
        move.l  8(a0),(a1)+
        move.l  12(a0),(a1)+
        move.l  16(a0),(a1)+
        subq.w  #1,land_flow
        bpl.s   .flows
        move.w  #5*LAND_FLOW-1,land_flow
.flows: moveq   #0,d0
        move.w  land_flow(pc),d0
        divu.w  #LAND_FLOW,d0
        add.w   d0,d0
        lea     LAND_SKY(a0),a0
        move.l  LAND_FLOWS-LAND_SKY(a0,d0.w),(a1)+
        move.l  LAND_FLOWS+4-LAND_SKY(a0,d0.w),(a1)+
        move.w  LAND_FLOWS+8-LAND_SKY(a0,d0.w),(a1)+
        move.w  30-LAND_SKY(a0),(a1)

; No sky before the first call of land_frame, and none in the frame in which the engine ends this.
        tst.w   land_begun
        beq.s   .done
        move.l  sequence_due,d0
        cmp.l   _frclock.w,d0
        bls.s   .done
        move.b  #0,timer_b_control.w    ; stop it, so that it begins with what it gets now
        move.b  #LAND_TOP,timer_b_data.w
        move.b  #COUNT_LINES,timer_b_control.w
        move.b  #LAND_SKY_LINES,timer_b_data.w ; and this is what it goes on with
        move.w  (a0)+,land_timer+2
        move.l  a0,land_sky_next
.done:  movem.l (sp)+,d0-d2/a0-a1
        rte

; land_timer: interrupt handler, level 6: every LAND_SKY_LINES lines the next colour of the sky, down to the
; bottom of the land.
;
; It must be there before the next line begins, whatever instruction the program was in. So the colour is
; in the program itself, and the one after it is only fetched then.
;
; Changes:  nothing
; Stack:    4 bytes beyond the exception frame
; Memory:   colour 1, land_timer itself, land_sky_next
land_timer:
        move.w  #0,(palette+2).w
        move.l  a0,-(sp)
        movea.l land_sky_next(pc),a0
        tst.w   (a0)
        bpl.s   .more
        move.b  #0,timer_b_control.w
        bra.s   .done
.more:  move.w  (a0)+,land_timer+2
        move.l  a0,land_sky_next
.done:  movea.l (sp)+,a0
        bclr    #TIMER_B_BIT,mfp_service_a.w
        rte

land_sky_next:  ds.l    1
land_vector:    ds.l    1               ; what was in timer_b_vector
land_next:      ds.l    1               ; the frame of the effect in which the next picture is begun
land_bitmap:    ds.l    1
land_hidden:    ds.w    1               ; the screen that is not seen
land_begun:     ds.w    1               ; whether land_frame has been called
land_flow:      ds.w    1

; land_river: the middle of the river.
;
; In:       d0.w  a row of the map
; Out:      d1.w  its column
; Changes:  d2, a6
; Stack:    none beyond the return address
; Interrupts: safe
land_river:
        lea     vectors_sine,a6
        move.w  d0,d1
        andi.w  #255,d1
        lsl.w   #3,d1                   ; a turn in 256 rows
        move.w  (a6,d1.w),d2
        muls.w  #34,d2
        mulu.w  #3,d1
        addi.w  #2*163,d1
        andi.w  #2*1023,d1
        move.w  (a6,d1.w),d1
        muls.w  #14,d1
        add.l   d2,d1
        addi.l  #8192,d1
        lsl.l   #2,d1
        swap    d1
        addi.w  #128,d1
        rts

; What is common to all steps: \1 which one, \2 how many bytes to skip if it is hidden.
;
; a1.l  the ray; a6.l  the place in the map; a3.w  the row that has been reached, in land_changes; a2.l  LAND_PLACES
; d7  what the row below that looks like; d6.w  bits 8 to 15 are 0. Changes d1.
;
; Takes:    by the 68000's figures, as the ST rounds them: 44 cycles if it is hidden. If not 40, and 40 for the left
;           column, 48 for the right one, 60 for both.
land_walk macro
        adda.w  (a1)+,a6
        move.w  (a6),d1                 ; height, and what is there
        cmp.w   LAND_LIMITS+(\1)*LAND_LIMIT_ROW(a3),d1
        ble.s   *+2+\2
        endm

land_left macro
        land_walk \1,12
        sub.b   d1,d7                   ; the difference to what it looks like from here on
        add.b   d7,(a3)
        move.b  d1,d7
        clr.b   d1
        movea.w 2*(\1)(a2,d1.w),a3
        endm

land_right macro                           ; as words, with the sign: the left byte counts what the right one carries
        land_walk \1,16
        move.b  d1,d6
        sub.w   d6,d7
        add.w   d7,d7
        add.w   d7,(a3)
        move.w  d6,d7
        clr.b   d1
        movea.w 2*(\1)(a2,d1.w),a3
        endm

land_both macro
        land_walk \1,18
        move.b  d1,d6
        sub.w   d6,d7
        add.b   d7,(a3)
        add.w   d7,d7
        add.w   d7,(a3)
        move.w  d6,d7
        clr.b   d1
        movea.w 2*(\1)(a2,d1.w),a3
        endm

; land_draw: a picture in the screen that is not seen.
;
; In:       d0.w  its number
; Changes:  all registers but a7
; Stack:    none beyond the return address
; Memory:   the screen, LAND_TOPS, land_changes
; Interrupts: safe
; Takes:    267,892 cycles on average over the whole flight, measured in Hatari on a PAL ST. LAND_FRAMES frames
;           have 320,512, and no picture is late.
land_draw:
        bsr.w   land_river
        move.w  d0,d4
        move.w  d1,d3
        addi.w  #LAND_AHEAD,d0
        bsr.w   land_river
        sub.w   d3,d1
        move.w  d1,d2                   ; 5 times as much
        add.w   d2,d2
        add.w   d2,d2
        add.w   d1,d2
        move.w  d2,d1
        asr.w   #4,d1
        add.w   d3,d1                   ; its column in the map: a little further on than the river
        add.w   d1,d1
        andi.w  #255,d4
        moveq   #0,d3
        move.w  d4,d3
        lsl.l   #8,d3
        add.l   d3,d3
        ext.l   d1
        add.l   d3,d1
        asr.w   #1,d2                   ; the ray in the middle
        cmpi.w  #LAND_RAYS/6,d2
        ble.s   .right
        moveq   #LAND_RAYS/6,d2
.right: cmpi.w  #-LAND_RAYS/6,d2
        bge.s   .left
        moveq   #-LAND_RAYS/6,d2
.left:  addi.w  #LAND_RAYS/2-158+2,d2   ; between those of the two columns at the left edge
        mulu.w  #LAND_RAY,d2
        lea     LAND_MAP,a0
        adda.l  d1,a0
        lea     LAND_WAYS,a1
        adda.l  d2,a1
        lea     LAND_PLACES,a2
        moveq   #2*LAND_KINDS,d3
        move.l  #LAND_PATTERNS+2*LAND_KINDS*(512+4),d4 ; the sky
        lea     LAND_TOPS,a4
        tst.w   land_hidden
        beq.s   .first
        lea     LAND_TOPS_BYTES(a4),a4
.first: move.l  2(a4),land_bitmap
        moveq   #0,d5
        moveq   #0,d6
        moveq   #0,d7

.pair:  movea.l a0,a6
        lea     (land_changes+2*LAND_ROWS).w,a3
which   set     0
        rept    LAND_SHARED
        land_both which
which   set     which+1
        endr

        move.w  d7,d2                   ; from here on each has its own
        move.w  a3,d5
        movea.l a0,a6
        lea     -2*LAND_RAY(a1),a1
which   set     LAND_SHARED
        rept    LAND_STEPS-LAND_SHARED
        ifeq    (which-LAND_DARKER)*(which-LAND_DARK)
        sub.b   d3,d7                   ; what it was, as the darker ones are counted
        endc
        land_left which
which   set     which+1
        endr
        add.b   d7,(a3)                 ; the sky, which is 0 of the darkest

        exg     d5,a3
        move.w  d2,d7
        movea.l a0,a6
        lea     3*LAND_RAY+2*LAND_SHARED(a1),a1
which   set     LAND_SHARED
        rept    LAND_STEPS-LAND_SHARED
        ifeq    (which-LAND_DARKER)*(which-LAND_DARK)
        sub.w   d3,d7
        endc
        land_right which
which   set     which+1
        endr
        add.w   d7,d7
        add.w   d7,(a3)
        lea     5*LAND_RAY(a1),a1       ; the next two

; From where something begins, or has begun in the last picture here.
        cmpa.w  d5,a3
        bls.s   .higher
        movea.w d5,a3
.higher:
        move.w  LAND_CLEARS(a3),d1
        move.w  (a4),d0
        move.w  a3,(a4)+
        cmpa.w  d0,a3
        bls.s   .top
        movea.w d0,a3
.top:   move.w  LAND_JUMPS(a3),d0
        movea.l (a4)+,a6
        movea.l d4,a5
        jmp     .rows(pc,d0.w)
.rows:
which   set     0
        rept    LAND_ROWS
        adda.w  (a3)+,a5
        move.l  (a5),d0
        movep.l d0,2*which*SCREEN_LINE(a6)
        iflt    which-LAND_COPIED
        movep.l d0,(2*which+1)*SCREEN_LINE(a6)
        endc
which   set     which+1
        endr

        moveq   #0,d0                   ; nothing changes any more
        moveq   #0,d2
        moveq   #0,d5
        moveq   #0,d6
        moveq   #0,d7
        jmp     .clear(pc,d1.w)
.clear: rept    LAND_ROWS/10
        movem.l d0/d2/d5-d7,-(a3)
        endr

        tst.w   (a4)
        bne.w   .pair

        movea.l land_bitmap(pc),a0
        lea     2*LAND_COPIED*SCREEN_LINE(a0),a0
        lea     2*(LAND_ROWS-LAND_COPIED)*SCREEN_LINE(a0),a3
.line:  rept    4                       ; 160 bytes
        movem.l (a0)+,d0-d7/a1-a2
        movem.l d0-d7/a1-a2,SCREEN_LINE-40(a0)
        endr
        lea     SCREEN_LINE(a0),a0
        cmpa.l  a3,a0
        bne.s   .line
        rts

; land_random: the next word by chance, in d6.
;
; Changes:  d6, d7
land_random macro
        rol.l   #5,d6
        add.l   d7,d6
        eor.l   d6,d7
        endm

; land_init: everything is worked out here. First the map, then what goes from it to the screen.
;
; In:       a5.l  its memory, cleared: effect_memory
; Out:      a0, a1  as the contract says
; Changes:  all other registers but a7
; Stack:    20 bytes beyond the return address
; Memory:   its own, land_changes and what follows, the variables of this file, timer B
; Takes:    86 frames, measured in Hatari, most of them while the voice speaks
land_init:
        bsr.w   land_fractal
        bsr.w   land_mountains
        bsr.w   land_banks
        bsr.w   land_map
        lea     land_changes.w,a0       ; what is there now
        lea     LAND_SAVED,a1
        bsr.w   land_copy_low
        bsr.w   land_patterns
        bsr.w   land_places
        bsr.w   land_ways
        bsr.w   land_screens

        lea     land_colours,a1
        lea     LAND_SHADES,a0
        moveq   #LAND_SHADE/2,d3
        jsr     fade_shades             ; out of reach of a branch
        lea     LAND_SHADES+LAND_SKY_END,a0
        moveq   #FADE_FULL-1,d0
.end:   move.w  #-1,(a0)
        lea     LAND_SHADE(a0),a0
        dbra    d0,.end

        moveq   #1,d0
        move.l  d0,land_next
        clr.w   land_begun
        clr.w   land_flow
        clr.w   land_hidden
        move.b  #0,timer_b_control.w
        move.l  timer_b_vector.w,land_vector
        move.l  #land_timer,timer_b_vector.w
        bclr    #TIMER_B_BIT,mfp_enable_a.w ; and what it may have asked for is forgotten
        bset    #TIMER_B_BIT,mfp_enable_a.w
        bset    #TIMER_B_BIT,mfp_mask_a.w

        moveq   #0,d0
        bsr.w   land_draw
        bsr.w   land_show
        lea     land_black(pc),a1       ; land_vbl sets the colours
        rts
land_black:     dcb.w   PALETTE_COLOURS,0

; land_fractal: 128 x 128 heights by chance. Halfway between two of them is their average and something by chance, less
; and less the nearer they are to each other. What is beyond an edge is on the other side.
;
; Changes:  d0-d7, a0-a4
; Stack:    12 bytes beyond the return address
; Memory:   LAND_FRACTAL
; Interrupts: safe
land_fractal:
        move.l  #$5afec0de,d6
        move.l  #$13579bdf,d7
        lea     LAND_FRACTAL,a0
        lea     LAND_FRACTAL+LAND_PATCH_BYTES,a4
        moveq   #128/32-1,d0
.first: land_random
        move.w  d6,(a0)
        land_random
        move.w  d6,128(a0)
        lea     32*256(a0),a0
        dbra    d0,.first
        move.w  #2*64,d0
        movea.w #32*256,a3
        moveq   #1,d2
        bsr.w   .across
        moveq   #2*32,d0
.level: movea.w a3,a1                   ; d0 and a3 are twice the size, and 256 times
        addq.w  #1,d2
        bsr.w   .across
        lsr.w   #1,d0
        bsr.w   .along
        move.w  a3,d1
        lsr.w   #1,d1
        movea.w d1,a3
        cmpi.w  #2*2,d0
        bne.s   .level

; The last ones are only averages: first in every other row, then the rows between.
        lea     LAND_FRACTAL,a0
        moveq   #128/2-1,d3
.even:  move.w  (a0),d0
        asr.w   #1,d0
        move.w  d0,d2
        moveq   #128/2-2,d4
.pair:  move.w  4(a0),d1
        asr.w   #1,d1
        add.w   d1,d0
        addq.l  #2,a0
        move.w  d0,(a0)+
        move.w  d1,d0
        dbra    d4,.pair
        add.w   d2,d0
        addq.l  #2,a0
        move.w  d0,(a0)+
        lea     256(a0),a0
        dbra    d3,.even
        lea     LAND_FRACTAL,a0
        moveq   #128/2-1,d3
.odd:   lea     256(a0),a1
        lea     512(a0),a2
        cmpa.l  a4,a2
        bne.s   .there
        lea     LAND_FRACTAL,a2
.there: moveq   #128/4-1,d4
.four:  rept    4
        move.w  (a0)+,d0
        asr.w   #1,d0
        move.w  (a2)+,d1
        asr.w   #1,d1
        add.w   d1,d0
        move.w  d0,(a1)+
        endr
        dbra    d4,.four
        movea.l a1,a0
        dbra    d3,.odd
        rts

; Between those that are d0 bytes from each other in a row, in every row that is a3 bytes from the last one.
.across:
        move.w  d0,d1
        lsr.w   #1,d1
        lea     LAND_FRACTAL,a0
        lea     (a0,d1.w),a1
        moveq   #0,d3
.row:   move.w  (a0,d3.w),d4
        asr.w   #1,d4
        move.w  d3,d5
        add.b   d0,d3                   ; a row has 256 bytes, so it goes on at its beginning
        move.w  (a0,d3.w),d1
        asr.w   #1,d1
        add.w   d1,d4
        land_random
        move.w  d6,d1
        asr.w   d2,d1
        add.w   d1,d4
        move.w  d4,(a1,d5.w)
        tst.b   d3
        bne.s   .row
        adda.w  a3,a0
        adda.w  a3,a1
        cmpa.l  a4,a0
        bcs.s   .row
        rts

; Between these rows, for every place that is d0 bytes from the last one.
.along: move.w  a3,d1
        lsr.w   #1,d1
        lea     LAND_FRACTAL,a0
        lea     (a0,d1.w),a1
        moveq   #0,d3
.next:  lea     (a0,a3.w),a2
        cmpa.l  a4,a2
        bcs.s   .column
        lea     LAND_FRACTAL,a2
.column:
        move.w  (a0,d3.w),d4
        asr.w   #1,d4
        move.w  (a2,d3.w),d1
        asr.w   #1,d1
        add.w   d1,d4
        land_random
        move.w  d6,d1
        asr.w   d2,d1
        add.w   d1,d4
        move.w  d4,(a1,d3.w)
        add.b   d0,d3
        bne.s   .column
        adda.w  a3,a0
        adda.w  a3,a1
        cmpa.l  a4,a0
        bcs.s   .next
        rts

; land_mountains: from that the heights, 0 to 63, with a ridge where it goes through 0, and the light on them. More if
; the land rises away from the eye, or to the left. A word is 4096 times the light and 64 times the height.
;
; Changes:  d0-d2, a0-a4
; Stack:    none beyond the return address
; Memory:   reads LAND_FRACTAL; LAND_SHAPE, LAND_LIGHTS, LAND_RIDGES, LAND_PATCH
; Interrupts: safe
land_mountains:
        lea     LAND_SHAPE+128,a0
        movea.l a0,a1
        moveq   #0,d0
.shape: move.w  d0,d1
        mulu.w  d1,d1
        lsr.w   #7,d1
        andi.b  #$fe,d1                 ; twice the height
        move.b  d1,-(a0)
        move.b  d1,(a1)+
        addq.w  #1,d0
        cmpi.w  #128,d0
        bne.s   .shape

        lea     LAND_FRACTAL,a0
        lea     LAND_RIDGES+128,a1
        lea     LAND_SHAPE,a2
        moveq   #0,d0
        move.w  #128*128/8-1,d2
.ridge: rept    8
        move.b  (a0)+,d0
        move.b  (a2,d0.w),(a1)+
        addq.l  #1,a0
        endr
        dbra    d2,.ridge
        lea     LAND_RIDGES,a0          ; and a row more on both sides
        lea     LAND_RIDGES+128*128,a2
        moveq   #128/4-1,d2
.beyond:
        move.l  128(a0),(a1)+
        move.l  (a2)+,(a0)+
        dbra    d2,.beyond

        lea     LAND_LIGHTS,a0          ; for differences of -128 to 126, which are twice what they are
        moveq   #-64+4,d0
.light: move.w  d0,d1
        asr.w   #3,d1
        addq.w  #3,d1
        bpl.s   .least
        moveq   #0,d1
.least: cmpi.w  #7,d1
        ble.s   .most
        moveq   #7,d1
.most:  ror.w   #4,d1
        move.w  d1,(a0)+
        addq.w  #1,d0
        cmpi.w  #64+4,d0
        bne.s   .light

        lea     LAND_RIDGES+128,a0
        lea     126(a0),a3
        lea     -126(a0),a4
        lea     LAND_PATCH,a1
        lea     LAND_LIGHTS+128,a2
        move.w  #128*128/8-1,d2
.place: rept    8
        move.b  (a3)+,d0
        sub.b   (a4)+,d0
        ext.w   d0
        moveq   #0,d1
        move.b  (a0)+,d1
        lsl.w   #5,d1
        add.w   (a2,d0.w),d1
        move.w  d1,(a1)+
        endr
        dbra    d2,.place
        lea     LAND_PATCH,a0
        moveq   #256/4-1,d2
.more:  move.l  (a0)+,(a1)+
        dbra    d2,.more
        rts

; land_banks: what is on both banks, so many steps from the river, for each light and height of a mountain; and what is
; in the river.
;
; Changes:  d0-d7, a0-a4
; Stack:    none beyond the return address
; Memory:   LAND_RISING, LAND_BANKS, LAND_WALLS, LAND_STRIPES, LAND_LAVA
; Interrupts: safe
land_banks:
; How high it is there: for each step a sum that goes up with the mountain's height.
        lea     LAND_RISING+2*3,a0      ; at the first three it is 0
        moveq   #0,d7
.step:  cmpi.w  #26,d7                  ; behind that it stays as it is
        bcc.s   .full
        addq.w  #1,d7
        move.w  d7,d0
        mulu.w  d0,d0
        moveq   #39,d1
        sub.w   d7,d1
        mulu.w  d1,d0
        lsl.l   #6,d0
        divu.w  #2197,d0                ; 256ths of its full height
        move.w  d0,d1
        mulu.w  #455,d1
        lsr.l   #8,d1
        mulu.w  #14,d0
        addi.w  #512,d0
.full:  move.w  d0,d3
        movea.l a0,a1
        moveq   #64-1,d2
.height:
        move.w  d3,d4
        clr.b   d4
        move.w  d4,(a1)
        lea     64(a1),a1
        add.w   d1,d3
        dbra    d2,.height
        addq.l  #2,a0
        cmpa.l  #LAND_RISING+64,a0
        bne.s   .step

; What it is made of. The left bank has more light than the right one.
        lea     LAND_BANKS,a1
        lea     land_materials(pc),a2
        moveq   #1,d5
.side:  moveq   #-1,d6                  ; the light
.light: lea     land_glows(pc),a0
        moveq   #0,d7                   ; the step
.away:  move.w  d6,d0
        cmpi.w  #3,d7
        bcs.s   .even
        cmpi.w  #27,d7
        bcc.s   .even
        add.w   d5,d0
.even:  tst.w   d0
        bpl.s   .least
        moveq   #0,d0
.least: cmpi.w  #7,d0
        ble.s   .most
        moveq   #7,d0
.most:  add.b   (a0)+,d0                ; 8 times how much the lava shines there
        moveq   #0,d1
        move.b  (a2,d0.w),d1
        move.w  d1,(a1)+
        addq.w  #1,d7
        cmpi.w  #32,d7
        bne.s   .away
        addq.w  #1,d6
        cmpi.w  #LAND_BANK_LIGHTS-1,d6
        bne.s   .light
        neg.w   d5
        bmi.s   .side

; Both together.
        lea     LAND_WALLS,a1
        lea     LAND_BANKS,a4
        moveq   #2-1,d5
.wall:  moveq   #8-1,d6
.lit:   lea     LAND_RISING,a0
        moveq   #0,d7
.sum:   moveq   #$30,d0                 ; the higher the lighter
        and.w   d7,d0
        lsl.w   #2,d0
        lea     (a4,d0.w),a2
        rept    16
        move.l  (a0)+,d0
        add.l   (a2)+,d0
        move.l  d0,(a1)+
        endr
        addq.w  #1,d7
        cmpi.w  #64,d7
        bne.s   .sum
        lea     64(a4),a4
        dbra    d6,.lit
        lea     (LAND_BANK_LIGHTS-8)*64(a4),a4
        dbra    d5,.wall

; The lava: 5 colours one after the other, further on the higher the mountain would be, and crust where that is low.
        lea     LAND_STRIPES,a0
        moveq   #0,d1
        moveq   #64-1,d2
.stripe:
        move.w  d1,d0
        lsr.w   #5,d0
        addq.w  #1,d0
        add.w   d0,d0
        move.w  d0,(a0)+
        addq.w  #5,d1
        cmpi.w  #5*32,d1
        bne.s   .on
        moveq   #0,d1
.on:    dbra    d2,.stripe
        lea     LAND_LAVA,a1
        moveq   #3*32/2-1,d2
.crust: move.l  #2*6*65536+2*6,(a1)+
        dbra    d2,.crust
        moveq   #3,d3
.flow:  move.w  d3,d0                   ; half of it is how far on it is
        andi.w  #62,d0
        lea     LAND_STRIPES,a0
        adda.w  d0,a0
        moveq   #32/2-1,d2
.wave:  move.l  (a0)+,(a1)+
        dbra    d2,.wave
        addq.w  #1,d3
        cmpi.w  #LAND_LAVA_ROWS,d3
        bne.s   .flow
        rts

land_glows:     incbin  "land.glo"      ; for each step from the river 8 times how much the lava shines there
land_materials: incbin  "land.mat"      ; for each of that and each light: 2 times what it is made of
land_waves:     incbin  "land.wav"      ; where the waves of the lava are: 22 .w for the columns, 32 .b for the rows, times 2
LAND_WAVE_ROWS  equ     2*22

; land_far: 8 places that far from the river.  land_near: \1 to \4 of these steps, two places each.
;
; a0  the mountains; a1  the map; a2 + 2 * the step: LAND_WALLS. Changes d0.
; Takes:    28 cycles for a place by the 68000's nominal figures
land_place macro
        move.w  (a0)+,d0
        move.w  2*(\1)(a2,d0.w),(a1)+
        endm
land_far macro
        rept    8
        land_place \1
        endr
        endm
land_near macro
        rept    2
        land_place \1
        endr
        rept    2
        land_place \2
        endr
        rept    2
        land_place \3
        endr
        rept    2
        land_place \4
        endr
        endm

; land_map: row by row from the left bank to the right one. A row that goes beyond the map's edge goes on in the
; next row. The first row does so to the left, and gets that from the last one.
;
; Changes:  d0-d7, a0-a6
; Stack:    4 bytes beyond the return address
; Memory:   reads LAND_PATCH, LAND_WALLS, LAND_LAVA; LAND_MAP
; Interrupts: safe
land_map:
        moveq   #0,d7
        move.w  #63*64,d3
.row:   move.w  d7,d0
        bsr.w   land_river
        subi.w  #131,d1
        add.w   d1,d1
        ext.l   d1
        move.l  d7,d2
        lsl.l   #8,d2
        move.l  d2,d5
        add.l   d2,d1
        add.l   d2,d1
        lea     LAND_MAP,a1
        adda.l  d1,a1

        cmpi.w  #128,d7                 ; the patch is there twice, but not in the same place
        bcs.s   .first
        addi.w  #128,d5
.first: andi.l  #LAND_PATCH_BYTES-2,d5
        lea     LAND_PATCH,a0
        adda.l  d5,a0
        moveq   #6,d1                   ; the banks are not equally steep
        move.w  (a0),d0
        moveq   #9,d2
        lsr.w   d2,d0
        and.w   d1,d0
        lea     LAND_WALLS,a2
        adda.w  d0,a2
        moveq   #64/8-1,d2
.outer: land_far 28
        dbra    d2,.outer
        moveq   #28/4-1,d2
.left:  land_near 28,27,26,25
        subq.l  #8,a2
        dbra    d2,.left

        lea     land_waves(pc),a3
        moveq   #31,d0
        and.w   d7,d0
        move.b  LAND_WAVE_ROWS(a3,d0.w),d0
        lea     LAND_LAVA,a4
        adda.w  d0,a4
        moveq   #22/2-1,d2
.lava:  rept    2
        move.w  (a0)+,d0
        and.w   d3,d0
        add.w   (a3)+,d0
        move.w  (a4,d0.w),(a1)+
        endr
        dbra    d2,.lava

        addi.w  #2*(142+63*128),d5      ; the mountains from the other half of it
        andi.w  #LAND_PATCH_BYTES-2,d5
        lea     LAND_PATCH,a0
        adda.l  d5,a0
        move.w  (a0),d0
        moveq   #9,d2
        lsr.w   d2,d0
        and.w   d1,d0
        lea     LAND_WALLS+LAND_WALL_BYTES,a2
        adda.w  d0,a2
        moveq   #28/4-1,d2
.right: land_near 1,2,3,4
        addq.l  #8,a2
        dbra    d2,.right
        moveq   #64/8-1,d2
.beyond:
        land_far 0
        dbra    d2,.beyond
        addq.w  #1,d7
        cmpi.w  #256,d7
        bne.w   .row

        lea     LAND_MAP+LAND_MAP_BYTES,a0
        lea     LAND_MAP,a2
.end:   move.w  (a0)+,(a2)+
        cmpa.l  a1,a0
        bne.s   .end
        lea     LAND_MAP,a0             ; for looking ahead from the last rows
        lea     LAND_MAP+LAND_MAP_BYTES,a1
        move.w  #LAND_MAP_BYTES/2/32-1,d2
.again: rept    8
        move.l  (a0)+,(a1)+
        endr
        dbra    d2,.again
        rts

; land_patterns: the pixels of two columns next to each other, for everything that both can look like: planes 0 to 3, a
; byte each, for movep. 512 bytes for each look of the left one.
;
; Changes:  d0-d4, a0-a4
; Stack:    none beyond the return address
; Memory:   LAND_PATTERNS, LAND_FULL
; Interrupts: safe
land_patterns:
        lea     land_looks(pc),a0
        lea     LAND_FULL,a1
        moveq   #LAND_LOOKS-1,d4
.look:  move.b  (a0)+,d0                ; two colours, for every other pixel
        moveq   #0,d2
        moveq   #4-1,d3
.plane: lsl.l   #8,d2
        lsr.b   #1,d0                   ; the lowest bit of the second one
        bcc.s   .first
        ori.b   #$55,d2
.first: btst    #3,d0                   ; and of the first one
        beq.s   .none
        ori.b   #$aa,d2
.none:  dbra    d3,.plane
        move.l  d2,(a1)+
        dbra    d4,.look

        lea     LAND_FULL,a0
        lea     LAND_PATTERNS,a1
        move.l  #$0f0f0f0f,d3
        moveq   #LAND_LOOKS-1,d4
.left:  move.l  (a0)+,d1
        lea     LAND_FULL,a2
        move.l  d3,d0
        not.l   d0
        and.l   d0,d1
        movea.l a1,a3
        moveq   #LAND_LOOKS-1,d2
.right: move.l  (a2)+,d0
        and.l   d3,d0
        or.l    d1,d0
        move.l  d0,(a3)+
        dbra    d2,.right
        lea     512(a1),a1
        dbra    d4,.left
        rts

; land_places: for each step and height in which row that is seen, and for each step and row what is just not seen; and
; where land_draw begins and clears for each row.
;
; Changes:  d0-d7, a0-a3
; Stack:    none beyond the return address
; Memory:   LAND_PLACES, land_changes and what follows
; Interrupts: safe
land_places:
        lea     land_distances(pc),a0
        lea     LAND_PLACES,a3
        lea     (land_changes+LAND_LIMITS).w,a2
        move.w  #2*LAND_ROWS,d6
        moveq   #LAND_STEPS-1,d7
.step:  moveq   #0,d0
        move.b  (a0)+,d0
        move.l  #LAND_STEEP,d2
        divu.w  d0,d2
        moveq   #0,d0
        move.w  d2,d0
        move.l  d0,d2                   ; rows for a unit of height, times 65536
        mulu.w  #LAND_EYE,d0
        addi.l  #LAND_HORIZON*65536+$ffff,d0
        move.l  d0,d5                   ; the row
        movea.l a3,a1
        move.w  d6,d4                   ; the lowest row that has no limit yet
        moveq   #-1,d1
.height:
        move.l  d5,d0
        swap    d0
        add.w   d0,d0
        bpl.s   .below
        moveq   #0,d0
.below: cmp.w   d6,d0
        ble.s   .above
        move.w  d6,d0
.above: cmp.w   d0,d4
        bls.s   .limited
.limit: move.w  d1,(a2,d4.w)            ; all that is lower than this height
        subq.w  #2,d4
        cmp.w   d0,d4
        bhi.s   .limit
.limited:
        addi.w  #land_changes,d0
        move.w  d0,(a1)
        lea     256(a1),a1
        sub.l   d2,d5
        addi.w  #256,d1
        cmpi.w  #$7fff,d1
        bne.s   .height
.rest:  move.w  d1,(a2,d4.w)            ; everything
        subq.w  #2,d4
        bpl.s   .rest
        lea     LAND_LIMIT_ROW(a2),a2
        addq.l  #2,a3
        dbra    d7,.step

        lea     land_changes.w,a0
        moveq   #0,d0                   ; the row
        moveq   #0,d1                   ; its program is so far behind the first
.row:   clr.w   (a0)
        move.w  d1,LAND_JUMPS(a0)
        addq.w  #8,d1                   ; bytes: 8, or 12 if it draws the second line too
        cmpi.w  #LAND_COPIED,d0
        bge.s   .copied
        addq.w  #4,d1
.copied:
        moveq   #0,d2                   ; every 10 rows from the top on that nothing is in save 4 bytes
        move.w  d0,d2
        divu.w  #10,d2
        add.w   d2,d2
        add.w   d2,d2
        move.w  d2,LAND_CLEARS(a0)
        addq.l  #2,a0
        addq.w  #1,d0
        cmpi.w  #LAND_ROWS+1,d0
        bne.s   .row
        rts

land_distances: incbin  "land.dis"      ; for each step
land_looks:     incbin  "land.lok"      ; for each look two colours

; land_ways: for each ray how far it is in the map from each step to the next. For the first one, and the first one that
; two columns do not share, it is from the eye.
;
; Changes:  d0-d7, a0, a5, a6
; Stack:    none beyond the return address
; Memory:   LAND_WAYS
; Interrupts: safe
;
; land_way: one step on. d1, d5  so many rows, times 2 to the 24th; d2, d6  so many columns, times 65536; d4  bytes in
; the map so far. Changes d0, d3.
land_way macro
        add.l   d1,d5
        add.l   d2,d6
        move.l  d5,d0
        swap    d0
        clr.b   d0
        move.l  d6,d3
        swap    d3
        add.w   d3,d0
        add.w   d0,d0
        move.w  d0,d3
        sub.w   d4,d0
        move.w  d3,d4
        move.w  d0,(a0)+
        endm

land_ways:
        lea     LAND_WAYS,a0
        lea     vectors_sine,a6
        lea     2*256(a6),a5            ; the cosine
        movea.l #-LAND_RAYS/2*LAND_TURN,a1
.ray:   move.l  a1,d0
        moveq   #0,d3
        move.b  d0,d3                   ; so far between two of its steps
        asr.l   #7,d0
        andi.w  #-2,d0
        move.w  (a5,d0.w),d1
        move.w  2(a5,d0.w),d4
        sub.w   d1,d4
        muls.w  d3,d4
        asr.l   #8,d4
        add.w   d4,d1
        andi.w  #2*1023,d0
        move.w  (a6,d0.w),d2
        move.w  2(a6,d0.w),d4
        sub.w   d2,d4
        muls.w  d3,d4
        asr.l   #8,d4
        add.w   d4,d2

; The steps are at 21 to 51, every 2, and at 54 to 102, every 6. Half a place across for each one ahead.
        move.w  d1,d5
        mulu.w  #19,d5
        lsl.l   #8,d5
        lsl.l   #2,d5
        addi.l  #$800000,d5             ; to the nearest place
        ext.l   d1
        lsl.l   #8,d1
        lsl.l   #3,d1
        move.w  d2,d6
        muls.w  #8*19,d6
        addi.l  #$8000,d6
        ext.l   d2
        lsl.l   #4,d2
        moveq   #0,d4
        moveq   #LAND_SHARED/2-1,d7
.shared:
        land_way
        land_way
        dbra    d7,.shared
        moveq   #0,d4
        moveq   #10/2-1,d7
.near:  land_way
        land_way
        dbra    d7,.near
        move.l  d1,d0
        lsr.l   #1,d0
        add.l   d0,d1
        move.l  d2,d0
        asr.l   #1,d0
        add.l   d0,d2
        land_way
        add.l   d1,d1
        add.l   d2,d2
        moveq   #8/2-1,d7
.far:   land_way
        land_way
        dbra    d7,.far
        lea     LAND_TURN(a1),a1
        cmpa.l  #LAND_RAYS/2*LAND_TURN,a1
        bne.w   .ray
        rts

; land_screens: two of them with nothing but the sky, and where the land begins in them: nowhere yet.
;
; Changes:  d0, d1, a0, a1
; Stack:    4 bytes beyond the return address
; Memory:   LAND_SCREENS, LAND_TOPS
; Interrupts: safe
land_screens:
        lea     LAND_SCREENS+LAND_TOP*SCREEN_LINE,a0
        bsr.s   .sky
        lea     LAND_SCREENS+SCREEN_BYTES+LAND_TOP*SCREEN_LINE,a0
        bsr.s   .sky
        lea     LAND_TOPS,a0
        lea     LAND_SCREENS+LAND_TOP*SCREEN_LINE,a1
        bsr.s   .tops
        lea     LAND_SCREENS+SCREEN_BYTES+LAND_TOP*SCREEN_LINE,a1
.tops:  move.w  #land_changes+2*LAND_ROWS,d1
        moveq   #LAND_PAIRS/2-1,d0
.two:   move.w  d1,(a0)+
        move.l  a1,(a0)+
        addq.l  #1,a1                   ; the next 8 pixels: the other byte of the words, or the next words
        move.w  d1,(a0)+
        move.l  a1,(a0)+
        addq.l  #7,a1
        dbra    d0,.two
        clr.w   (a0)+
        rts
.sky:   move.w  #2*LAND_ROWS*SCREEN_LINE/8-1,d0
        moveq   #-1,d1
.words: move.w  d1,(a0)                 ; colour 1
        addq.l  #8,a0
        dbra    d0,.words
        rts
