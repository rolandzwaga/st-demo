; Experiment: a flight over a landscape with a river of lava. A program of its own, not part of the demo.
;
; The picture is 80 columns of 4 pixels, and 60 rows of 2 lines. For each column the program walks away from the eye
; over a map of heights (tools/graphics/land.ts), in 32 steps. What is seen higher than all that was nearer is
; drawn, from there down to that. So the hills hide what is behind them.
;
; Every cycle in the inner loop is there more than a thousand times in a picture, so:
;
; - Whether something is hidden is one comparison: for each row and step land_limits has the height that is just not seen.
; - The way over the map is a table of steps, which are added to an address.
; - Two columns are drawn together, as they share bytes of the screen. While the program walks it only notes in
;   which row something else begins: the difference between what it was and what it is. Then it adds these up from the
;   top to the bottom, in an address register: that is where the pixels of both columns are in a table.
; - The row, where its difference is, and where its limits are, are one address.
; - The six nearest steps are the same for both columns.
; - Where the land is everywhere the second line of a row is copied from the first, 40 bytes at a time.
;   More would be faster, but an instruction that takes longer lets the interrupt of the sky's colours come too late.
;
; A new picture is shown every LAND_FRAMES frames. land_late counts those that took longer.

        include "atari.i"

LAND_FRAMES     equ     2
LAND_STEPS      equ     25
LAND_SHARED     equ     6               ; steps in which two columns look the same way
LAND_DARKER     equ     8               ; from this step on it is darker
LAND_DARK       equ     16              ; and from this one on still darker
LAND_KINDS      equ     21              ; by so much the numbers of its looks are higher then. The sky is the first dark one
LAND_COPIED     equ     28              ; from this row on the second lines are copied
LAND_ROWS       equ     60
LAND_PAIRS      equ     40
LAND_TOP        equ     40              ; the first line
LAND_PICTURES   equ     256             ; then it begins again
LAND_RAY        equ     2*LAND_STEPS    ; bytes in land_rays for each
LAND_ROW        equ     256             ; bytes in the map for a step ahead
LAND_AHEAD      equ     128             ; rows of the map that are there twice
LAND_MAP_BYTES  equ     256*512
LAND_SKY_LINES  equ     4               ; lines with the same colour
LAND_FLOW       equ     6               ; frames until the lava's colours move on
SCREENS         equ     land_memory
LAND_MAP        equ     land_memory+2*SCREEN_BYTES
; Below $8000 a word is enough for an address. For each row a word in all of these, so one pointer is enough too:
land_changes    equ     $3000           ; by how much what the row looks like differs from the row above it
LAND_JUMPS      equ     $80             ; and so far behind it, where land_draw begins if this is the first row
LAND_CLEARS     equ     $100            ; the same for clearing
LAND_LIMITS     equ     $180            ; and for each step the height, and what is there, that is just not seen above it
LAND_LIMIT_ROW  equ     2*(LAND_ROWS+1)
LAND_TOPS_BYTES equ     6*LAND_PAIRS+2

; The timer that counts lines. The Concise Atari ST Reference Guide, 1.24 and 1.26, and "Interrupts,
; rasters, borders and other stuff" by Stefan Posthuma, ST NEWS volume 4 issue 3.
mfp_enable_a    equ     $fffffa07
mfp_service_a   equ     $fffffa0f
timer_b_control equ     $fffffa1b
timer_b_data    equ     $fffffa21
timer_b_vector  equ     $120
TIMER_B_BIT     equ     0
COUNT_LINES     equ     8

        org     LOAD_ADDRESS
        bra.w   main
        include "crash_record.s"

main:
        lea     stack_top,sp
        bsr.w   exceptions_install
        bsr.w   drives_wait_off
        bsr.w   interrupts_take
        bsr.w   land_init
        lea     SCREENS,a0
        lea     land_colours,a1
        bsr.w   screen_show
        move.l  #timer_b,timer_b_vector.w
        bset    #TIMER_B_BIT,mfp_enable_a.w
        bset    #TIMER_B_BIT,mfp_mask_a.w
        move.l  #land_vbl,vbl_vector.w

.next:  move.w  land_picture,d0
        bsr.w   land_draw
        move.l  _frclock.w,d0           ; it may take the place of the other one now
        sub.l   land_changed,d0
        cmpi.l  #LAND_FRAMES,d0
        bcs.s   .early
        addq.w  #1,land_late
