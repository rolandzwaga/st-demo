; The crash that is none. It takes over from solid.s in the middle of the music: the last picture stays,
; the sound hangs, and there are bombs, as when the ROM gives up on a program. Then there are more and more
; of them. They turn into crosses, and these into pentagrams. The music begins again, and the
; pentagrams fly up and are the pixels of a cross in space: 24 of them, the nearer the bigger.
; tools/graphics/crash.ts is the model of it. docs/effects.md says how it works.
;
; Nothing here is clipped: a test looks at all pictures for that.
;
; There is one program for each size of a pentagram at each of the 16 places in a word. crash_make writes
; them while the bombs are looked at: only the parts of the picture that change, without any loop.
;
; Uses vectors_turn (vectors.s), and what solid.s has in common with it.

CRASH_BOBS      equ     24              ; bombs, crosses, pentagrams
CRASH_SCREENS   equ     4               ; it draws ahead on so many. The fifth has the frozen picture.
CRASH_SMALLEST  equ     16              ; sizes of pentagrams, in steps of 2
CRASH_LARGEST   equ     34
CRASH_SIZES     equ     (CRASH_LARGEST-CRASH_SMALLEST)/2+1
CRASH_TURNS     equ     12              ; what turns: three shapes in four widths

; Frames from when the picture freezes:
CRASH_BOMBS     equ     20              ; the first bombs
CRASH_FIRST     equ     3
CRASH_FLOOD     equ     100             ; another one every 2 frames
CRASH_DIES      equ     146             ; the picture behind them gets dark, and the sound dies
CRASH_SILENT    equ     166
CRASH_SWAP      equ     168             ; picture 0 is seen
; Pictures:
CRASH_TURN      equ     6               ; the first bomb turns
CRASH_STAR      equ     70              ; the first cross turns
CRASH_LEAP      equ     128             ; the first pentagram leaps, and the music is back
CRASH_FLIGHT    equ     32              ; pictures that takes
CRASH_GOES      equ     CRASH_LEAP+448  ; the first one is not there any more, and then one less every 2 pictures
CRASH_HOLD      equ     CRASH_SWAP+CRASH_LEAP
; Frames of the tune. It goes on with bars 4 to 10, and then with bar 47, as if nothing had happened.
CRASH_AGAIN     equ     342
CRASH_LEAVES    equ     939
CRASH_RETURNS   equ     4011

; The cross, in sixteenths of a pixel:
CRASH_SPACING   equ     20*16
CRASH_AWAY      equ     170*16
CRASH_THICK     equ     184             ; half the size of a pentagram, in sixteenths, in its middle

LOOM_LEFT       equ     48              ; the big pentagram behind it: its first pixel
LOOM_GROUPS     equ     14              ; and how many groups of 16

; Memory, behind that of solid.s. It must not reach the samples, which crash_frame puts there:
CRASH_CODE      equ     SOLID_NOISE+SOLID_NOISE_BYTES
CRASH_CODE_BYTES equ    118000          ; a test works out that it is enough
CRASH_END       equ     (CRASH_CODE+CRASH_CODE_BYTES+3)&-4
; What solid_init unpacks, where main.s has room for SOLID_SPARE bytes:
solid_unpacked  equ     solid_spare
vectors_nearness equ    solid_unpacked+VECTORS_NEARNESS_PART
vectors_shares  equ     solid_unpacked+VECTORS_SHARES_PART
solid_text      equ     solid_unpacked+SOLID_TEXT_PART ; SOLID_TEXT_LINES lines of SOLID_TEXT_GROUPS groups of 4 words, and of
                                        ; SOLID_OTHER_GROUPS of the other text
solid_lights    equ     solid_unpacked+SOLID_LIGHTS_PART ; the colours of the letters in 16 levels of light, 8 words each
solid_breaks    equ     solid_unpacked+SOLID_BREAKS_PART ; 8 bytes for each picture with bad reception: BREAK_PICTURE
crash_sprites   equ     solid_unpacked+CRASH_SPRITES_PART ; the bomb, the cross and the pentagram in four widths: planes 0 and 1.
                                        ; Then the pentagrams in all sizes: where one is, and planes 0 and 1, word by word
crash_greys     equ     solid_unpacked+CRASH_GREYS_PART ; for the big pentagram: 80 times its star, the A in it, and the ring of that
; And behind it:
crash_table     equ     solid_unpacked+SOLID_DATA_BYTES ; for each sprite two longs: its program, and the one that wipes it off
crash_lists     equ     crash_table+8*(16*CRASH_SIZES+CRASH_TURNS) ; what is on each screen
CRASH_LIST      equ     6*CRASH_BOBS    ; .w place, .l the program that wipes it off
SOLID_SPARE     equ     crash_lists+CRASH_LIST*CRASH_SCREENS-solid_spare

; Variables with short addresses, behind those of vectors.s:
crash_spots     equ     $a00            ; 3 .w  for each: column, line, half the size
crash_units     equ     crash_spots+6*CRASH_BOBS ; 9 .w  steps along the arms, up, and to the front
crash_line      equ     crash_units+18  ; 5 * 3 .w  a line of a sprite while it is moved

; crash_init: for solid_init.
;
; Changes:  a0
; Stack:    none beyond the return address
crash_init:
        lea     crash_clock(pc),a0
        clr.l   (a0)+                   ; crash_clock, crash_ready
        move.l  #-1,(a0)+               ; crash_shown, crash_chosen
        clr.l   (a0)                    ; crash_made, crash_volume
        rts

; crash_frame: instead of solid_frame from when the last picture of the solid cross is drawn: get
; ready, and then draw as far ahead as there are screens.
;
; Changes:  all registers but a7
; Stack:    18 bytes beyond the return address
; Memory:   the end of RAM as well, for the samples: this effect does not reach that far
crash_frame:
        tst.w   crash_made
        bne.s   .made
        bsr.w   crash_make
        move.w  #1,crash_made
.made:  tst.w   crash_clock             ; the screens are still seen
        beq.s   .done
        cmpi.w  #1,crash_made
        bne.s   .next
        bsr.w   crash_clear
        bsr.s   crash_loom
        bsr.w   samples_expand          ; the stars were where the samples are, and before the plasma there is no time for it
        move.w  #2,crash_made
.next:  move.w  crash_ready(pc),d7
        move.w  d7,d0
        sub.w   crash_shown(pc),d0
        cmpi.w  #CRASH_SCREENS,d0
        bge.s   .done
        move.l  sequence_due,d1
        sub.l   _frclock.w,d1           ; frames that are left
        ble.s   .done
        ext.l   d0
        cmp.l   d1,d0
        bgt.s   .done
        bsr.w   crash_picture
        addq.w  #1,crash_ready
        bra.s   .next
.done:  rts

; crash_loom: the big pentagram behind the cross, in planes 2 and 3 of four empty screens. Nothing else
; touches these planes, so it stays there.
;
; Changes:  d0-d3, a0-a3
; Stack:    4 bytes beyond the return address
; Memory:   the screens; SOLID_NOISE, which is not needed any more, to unpack it
; Interrupts: safe
crash_loom:
        lea     crash_loom_words,a0
        lea     vectors_memory+SOLID_NOISE,a1
        lea     crash_loom_bytes,a2
        bsr.w   unpack
        lea     vectors_memory+LOOM_LEFT/2+4,a2
        moveq   #CRASH_SCREENS-1,d0
.screen: lea    vectors_memory+SOLID_NOISE,a0
        moveq   #LOOM_GROUPS-1,d1       ; column by column, plane by plane
.group: moveq   #2-1,d2
.plane: movea.l a2,a1
        move.w  #200-1,d3
.line:  move.w  (a0)+,(a1)
        lea     SCREEN_LINE(a1),a1
        dbra    d3,.line
        addq.l  #2,a2
        dbra    d2,.plane
        addq.l  #4,a2
        dbra    d1,.group
        lea     SCREEN_BYTES-8*LOOM_GROUPS(a2),a2
        dbra    d0,.screen
        rts