.early: move.l  _frclock.w,d0
        sub.l   land_changed,d0
        cmpi.l  #LAND_FRAMES-1,d0
        bcs.s   .early
        moveq   #0,d0
        move.w  land_hidden,d0
        eori.w  #1,land_hidden
        mulu.w  #SCREEN_BYTES,d0
        lea     SCREENS,a0
        adda.l  d0,a0
        bsr.w   screen_address
        move.l  _frclock.w,d0
.same:  cmp.l   _frclock.w,d0
        beq.s   .same
        move.l  _frclock.w,land_changed
        move.w  land_picture,d0
        addq.w  #1,d0
        andi.w  #LAND_PICTURES-1,d0
        move.w  d0,land_picture
        bra.s   .next

; land_vbl: count the frame, let the lava flow, and start the colours of the sky.
;
; Changes:  nothing
; Stack:    12 bytes beyond the exception frame
land_vbl:
        addq.l  #1,_frclock.w
        movem.l d0/a0-a1,-(sp)
        clr.w   (palette+2).w
        move.b  #0,timer_b_control.w    ; stop it, so that it begins with what it gets now
        move.b  #LAND_TOP,timer_b_data.w
        move.b  #COUNT_LINES,timer_b_control.w
        move.b  #LAND_SKY_LINES,timer_b_data.w ; and this is what it goes on with
        move.w  land_sky(pc),timer_b+2
        move.l  #land_sky+2,land_sky_next
        subq.w  #1,land_flow
        bpl.s   .flows
        move.w  #5*LAND_FLOW-1,land_flow
.flows: moveq   #0,d0
        move.w  land_flow,d0
        divu.w  #LAND_FLOW,d0
        add.w   d0,d0
        lea     land_lava,a0
        adda.w  d0,a0
        lea     (palette+20).w,a1
        move.l  (a0)+,(a1)+
        move.l  (a0)+,(a1)+
        move.w  (a0),(a1)
        movem.l (sp)+,d0/a0-a1
        rte

; timer_b: every LAND_SKY_LINES lines the next colour of the sky, down to the bottom of the land.
;
; It must be there before the next line begins, whatever instruction the program was in. So the colour is
; in the program itself, and the one after it is only fetched then.
;
; Changes:  nothing
; Stack:    4 bytes beyond the exception frame
; Memory:   colour 1, timer_b itself, land_sky_next
timer_b:
        move.w  #0,(palette+2).w
        move.l  a0,-(sp)
        movea.l land_sky_next(pc),a0
        tst.w   (a0)
        bpl.s   .more
        move.b  #0,timer_b_control.w
        bra.s   .done
.more:  move.w  (a0)+,timer_b+2
        move.l  a0,land_sky_next
.done:  movea.l (sp)+,a0
        bclr    #TIMER_B_BIT,mfp_service_a.w
        rte

land_sky:       incbin  "land.sky"
land_sky_next:  dc.l    land_sky
land_flow:      dc.w    0

; land_init: the map, with its first rows once more behind it, and two screens with nothing but the sky.
;
; Changes:  d0-d2, a0, a1
; Stack:    4 bytes beyond the return address
; Memory:   also land_changes and what follows it, and land_tops
land_init:
        lea     SCREENS,a0
        move.w  #2*SCREEN_BYTES/4-1,d0
        moveq   #0,d1
.clear: move.l  d1,(a0)+
        dbra    d0,.clear
        lea     land_map,a1
        move.w  #LAND_MAP_BYTES/4-1,d0
.map:   move.l  (a1)+,(a0)+
        dbra    d0,.map
        lea     land_map,a1
        move.w  #LAND_AHEAD*512/4-1,d0
.again: move.l  (a1)+,(a0)+
        dbra    d0,.again
        lea     land_limits_there,a1
        lea     (land_changes+LAND_LIMITS).w,a0
        move.w  #(LAND_ROWS+1)*LAND_STEPS-1,d0
.limits: move.w (a1)+,(a0)+
        dbra    d0,.limits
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
        lea     SCREENS+LAND_TOP*SCREEN_LINE,a0
        bsr.s   .sky
        lea     SCREENS+SCREEN_BYTES+LAND_TOP*SCREEN_LINE,a0
        bsr.s   .sky
        lea     land_tops,a0
        lea     SCREENS+LAND_TOP*SCREEN_LINE,a1
        bsr.s   .tops
        lea     SCREENS+SCREEN_BYTES+LAND_TOP*SCREEN_LINE,a1