; crash_clear: four empty screens, and nothing on them to be wiped off.
;
; Changes:  d0-d7, a0-a2
; Stack:    none beyond the return address
; Interrupts: safe
crash_clear:
        moveq   #0,d0
        moveq   #0,d1
        moveq   #0,d2
        moveq   #0,d3
        moveq   #0,d4
        moveq   #0,d5
        moveq   #0,d6
        movea.l d0,a1
        lea     vectors_memory+CRASH_SCREENS*SCREEN_BYTES,a0
        move.w  #CRASH_SCREENS*SCREEN_BYTES/128-1,d7
.clear: rept    4
        movem.l d0-d6/a1,-(a0)
        endr
        dbra    d7,.clear
        lea     crash_lists,a0
        lea     crash_nothing(pc),a1
        moveq   #CRASH_SCREENS*CRASH_BOBS-1,d7
.list:  move.w  d0,(a0)+
        move.l  a1,(a0)+
        dbra    d7,.list
crash_nothing:
        rts

; The instructions of which the programs are made. a1 is 8 bytes before the sprite's place.
crash_parts:
        move.l  #0,8(a1)
        andi.l  #0,8(a1)
        ori.l   #0,8(a1)
        move.l  d0,8(a1)
        rts
PART_MOVE       equ     0
PART_AND        equ     8
PART_OR         equ     16
PART_WIPE       equ     24
PART_END        equ     28

; crash_make: write the programs. From one sprite of each size, as the host made it.
;
; Changes:  d0-d7, a0-a6
; Stack:    8 bytes beyond the return address
; Memory:   crash_table, CRASH_CODE, crash_line
; Interrupts: safe
crash_make:
        lea     vectors_memory+CRASH_CODE,a3
        lea     crash_parts(pc),a2

; Four that wipe off 1 to 4 groups of 16 pixels, from the largest sprite's last line up to the first.
; They are entered in the middle for the others.
        lea     crash_wipes(pc),a4
        moveq   #1-1,d7
.wipe:  move.l  a3,(a4)+
        move.w  #(CRASH_LARGEST-1)*SCREEN_LINE+8,d6
.up:    move.w  d6,d5
        move.w  d7,d4
.across: move.w PART_WIPE(a2),(a3)+
        move.w  d5,(a3)+
        addq.w  #8,d5
        dbra    d4,.across
        subi.w  #SCREEN_LINE,d6
        bpl.s   .up
        move.w  PART_END(a2),(a3)+
        addq.w  #1,d7
        cmpi.w  #4,d7
        bne.s   .wipe

; What turns, 16 x 16 pixels at the beginning of a word. It covers all of them.
        lea     crash_sprites,a0
        lea     crash_table+8*16*CRASH_SIZES,a4
        moveq   #CRASH_TURNS-1,d7
.turn:  move.l  a3,(a4)+
        move.l  crash_wipes(pc),d0
        addi.l  #(CRASH_LARGEST-16)*4,d0
        move.l  d0,(a4)+
        moveq   #16-1,d6
        moveq   #8,d5
.line:  move.w  PART_MOVE(a2),(a3)+
        move.l  (a0)+,(a3)+
        move.w  d5,(a3)+
        addi.w  #SCREEN_LINE,d5
        dbra    d6,.line
        move.w  PART_END(a2),(a3)+
        dbra    d7,.turn

; The pentagrams.
        lea     crash_table,a4
        moveq   #CRASH_SMALLEST,d7
.size:  moveq   #0,d5                   ; place in the word
.shift: move.l  a3,(a4)+
        move.w  d7,d0                   ; groups of 16 pixels that it touches
        add.w   d5,d0
        addi.w  #15,d0
        lsr.w   #4,d0
        move.w  d0,d1
        lsl.w   #2,d1
        lea     crash_wipes-4(pc),a1
        movea.l (a1,d1.w),a1
        moveq   #CRASH_LARGEST,d2
        sub.w   d7,d2
        mulu.w  d1,d2
        adda.w  d2,a1
        move.l  a1,(a4)+
        movea.l a0,a1
        moveq   #8,d6
        move.w  d7,d4
        subq.w  #1,d4
.row:   movem.w d4/d6,-(sp)
        lea     crash_line.w,a5
        moveq   #0,d0
        rept    7
        move.l  d0,(a5)+
        endr
        move.w  d0,(a5)
        lea     crash_line.w,a5
        move.w  d7,d3
        subq.w  #1,d3
        lsr.w   #4,d3                   ; groups in the sprite, less 1
.group: moveq   #3-1,d2
.word:  moveq   #0,d0
        move.w  (a1)+,d0
        swap    d0
        lsr.l   d5,d0
        or.w    d0,6(a5)
        swap    d0
        or.w    d0,(a5)+
        dbra    d2,.word
        dbra    d3,.group
        lea     crash_line.w,a5
        moveq   #4-1,d3
.write: move.w  (a5)+,d0                ; which pixels it covers
        move.l  (a5)+,d1
        move.w  d0,d2
        beq.s   .nothing
        swap    d2
        move.w  d0,d2
        cmpi.l  #-1,d2
        bne.s   .partly
        move.w  PART_MOVE(a2),(a3)+
        bra.s   .value
.partly:
        cmp.l   d1,d2
        beq.s   .or                     ; colour 3 everywhere
        not.l   d2
        move.w  PART_AND(a2),(a3)+
        move.l  d2,(a3)+
        move.w  d6,(a3)+
        tst.l   d1
        beq.s   .nothing
.or:    move.w  PART_OR(a2),(a3)+
.value: move.l  d1,(a3)+
        move.w  d6,(a3)+
.nothing:
        addq.w  #8,d6
        dbra    d3,.write
        movem.w (sp)+,d4/d6
        addi.w  #SCREEN_LINE,d6
        dbra    d4,.row
        move.w  PART_END(a2),(a3)+
        addq.w  #1,d5
        cmpi.w  #16,d5
        bne.w   .shift
        movea.l a1,a0                   ; the next size
        addq.w  #2,d7
        cmpi.w  #CRASH_LARGEST+2,d7
        bne.w   .size
        rts

; crash_picture: draw one.
;
; In:       d7.w  its number
; Changes:  all registers but a7
; Stack:    12 bytes beyond the return address
; Memory:   its screen, and the list of what is on it; crash_spots and what follows
; Interrupts: safe
crash_picture:
        move.w  d7,-(sp)
        cmpi.w  #CRASH_LEAP,d7
        blt.s   .row
        move.w  d7,d0
        subi.w  #CRASH_LEAP,d0
        bsr.w   vectors_turn
        bsr.w   crash_spots_set
.row:   move.w  (sp),d7
        moveq   #CRASH_SCREENS-1,d0
        and.w   d7,d0
        move.w  d0,d1
        mulu.w  #SCREEN_BYTES,d0
        lea     vectors_memory-8,a4
        adda.l  d0,a4
        mulu.w  #CRASH_LIST,d1
        lea     crash_lists,a5
        adda.l  d1,a5

        movea.l a5,a2
        moveq   #0,d0
        moveq   #CRASH_BOBS-1,d1
.wipe:  movea.l a4,a1
        adda.w  (a2)+,a1
        movea.l (a2)+,a0
        jsr     (a0)
        dbra    d1,.wipe

        cmpi.w  #CRASH_LEAP,(sp)
        bge.s   .cross

; In the row: which shape, and how far it has turned.
        lea     crash_table+8*16*CRASH_SIZES,a6
        moveq   #0,d6                   ; which one
        move.w  #100*SCREEN_LINE,d5     ; its place
.bob:   move.w  (sp),d0
        sub.w   d6,d0
        sub.w   d6,d0
        moveq   #4,d1                   ; the first of the four widths
        subi.w  #CRASH_STAR,d0
        bpl.s   .turning
        moveq   #0,d1
        addi.w  #CRASH_STAR-CRASH_TURN,d0
        bpl.s   .turning
        moveq   #0,d0