.tops:  moveq   #LAND_PAIRS/2-1,d0
.two:   move.w  #land_changes,(a0)+
        move.l  a1,(a0)+
        addq.l  #1,a1                   ; the next 8 pixels: the other byte of the words, or the next words
        move.w  #land_changes,(a0)+
        move.l  a1,(a0)+
        addq.l  #7,a1
        dbra    d0,.two
        clr.w   (a0)+
        rts
.sky:   move.w  #2*LAND_ROWS*SCREEN_LINE/8-1,d0
.words: move.l  #$ffff0000,(a0)+        ; colour 1
        clr.l   (a0)+
        dbra    d0,.words
        rts

; What is common to all steps: \1 which one, \2 how many bytes to skip if it is hidden.
;
; a1.l  the ray; a6.l  the place in the map; a3.w  the row that has been reached, in land_changes; a2.l  land_rows
; d7  what the row below that looks like; d6.w  bits 8 to 15 are 0. Changes d1.
;
; Takes:    by the 68000's figures, as the ST rounds them: 44 cycles if it is hidden. If not 40, and 40 for the left
;           column, 48 for the right one, 60 for both.
walk    macro
        adda.w  (a1)+,a6
        move.w  (a6),d1                 ; height, and what is there
        cmp.w   LAND_LIMITS+(\1)*LAND_LIMIT_ROW(a3),d1
        ble.s   *+2+\2
        endm

left    macro
        walk    \1,12
        sub.b   d1,d7                   ; the difference to what it looks like from here on
        add.b   d7,(a3)
        move.b  d1,d7
        clr.b   d1
        movea.w 2*(\1)(a2,d1.w),a3
        endm

right   macro                           ; as words, with the sign: the left byte counts what the right one carries
        walk    \1,16
        move.b  d1,d6
        sub.w   d6,d7
        add.w   d7,d7
        add.w   d7,(a3)
        move.w  d6,d7
        clr.b   d1
        movea.w 2*(\1)(a2,d1.w),a3
        endm

both    macro
        walk    \1,18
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
; Memory:   the screen, land_tops, land_changes
; Interrupts: safe
; Takes:    263,554 cycles on average over the whole flight, measured in Hatari on a PAL ST; up to 271,739 over
;           32 pictures. LAND_FRAMES frames have 320,512.
land_draw:
        lsl.w   #3,d0
        lea     land_eye,a0
        adda.w  d0,a0
        move.l  (a0)+,d1                ; its place in the map
        moveq   #0,d2
        move.w  (a0),d2                 ; the ray at the left edge
        lea     LAND_MAP,a0
        adda.l  d1,a0
        lea     land_rays+2*LAND_RAY,a1 ; between those of the two columns
        adda.l  d2,a1
        lea     land_rows,a2
        moveq   #2*LAND_KINDS,d3
        move.l  #land_patterns+2*LAND_KINDS*(512+4),d4 ; the sky
        lea     land_tops,a4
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
        both    which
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
        left    which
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
        right   which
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
        rept    LAND_ROWS-LAND_COPIED
        rept    4                       ; 160 bytes
        movem.l (a0)+,d0-d7/a1-a2
        movem.l d0-d7/a1-a2,SCREEN_LINE-40(a0)
        endr
        lea     SCREEN_LINE(a0),a0
        endr
        rts

land_end:
land_bitmap:    ds.l    1
land_picture:   dc.w    0
land_hidden:    dc.w    1               ; the screen that is not seen
land_changed:   dc.l    0               ; the frame from which the last picture is seen
land_late:      dc.w    0
land_tops:      ds.b    2*LAND_TOPS_BYTES ; for each screen and pair: .w where the land began, in land_changes, .l the
                                        ; pair's first byte on the screen. Then .w 0
land_colours:   incbin  "land.pal"      ; the palette, and what the lava goes through
land_lava       equ     land_colours+32

        include "drives.s"
        include "exceptions.s"
        include "interrupts.s"
        include "music.s"
        include "palette.s"
        include "screen.s"

        even
land_eye:       incbin  "land.eye"      ; for each picture: .l place in the map, .w first ray, .w nothing
land_patterns:  incbin  "land.pat"      ; for what two columns look like, as a word: their pixels
land_rays:      incbin  "land.ray"      ; for each ray and step: how far that is in the map
land_rows:      incbin  "land.row"      ; for each height and step, 256 bytes for a height: the row's places in the next two
land_limits_there:                      ; moved to land_changes+LAND_LIMITS
                incbin  "land.lim"
land_map:       incbin  "land.map"

        ds.b    1024
stack_top:
        cnop    0,256
land_memory:                            ; and what follows: not on the disk