.turning:
        cmpi.w  #4,d0
        blt.s   .narrower
        addq.w  #4,d1                   ; it gets wider again, as the next shape
        subq.w  #7,d0
        neg.w   d0
        bpl.s   .narrower
        moveq   #0,d0
.narrower:
        add.w   d1,d0
        lsl.w   #3,d0
        movea.l (a6,d0.w),a0
        move.w  d5,(a5)+
        move.l  4(a6,d0.w),(a5)+
        lea     (a4,d5.w),a1
        jsr     (a0)
        addq.w  #8,d5
        addq.w  #1,d6
        cmpi.w  #20,d6
        bne.s   .same
        move.w  #116*SCREEN_LINE,d5
.same:  cmpi.w  #CRASH_BOBS,d6
        bne.s   .bob
        addq.l  #2,sp
        rts

; In space: the far ones first. The three axes of the cross say in which order that is.
.cross: moveq   #0,d0
        tst.w   (vectors_axes+4).w
        bmi.s   .left
        addq.w  #4,d0
.left:  tst.w   (vectors_axes+10).w
        bmi.s   .below
        addq.w  #2,d0
.below: tst.w   (vectors_axes+16).w
        bmi.s   .behind
        addq.w  #1,d0
.behind:
        mulu.w  #CRASH_BOBS,d0
        lea     crash_orders,a2
        adda.w  d0,a2
        lea     crash_table,a6
        lea     crash_ease,a3
        moveq   #CRASH_BOBS-1,d7
.next:  moveq   #0,d6
        move.b  (a2)+,d6
        move.w  (sp),d0                 ; in the end they go, one by one, and only the big one stays
        subi.w  #CRASH_GOES,d0
        bmi.s   .stays
        lsr.w   #1,d0
        cmp.w   d6,d0
        bge.w   .gone
.stays: move.w  d6,d0
        add.w   d0,d0
        add.w   d6,d0
        add.w   d0,d0
        lea     crash_spots.w,a0
        movem.w (a0,d0.w),d1-d3         ; column, line, half the size
        move.w  (sp),d0
        subi.w  #CRASH_LEAP,d0
        sub.w   d6,d0
        cmpi.w  #CRASH_FLIGHT,d0
        bge.s   .there
        tst.w   d0
        bpl.s   .flies
        moveq   #0,d0
.flies: add.w   d0,d0
        move.w  (a3,d0.w),d0            ; how much of the way
        moveq   #100+8,d5               ; from its place in the row
        cmpi.w  #20,d6
        blt.s   .upper
        subi.w  #20,d6
        moveq   #116+8,d5
.upper: lsl.w   #4,d6
        addq.w  #8,d6
        sub.w   d6,d1
        muls.w  d0,d1
        asr.l   #8,d1
        add.w   d6,d1
        sub.w   d5,d2
        muls.w  d0,d2
        asr.l   #8,d2
        add.w   d5,d2
        subq.w  #8,d3
        muls.w  d0,d3
        asr.l   #8,d3
        addq.w  #8,d3
.there: sub.w   d3,d1                   ; its corner
        sub.w   d3,d2
        subi.w  #CRASH_SMALLEST/2,d3
        lsl.w   #4,d3
        moveq   #15,d0
        and.w   d1,d0
        add.w   d0,d3
        lsl.w   #3,d3
        lsr.w   #4,d1
        lsl.w   #3,d1
        mulu.w  #SCREEN_LINE,d2
        add.w   d1,d2
        movea.l (a6,d3.w),a0
        move.w  d2,(a5)+
        move.l  4(a6,d3.w),(a5)+
        lea     (a4,d2.w),a1
        jsr     (a0)
        dbra    d7,.next
        addq.l  #2,sp
        rts
.gone:  clr.w   (a5)+
        move.l  #crash_nothing,(a5)+
        dbra    d7,.next
        addq.l  #2,sp
        rts

; crash_spots_set: where the pixels of the cross are: 8 above each other, and 2 arms of 2, twice, one
; behind the other. A pixel is a sum of whole steps along the three axes.
;
; In:       vectors_axes
; Out:      crash_spots
; Changes:  d0-d7, a0, a1
; Stack:    12 bytes beyond the return address
crash_spots_set:
        lea     vectors_axes.w,a0
        lea     crash_units.w,a1
        moveq   #3-1,d1
.right: move.w  (a0)+,d0
        times   #CRASH_SPACING,d0
        move.w  d0,(a1)+
        dbra    d1,.right
        moveq   #6-1,d1
.others: move.w (a0)+,d0
        times   #CRASH_SPACING/2,d0
        move.w  d0,(a1)+
        dbra    d1,.others

        lea     crash_units.w,a0
        lea     crash_spots.w,a1
        neg.w   12(a0)                  ; the back
        neg.w   14(a0)
        neg.w   16(a0)
        bsr.s   .layer
        neg.w   12(a0)                  ; the front
        neg.w   14(a0)
        neg.w   16(a0)

.layer: movem.w 6(a0),d0-d5             ; half a step up, and to this layer
        move.w  d0,d6                   ; 7 halves down
        lsl.w   #3,d6
        sub.w   d0,d6
        sub.w   d6,d3
        move.w  d1,d6
        lsl.w   #3,d6
        sub.w   d1,d6
        sub.w   d6,d4
        move.w  d2,d6
        lsl.w   #3,d6
        sub.w   d2,d6
        sub.w   d6,d5
        moveq   #0,d7
.beam:  bsr.s   .spot
        cmpi.w  #2,d7
        bne.s   .higher
        movem.w d3-d5,-(sp)             ; the arms are here
.higher:
        add.w   d0,d3
        add.w   d0,d3
        add.w   d1,d4
        add.w   d1,d4
        add.w   d2,d5
        add.w   d2,d5
        addq.w  #1,d7
        cmpi.w  #8,d7
        bne.s   .beam
        movem.w (sp)+,d3-d5
        movem.w (a0),d0-d2
        sub.w   d0,d3
        sub.w   d0,d3
        sub.w   d1,d4
        sub.w   d1,d4
        sub.w   d2,d5
        sub.w   d2,d5
        bsr.s   .spot
        bsr.s   .step
        bsr.s   .spot
        bsr.s   .step                   ; there is one of the beam already
        bsr.s   .step
        bsr.s   .spot
        bsr.s   .step
        ; fall through

; One of them. In: d3-d5.w  right, up, towards us; a1.l  where to put it.
.spot:  movem.w d3-d5,-(sp)
        move.w  #CRASH_AWAY,d6
        sub.w   d5,d6
        move.l  #CRASH_AWAY*8192,d5
        divu.w  d6,d5                   ; 8192 is as big as it is
        muls.w  d5,d3
        swap    d3
        asr.w   #1,d3
        addi.w  #160,d3
        move.w  d3,(a1)+
        muls.w  d5,d4
        swap    d4
        asr.w   #1,d4
        neg.w   d4
        addi.w  #100,d4
        move.w  d4,(a1)+
        mulu.w  #CRASH_THICK,d5
        swap    d5
        lsr.w   #1,d5
        move.w  d5,(a1)+
        movem.w (sp)+,d3-d5
        rts
.step:  add.w   d0,d3
        add.w   d1,d4
        add.w   d2,d5
        rts

; crash_vbl: interrupt handler, level 4, once per frame, from when the picture has frozen.
;
; Changes:  nothing
; Stack:    64 bytes beyond the exception frame
; Memory:   _frclock, the palette, the video base, the sound chip, the variables below, those
;           of solid_follow, what music_jump changes; the frozen picture, for the bombs
crash_vbl:
        addq.l  #1,_frclock.w
        movem.l d0-d4/a0-a3,-(sp)
        lea     crash_clock(pc),a3
        addq.w  #1,(a3)
        move.w  (a3),d3

; The tune stands still, and goes on elsewhere.
        cmpi.w  #CRASH_HOLD,d3
        bcc.s   .music
        bsr.w   crash_sound
        bra.s   .heard
.music: move.w  #CRASH_AGAIN,d1
        cmpi.w  #CRASH_HOLD,d3
        beq.s   .jump
        bsr.w   music_position
        move.w  #CRASH_RETURNS,d1
        cmpi.w  #CRASH_LEAVES,d0
        bne.s   .tick
.jump:  move.w  d1,d0
        bsr.w   music_jump
.tick:  bsr.w   music_tick
        lea     crash_clock(pc),a3
.heard: bsr.w   solid_follow

; What is seen in this frame.
        move.w  crash_chosen-crash_clock(a3),d4
        move.w  d4,crash_shown-crash_clock(a3)
        bpl.s   .pictures
        move.w  #$777,(palette+30).w
        bsr.w   crash_bombs
        move.w  d3,d0
        subi.w  #CRASH_DIES,d0
        bmi.s   .choose
        ext.l   d0
        divu.w  #FADE_FRAMES,d0
        neg.w   d0
        addq.w  #FADE_FULL-1,d0
        ble.s   .black
        move.w  d0,fade_level
        bsr.w   solid_palette
        bra.s   .choose
.black: lea     (palette+2).w,a0
        moveq   #14-1,d0
.dark:  clr.w   (a0)+
        dbra    d0,.dark
        bra.s   .choose
.pictures:
        lea     palette.w,a0
        clr.w   (a0)+
        moveq   #0,d3                   ; behind it is nothing to be seen yet
        move.w  d4,d0
        subi.w  #CRASH_LEAP,d0
        bmi.s   .four
        lsr.w   #3,d0                   ; crash_greys has more steps than there are
        move.w  d0,d3
        add.w   d0,d0
        add.w   d0,d3
        add.w   d3,d3
.four:  moveq   #4-1,d0                 ; the same three in front of each of its colours
.three: lea     crash_colours(pc),a1
        cmpi.w  #CRASH_STAR,d4
        blt.s   .bomb
        addq.l  #6,a1
.bomb:  moveq   #3-1,d2
        bsr.w   solid_colours
        subq.w  #1,d0
        bmi.s   .all
        movea.l #crash_greys,a1
        adda.w  d3,a1
        addq.w  #2,d3
        moveq   #1-1,d2
        bsr.w   solid_colours
        bra.s   .three
.all:   move.w  crash_clock(pc),d3

; And in the next one.
.choose:
        move.w  d3,d1
        subi.w  #CRASH_SWAP-1,d1
        bmi.s   .done
        cmp.w   crash_ready(pc),d1
        bge.s   .late
        move.w  d1,crash_chosen-crash_clock(a3)
        andi.w  #CRASH_SCREENS-1,d1
        mulu.w  #SCREEN_BYTES,d1
        lea     vectors_memory,a0
        adda.l  d1,a0
        bsr.w   screen_address
.done:  movem.l (sp)+,d0-d4/a0-a3
        rte
.late:  move.l  sequence_due,d1         ; nobody sees it at the end
        sub.l   _frclock.w,d1
        subq.l  #1,d1
        ble.s   .done
        addq.l  #1,frames_missed
        bra.s   .done

; crash_bombs: the bombs that come in this frame, right into the picture that is seen.
;
; In:       d3.w  frames since it froze
; Changes:  d0-d2, a0, a1
; Stack:    none beyond the return address
crash_bombs:
        moveq   #0,d0                   ; the first one
        moveq   #CRASH_FIRST-1,d1       ; and how many more
        cmpi.w  #CRASH_BOMBS,d3
        beq.s   .bomb
        move.w  d3,d0
        subi.w  #CRASH_FLOOD,d0
        bmi.s   .none
        lsr.w   #1,d0
        bcs.s   .none
        addq.w  #CRASH_FIRST,d0
        cmpi.w  #CRASH_BOBS,d0
        bge.s   .none
        moveq   #0,d1
.bomb:  movea.l #vectors_memory+SOLID_LAST_SCREEN*SCREEN_BYTES+100*SCREEN_LINE,a1
        cmpi.w  #20,d0
        blt.s   .line
        lea     16*SCREEN_LINE-20*8(a1),a1
.line:  lsl.w   #3,d0
        adda.w  d0,a1
.next:  lea     crash_sprites,a0
        moveq   #16-1,d2
.row:   move.w  (a0),d0                 ; colour 15
        move.w  d0,(a1)+
        move.w  d0,(a1)+
        move.w  d0,(a1)+
        move.w  d0,(a1)+
        addq.l  #4,a0
        lea     SCREEN_LINE-8(a1),a1
        dbra    d2,.row
        lea     8-16*SCREEN_LINE(a1),a1
        dbra    d1,.next
.none:  rts

; crash_sound: what is heard while the tune stands still. First the chip goes on with what it had, which is
; how a crash sounds. Then that dies, and there is a tone for each one that turns.
;
; In:       d3.w  frames since it froze
; Changes:  d0-d2, a0
; Stack:    none beyond the return address
; Memory:   the sound chip, crash_volume
; Interrupts: only to be called from the vertical blank interrupt, instead of music_tick
crash_sound:
psg     macro                           ; register \1 gets \2
        move.b  #\1,psg_select.w
        move.b  \2,psg_data.w
        endm
        cmpi.w  #1,d3
        bne.s   .hangs
        psg     8,#13
        psg     9,#10
.none:  rts
.hangs: cmpi.w  #CRASH_FLOOD,d3
        blt.s   .none
        cmpi.w  #CRASH_DIES,d3
        bge.s   .dies
        move.w  d3,d0                   ; another wrong tone with each bomb
        lsr.w   #1,d0
        mulu.w  #37,d0
        psg     0,d0
        rts
.dies:  cmpi.w  #CRASH_SILENT,d3
        bge.s   .turns
        psg     9,#0
        psg     10,#0
        move.w  d3,d0
        subi.w  #CRASH_DIES,d0
        lsr.w   #1,d0
        moveq   #12,d1
        sub.w   d0,d1
        psg     8,d1
        addq.w  #2,d0
        psg     1,d0
        rts
.turns: bne.s   .events
        move.w  d3,d0
        move.b  #7,psg_select.w
        move.b  psg_select.w,d0
        andi.b  #MIXER_PORTS,d0
        ori.b   #%111110,d0             ; only the tone of voice A
        move.b  d0,psg_data.w
        clr.w   crash_volume
.events:
        move.w  crash_volume(pc),d1
        subq.w  #3,d1
        bpl.s   .audible
        moveq   #0,d1
.audible:
        move.w  d3,d0
        subi.w  #CRASH_SWAP+CRASH_TURN,d0
        bmi.s   .volume
        moveq   #0,d2
        cmpi.w  #2*CRASH_BOBS,d0
        bcs.s   .event
        subi.w  #CRASH_STAR-CRASH_TURN,d0
        bmi.s   .volume
        cmpi.w  #2*CRASH_BOBS,d0
        bcc.s   .volume
        moveq   #2*(CRASH_BOBS-1),d2    ; now upwards
.event: btst    #0,d0
        bne.s   .volume
        moveq   #13,d1
        tst.w   d2
        beq.s   .down
        sub.w   d0,d2
        move.w  d2,d0
.down:  lea     crash_tones,a0
        move.w  (a0,d0.w),d0
        psg     0,d0
        lsr.w   #8,d0
        psg     1,d0
.volume:
        move.w  d1,crash_volume
        psg     8,d1
        rts

crash_colours:
        dc.w    $0777,$0620,$0732       ; bombs, and two for the crosses
        dc.w    $0300,$0620,$0732       ; when there is no bomb left
crash_wipes:    ds.l    4               ; the programs for 1 to 4 groups
crash_clock:    ds.w    1               ; frames since the picture froze, 0 before
crash_ready:    ds.w    1               ; pictures that are finished
crash_shown:    ds.w    1               ; the one that is seen, -1 before the first
crash_chosen:   ds.w    1               ; the one whose address is set
crash_made:     ds.w    1               ; 1 when the programs are there, 2 when the screens are empty too
crash_volume:   ds.w    1
