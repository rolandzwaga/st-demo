; A solid cross, upside down, that turns about its long beam and sways in the other two
; directions. Its faces are filled, in perspective, on an ordinary screen of 320 x 200. It stays
; above line VECTORS_LINES. solid.s makes a part of the demo of it.
;
; All faces of a cross have one of three directions, and of each direction only one side
; can be seen at a time. So there are never more than three shades. Two planes are
; enough for them, and the shades follow the light by way of the palette. Planes 2 and 3
; are not touched, and no plane from line VECTORS_LINES on.
;
; tools/graphics/vectors.ts has the tables, the sizes, and a model of all this for the test.
; The includer provides vectors_memory, VECTORS_MEMORY bytes on a 256-byte boundary, and two tables:
; vectors_nearness, for distances from NEAREST in steps of 4, and vectors_shares, 32768 / 0 to 255.

; The cross in sixteenths of a pixel, from the middle of its long beam. y goes up.
CROSS_HALF      equ     17*16           ; half as wide, and as deep, as a beam
CROSS_SIDE      equ     58*16           ; to the end of an arm
CROSS_END       equ     92*16           ; to the ends of the long beam
CROSS_OVER      equ     -21*16          ; upper and lower side of the arms
CROSS_UNDER     equ     -55*16
CROSS_AWAY      equ     384*16          ; from the eye to the middle
; It is shown as large as it is at a distance of 326*16. That is in vectors_nearness.
NEAREST         equ     256*16          ; where vectors_nearness begins
; Where the middle is, and half a pixel for rounding.
MIDDLE_X        equ     160*16+8
MIDDLE_Y        equ     84*16+8
VECTORS_LINES   equ     168
; How far it turns in two pictures, of 1024. Tilt and roll swing: these are the steps
; of the swing, and it goes as far as a sine of 16384 shifted down: 45 degrees and 22.5.
TURN_SPIN       equ     11
SWAY_TILT       equ     9
SWAY_ROLL       equ     6
FAR_TILT        equ     7
FAR_ROLL        equ     8
; Where the light comes from: right, up, and towards us. 4096 is 1.
LIGHT_X         equ     -1800
LIGHT_Y         equ     2300
LIGHT_Z         equ     2870

; A point's number is xi+4*yi+16*zi, with xi from left to right, yi from the bottom to the
; top, and zi 1 in front. Here pXYZ is its place in vectors_points.
point_row macro
p0\1\2          equ     (0+4*\1+16*\2)*8
p1\1\2          equ     (1+4*\1+16*\2)*8
p2\1\2          equ     (2+4*\1+16*\2)*8
p3\1\2          equ     (3+4*\1+16*\2)*8
        endm
        point_row 0,0
        point_row 1,0
        point_row 2,0
        point_row 3,0
        point_row 0,1
        point_row 1,1
        point_row 2,1
        point_row 3,1

; A point:
POINT_X         equ     0               ; .l  column, and 65536ths of it
POINT_SIXTEENTHS equ    4               ; .w  the same in sixteenths
POINT_Y         equ     6               ; .w  line
POINT           equ     8

; Memory: the screens, then the tables that vectors_init makes. For each column 0 to 335
; there is a word in each of them.
COLUMNS         equ     336
VECTORS_SCREENS equ     5
VECTORS_LEFT    equ     VECTORS_SCREENS*SCREEN_BYTES ; the pixels from this column on, in its word
VECTORS_RIGHT   equ     VECTORS_LEFT+2*COLUMNS ; those before this column, in the word they end in
VECTORS_PLACES  equ     VECTORS_RIGHT+2*COLUMNS ; the word's place in the line
; The bits of a word from pixel 0 to 15 on, between two zeros, as longs. For the end of a
; span: up to pixel 0 to 15. First twice the same word, then the opposite and the word.
VECTORS_MASKS   equ     VECTORS_PLACES+2*COLUMNS
MASKS           equ     18*4
VECTORS_MEMORY  equ     VECTORS_MASKS+4*MASKS

; Variables, where the ROM had its own before interrupts_take: short addresses are faster.
; vectors_eye has to follow vectors_axes, and the pairs marked * have to stay together.
vectors_axes    equ     $800            ; 9 .w
vectors_eye     equ     $812            ; 3 .w
vectors_rows    equ     $818            ; 24 .w  for each yi, zi: the point on the beam's middle plane
vectors_across  equ     $848            ; 6 .w  from there to the end of an arm, and to the side of the beam
vectors_points  equ     $854            ; 32 points
vectors_bounds  equ     $954            ; 6 .w  two boxes: place, lines, groups of 16 pixels less one
vectors_colours equ     $978            ; 3 .w
vectors_screen  equ     $97e            ; .l
vectors_colour  equ     $982            ; .l  the colour to draw in: a style of style_over
vectors_style   equ     $986            ; .l  and how: this one, or its fresh one
vectors_left    equ     $98a            ; .l  where in the ring the left edge ends
vectors_right   equ     $98e            ; .l  and the right one begins
vectors_left_lines equ  $992            ; .w  * lines that are left of these edges
vectors_right_lines equ $994            ; .w  *
vectors_lines   equ     $996            ; .w  and of the face
vectors_row     equ     $998            ; .l  the next line's address
vectors_run     equ     $99c            ; .w  lines that are filled now
vectors_slot    equ     $99e            ; .w  place in a table of loops
vectors_edge    equ     $9a4            ; 2 .l  * where the edges were when these lines began
vectors_step    equ     $9ac            ; 2 .l  * how far they go from line to line
vectors_so_far  equ     $9b4            ; 2 .w  the first line of all that was drawn, and the one after the last
vectors_behind  equ     $9b8            ; 2 .w  the same for what the next faces can have behind them
vectors_drawn   equ     $9bc            ; .w  six for each screen: the vectors_bounds of what is in it
vectors_lit     equ     $9f8            ; 3 .w  how much light the three directions catch: 0 to 2048, 1024 is half dark

FEWEST          equ     4               ; lines for which the loops for steep edges are worth it

; vectors_init: make the tables. The screens have to be empty.
;
; Changes:  d0-d4, a0
; Stack:    none beyond the return address
; Memory:   vectors_memory and vectors_drawn
; Interrupts: safe with them on
vectors_init:
        lea     vectors_memory+VECTORS_LEFT,a0
        moveq   #0,d0                   ; the tables by column
.column:
        moveq   #15,d1
        and.w   d0,d1
        moveq   #-1,d2
        lsr.w   d1,d2                   ; from the column on
        move.w  d2,(a0)
        not.w   d2                      ; and before it
        bne.s   .same_word
        moveq   #-1,d2                  ; it is the first of its word, so they end in the one before
.same_word:
        move.w  d2,VECTORS_RIGHT-VECTORS_LEFT(a0)
        move.w  d0,d1
        lsr.w   #4,d1
        lsl.w   #3,d1
        move.w  d1,VECTORS_PLACES-VECTORS_LEFT(a0)
        addq.l  #2,a0
        addq.w  #1,d0
        cmpi.w  #COLUMNS,d0
        bne.s   .column

        lea     vectors_memory+VECTORS_MASKS,a0
        moveq   #0,d4                   ; first the same word twice, then with its opposite
.kind:  moveq   #-1,d2                  ; from pixel 0 on
        moveq   #0,d3
.side:  clr.l   (a0)+
        moveq   #16-1,d0
.mask:  move.w  d2,d1
        eor.w   d4,d1
        swap    d1
        move.w  d2,d1
        move.l  d1,(a0)+
        lsr.w   #1,d2
        tst.w   d3
        beq.s   .next
        not.w   d1                      ; one more from the left
        lsr.w   #1,d1
        not.w   d1
        move.w  d1,d2
.next:  dbra    d0,.mask
        clr.l   (a0)+
        move.w  #$8000,d2               ; up to pixel 0
        not.w   d3
        bne.s   .side
        not.w   d4
        bne.s   .kind
        lea     vectors_drawn.w,a0
        moveq   #VECTORS_SCREENS*6-1,d0
.none:  clr.w   (a0)+
        dbra    d0,.none
        rts

; times: \2 = \1 * \2, where 16384 in \1 is 1
times macro
        muls.w  \1,\2
        lsl.l   #2,\2
        swap    \2
        endm

; vectors_draw: one picture of the turning cross, in one of the screens.
;
; In:       d0.w  the picture's number; d1.w = 0 to VECTORS_SCREENS-1, the screen
; Out:      vectors_colours: three words for colours 1 to 3
; Changes:  all registers but a7
; Stack:    10 bytes beyond the return address
; Memory:   vectors_memory and the variables from $800 on
; Interrupts: safe with them on
; Takes:    142,500 cycles on average, and 173,500 in one of the heaviest pictures, measured in
;           Hatari: 0.89 and 1.08 PAL frames
vectors_draw:
        move.w  d1,-(sp)
        bsr.w   vectors_turn
        bsr.w   vectors_points_set
        move.w  (sp),d1
        bsr.w   vectors_erase
        move.w  (sp)+,d1
        bsr.w   vectors_light
        bra.w   vectors_faces

; vectors_turn: where the three axes of the cross point to in this picture. First it
; spins about its long beam, then it tilts towards us, then it rolls in the picture's plane.
;
; In:       d0.w  the picture's number
; Out:      vectors_axes: for each axis of the cross where it goes: right, up, towards us
;           vectors_eye: where we are, along these axes
; Changes:  d0-d7, a0-a2, a4, a5
turned macro                            ; \1, \2 = sine and cosine of the angle in d1
        add.w   d1,d1
        andi.w  #2046,d1
        move.w  (a0,d1.w),\1
        move.w  (a2,d1.w),\2
        endm
swayed macro                            ; the angle of a swing with step \1, as far as \2 says
        move.w  d0,d1
        mulu.w  #\1,d1                  ; twice the angle
        andi.w  #2046,d1
        move.w  (a0,d1.w),d1
        asr.w   #\2,d1
        endm

vectors_turn:
        lea     vectors_sine,a0
        lea     512(a0),a2
        lea     vectors_axes.w,a1
        swayed  SWAY_ROLL,FAR_ROLL
        turned  d2,d3
        move.w  d0,d1
        mulu.w  #TURN_SPIN,d1
        lsr.w   #1,d1
        turned  d4,d5
        swayed  SWAY_TILT,FAR_TILT
        turned  d6,d7
        move.w  d6,d0
        times   d4,d0
        movea.w d0,a4                   ; tilt's sine by spin's sine
        move.w  d6,d1
        times   d5,d1
        movea.w d1,a5                   ; tilt's sine by spin's cosine
; The axis from left to right.
        times   d2,d0
        move.w  d5,d1
        times   d3,d1
        sub.w   d0,d1
        move.w  d1,(a1)+
        move.w  a4,d0
        times   d3,d0
        move.w  d5,d1
        times   d2,d1
        add.w   d1,d0
        move.w  d0,(a1)+
        move.w  d7,d0
        times   d4,d0
        neg.w   d0
        move.w  d0,(a1)+
; Upwards.
        move.w  d7,d0
        times   d2,d0
        neg.w   d0
        move.w  d0,(a1)+
        move.w  d7,d0
        times   d3,d0
        move.w  d0,(a1)+
        move.w  d6,(a1)+
; And from back to front.
        move.w  a5,d0
        times   d2,d0
        move.w  d4,d1
        times   d3,d1
        add.w   d1,d0
        move.w  d0,(a1)+
        move.w  a5,d0
        times   d3,d0
        times   d2,d4
        sub.w   d0,d4
        move.w  d4,(a1)+
        times   d5,d7
        move.w  d7,(a1)+                ; vectors_eye follows
        move.w  #CROSS_AWAY,d2
        move.w  4-18(a1),d0
        times   d2,d0
        move.w  10-18(a1),d1
        times   d2,d1
        times   d2,d7
        move.w  d0,(a1)+
        move.w  d1,(a1)+
        move.w  d7,(a1)+
        rts

; vectors_points_set: turn the corners of the cross, and see where they are in the picture.
; The products are those of six lengths with the axes. The rest is additions.
;
; In:       vectors_axes
; Out:      vectors_points: x in sixteenths of a pixel, y in lines
;           vectors_bounds: what the picture will cover, in two boxes: the beam above the arms,
;           and the rest
; Changes:  d0-d7, a0-a6
; Stack:    4 bytes beyond the return address
vectors_points_set:
        lea     vectors_axes.w,a0
        lea     vectors_across.w,a6
        lea     vectors_rows.w,a5
        moveq   #3-1,d7
.part:  move.w  6(a0),d0
        move.w  d0,d1
        move.w  d0,d2
        times   #CROSS_END,d0
        times   #CROSS_UNDER,d1
        times   #CROSS_OVER,d2
        move.w  12(a0),d3
        times   #CROSS_HALF,d3
        move.w  d0,d4
        add.w   d3,d4                   ; the end that is up, in front
        move.w  d4,42(a5)
        neg.w   d4                      ; and across from it, down and behind
        move.w  d4,(a5)
        sub.w   d3,d0
        move.w  d0,18(a5)
        neg.w   d0
        move.w  d0,24(a5)
        move.w  d1,d4
        sub.w   d3,d4
        move.w  d4,6(a5)
        add.w   d3,d1
        move.w  d1,30(a5)
        move.w  d2,d4
        sub.w   d3,d4
        move.w  d4,12(a5)
        add.w   d3,d2
        move.w  d2,36(a5)
        move.w  (a0)+,d0
        move.w  d0,d1
        times   #CROSS_SIDE,d0
        times   #CROSS_HALF,d1
        move.w  d1,6(a6)
        move.w  d0,(a6)+
        addq.l  #2,a5
        dbra    d7,.part

        lea     vectors_rows.w,a5
        lea     vectors_across.w,a6
        lea     vectors_points.w,a1
        lea     vectors_nearness-NEAREST/2,a2
        moveq   #-1,d6
        lsr.w   #1,d6                   ; the smallest x so far
        moveq   #0,d7                   ; the largest
        movea.w d6,a3                   ; the same for y
        movea.w d7,a4
point_left macro                        ; a point to the left: \1 = where vectors_across has how far
        move.w  d0,d3
        move.w  d1,d4
        move.w  d2,d5
        sub.w   \1(a6),d3
        sub.w   \1+2(a6),d4
        sub.w   \1+4(a6),d5
        bsr.w   vectors_point
        endm
point_right macro                        ; a point to the right: \1 = where vectors_across has how far
        move.w  d0,d3
        move.w  d1,d4
        move.w  d2,d5
        add.w   \1(a6),d3
        add.w   \1+2(a6),d4
        add.w   \1+4(a6),d5
        bsr.w   vectors_point
        endm
points_end macro                        ; the end of the long beam: only the inner two
        movem.w (a5)+,d0-d2
        addq.l  #POINT,a1
        point_left 6
        point_right 6
        addq.l  #POINT,a1
        endm
points_arms macro
        movem.w (a5)+,d0-d2
        point_left 0
        point_left 6
        point_right 6
        point_right 0
        endm
point_higher macro
        cmp.w   \1+POINT_Y(a1),d0
        ble.s   .not\@
        move.w  \1+POINT_Y(a1),d0
.not\@:
        endm
point_wider macro
        move.w  \1+POINT_SIXTEENTHS(a1),d3
        cmp.w   d1,d3
        bge.s   .right\@
        move.w  d3,d1
.right\@:
        cmp.w   d2,d3
        ble.s   .not\@
        move.w  d3,d2
.not\@:
        endm
        points_end
        points_arms
        points_arms
        points_end
        points_end
        points_arms
        points_arms
        points_end

; The upper box ends where the arms begin. Above that there is only the beam between
; its upper end and the arms.
        lea     vectors_points.w,a1
        move.w  p020+POINT_Y(a1),d0
        point_higher p021
        point_higher p320
        point_higher p321
        point_higher p010
        point_higher p011
        point_higher p310
        point_higher p311
        move.w  p130+POINT_SIXTEENTHS(a1),d1
        move.w  d1,d2
        point_wider p131
        point_wider p230
        point_wider p231
        point_wider p120
        point_wider p121
        point_wider p220
        point_wider p221
        lea     vectors_bounds.w,a0
        move.w  a3,d3
        move.w  d0,d4
        bsr.s   .box
        move.w  d0,d3
        move.w  a4,d4
        move.w  d6,d1
        move.w  d7,d2
; a box: d1, d2 = x in sixteenths, d3, d4 = its first line and the one after its last
.box:   subi.w  #16,d1                  ; an edge may be a little beside its ends, by rounding
        addi.w  #16,d2
        sub.w   d3,d4
        mulu.w  #SCREEN_LINE,d3
        lsr.w   #8,d1
        lsr.w   #8,d2
        sub.w   d1,d2                   ; groups of 16 pixels, less one
        lsl.w   #3,d1
        add.w   d1,d3
        move.w  d3,(a0)+
        move.w  d4,(a0)+
        move.w  d2,(a0)+
        rts

; vectors_point: one of them. In: d3-d5.w where it is; a1.l where to put it.
vectors_point:
        neg.w   d5
        addi.w  #CROSS_AWAY,d5
        lsr.w   #1,d5
        andi.w  #$fffe,d5
        move.w  (a2,d5.w),d5            ; 16384 * 326 * 16 / distance
        times   d5,d3
        times   d5,d4
        addi.w  #MIDDLE_X,d3
        neg.w   d4
        addi.w  #MIDDLE_Y,d4
        asr.w   #4,d4
        cmp.w   d6,d3
        bge.s   .right
        move.w  d3,d6
.right: cmp.w   d7,d3
        ble.s   .up
        move.w  d3,d7
.up:    cmp.w   a3,d4
        bge.s   .down
        movea.w d4,a3
.down:  cmp.w   a4,d4
        ble.s   .done
        movea.w d4,a4
.done:  move.w  d3,POINT_SIXTEENTHS(a1)
        swap    d3
        clr.w   d3
        lsr.l   #4,d3
        move.l  d3,(a1)
        move.w  d4,POINT_Y(a1)
        addq.l  #POINT,a1
        rts

; vectors_erase: take away the picture that this screen has, and remember what the next
; one will cover.
;
; In:       d1.w = the screen; vectors_bounds
; Out:      vectors_screen
; Changes:  d0-d3, a0-a4
; Stack:    4 bytes beyond the return address
vectors_erase:
        movea.l #vectors_memory,a1
        lea     vectors_drawn.w,a4
        move.w  d1,d0
        mulu.w  #SCREEN_BYTES,d0
        adda.l  d0,a1
        mulu.w  #12,d1
        adda.w  d1,a4
        move.l  a1,vectors_screen.w
        lea     vectors_bounds.w,a0
        moveq   #0,d0
        moveq   #2-1,d3
.box:   moveq   #0,d1
        move.w  (a4),d1
        lea     (a1,d1.l),a2
        move.w  2(a4),d1                ; lines
        lsl.w   #2,d1
        lea     vectors_column_end(pc),a3
        suba.w  d1,a3
        move.w  4(a4),d2
.next:  jsr     (a3)                    ; column by column: there is no loop then for its lines
        addq.l  #8,a2
        dbra    d2,.next
        move.l  (a0)+,(a4)+
        move.w  (a0)+,(a4)+
        dbra    d3,.box
        rts

; Planes 0 and 1 of a group of 16 pixels, from the line in a2 down. To be called 4 bytes before
; its end for each line.
vectors_column:
line    set     200-1
        rept    200-1
        move.l  d0,SCREEN_LINE*line(a2)
line    set     line-1
        endr
        move.l  d0,(a2)
        nop                             ; as long as the others
vectors_column_end:
        rts

; vectors_light: the shades of the three directions, for the side of each that we see.
;
; In:       vectors_axes, vectors_eye
; Out:      vectors_colours, vectors_lit
; Changes:  d0-d3, a0-a3
vectors_light:
        lea     vectors_axes.w,a0
        lea     vectors_eye.w,a1
        lea     vectors_colours.w,a2
        lea     vectors_ramp(pc),a3
        moveq   #3-1,d3
.axis:  move.w  (a0)+,d0
        muls.w  #LIGHT_X,d0
        move.w  (a0)+,d1
        muls.w  #LIGHT_Y,d1
        move.w  (a0)+,d2
        muls.w  #LIGHT_Z,d2
        add.l   d1,d0
        add.l   d2,d0
        swap    d0                      ; -1024 to 1024
        tst.w   (a1)+
        bpl.s   .front
        neg.w   d0
.front: addi.w  #1024,d0
        bpl.s   .dark
        moveq   #0,d0
.dark:  move.w  d0,vectors_lit-vectors_colours(a2)
        lsr.w   #7,d0
        cmpi.w  #15,d0
        bls.s   .shade
        moveq   #15,d0
.shade: add.w   d0,d0
        move.w  (a3,d0.w),(a2)+
        dbra    d3,.axis
        rts

vectors_ramp:
        dc.w    $0100,$0200,$0200,$0300,$0300,$0400,$0400,$0500
        dc.w    $0510,$0510,$0610,$0610,$0620,$0720,$0721,$0732

; vectors_faces: draw the faces that can be seen, the far ones first.
;
; The long beam is between the two arms. An arm that is on our side of it comes after
; it, one that is not before it. Then the front, or the back, which nothing can be in front of.
; Whether a side is seen is only a comparison: whether we are beyond the plane it is in.
;
; In:       vectors_points, vectors_eye, vectors_screen
; Changes:  all registers but a7
; Stack:    8 bytes beyond the return address
colour macro
        move.l  #style_over+(\1-1)*STYLE,vectors_colour.w
        endm
seen macro                              ; draw \4, but not if on axis \1 (0 or 1) we are \2 to plane \3
        cmpi.w  #\3,(vectors_eye+\1*2).w
        \2.s   .hidden\@
        lea     \4(pc),a1
        bsr.w   vectors_polygon
.hidden\@:
        endm

vectors_faces:
        move.l  #$00ff0000,vectors_so_far.w
        clr.l   vectors_behind.w        ; the screen is still empty here
        cmpi.w  #CROSS_HALF,vectors_eye.w
        bgt.s   .right_later
        bsr.w   vectors_arm_right
.right_later:
        cmpi.w  #-CROSS_HALF,vectors_eye.w
        blt.s   .left_later
        bsr.w   vectors_arm_left
.left_later:
        move.l  vectors_so_far.w,vectors_behind.w ; and here an arm may be behind the beam
        colour  1
        seen    0,ble,CROSS_HALF,ring_beam_right_up
        seen    0,ble,CROSS_HALF,ring_beam_right_down
        seen    0,bge,-CROSS_HALF,ring_beam_left_up
        seen    0,bge,-CROSS_HALF,ring_beam_left_down
; The wall where an arm grows out of it: the arm's upper or lower side hides it, to the pixel. If neither
; can be seen, rounding may leave a gap.
        cmpi.w  #CROSS_OVER,(vectors_eye+2).w
        bgt.s   .arm_open
        cmpi.w  #CROSS_UNDER,(vectors_eye+2).w
        blt.s   .arm_open
        seen    0,ble,CROSS_HALF,ring_beam_right_middle
        seen    0,bge,-CROSS_HALF,ring_beam_left_middle
.arm_open:
        colour  2
        seen    1,ble,CROSS_END,ring_beam_top
        seen    1,bge,-CROSS_END,ring_beam_bottom
        move.l  #$000000ff,vectors_behind.w ; an arm in front has the beam behind it
        cmpi.w  #CROSS_HALF,vectors_eye.w
        ble.s   .right_done
        bsr.w   vectors_arm_right
.right_done:
        cmpi.w  #-CROSS_HALF,vectors_eye.w
        bge.s   .left_done
        bsr.w   vectors_arm_left
.left_done:
        colour  3
        cmpi.w  #CROSS_HALF,(vectors_eye+4).w
        ble.s   .not_front
        lea     ring_front_up(pc),a1
        bsr.w   vectors_polygon
        lea     ring_front_down(pc),a1
        bsr.w   vectors_polygon
        lea     ring_front_arms(pc),a1
        bra.w   vectors_polygon
.not_front:
        cmpi.w  #-CROSS_HALF,(vectors_eye+4).w
        bge.s   .done
        lea     ring_back_up(pc),a1
        bsr.w   vectors_polygon
        lea     ring_back_down(pc),a1
        bsr.w   vectors_polygon
        lea     ring_back_arms(pc),a1
        bra.w   vectors_polygon
.done:  rts

vectors_arm_right:
        colour  2
        seen    1,ble,CROSS_OVER,ring_right_top
        seen    1,bge,CROSS_UNDER,ring_right_bottom
        colour  1
        seen    0,ble,CROSS_SIDE,ring_right_end
        rts

vectors_arm_left:
        colour  2
        seen    1,ble,CROSS_OVER,ring_left_top
        seen    1,bge,CROSS_UNDER,ring_left_bottom
        colour  1
        seen    0,bge,-CROSS_SIDE,ring_left_end
        rts

; The faces: twice the number of corners, then the corners, twice, anticlockwise as we
; see them. Where an arm meets the beam there are corners in the middle of straight edges.
; So two faces that share an edge share all of it, and no gap is left between them.
ring4 macro
        dc.w    8,\1,\2,\3,\4,\1,\2,\3,\4
        endm
ring8 macro
        dc.w    16,\1,\2,\3,\4,\5,\6,\7,\8,\1,\2,\3,\4,\5,\6,\7,\8
        endm
ring_front_up:          ring4   p131,p121,p221,p231
ring_front_down:        ring4   p111,p101,p201,p211
ring_front_arms:        ring8   p021,p011,p111,p211,p311,p321,p221,p121
ring_back_up:           ring4   p230,p220,p120,p130
ring_back_down:         ring4   p210,p200,p100,p110
ring_back_arms:         ring8   p320,p310,p210,p110,p010,p020,p120,p220
ring_beam_right_up:     ring4   p231,p221,p220,p230
ring_beam_right_middle: ring4   p221,p211,p210,p220
ring_beam_right_down:   ring4   p211,p201,p200,p210
ring_beam_left_up:      ring4   p130,p120,p121,p131
ring_beam_left_middle:  ring4   p120,p110,p111,p121
ring_beam_left_down:    ring4   p110,p100,p101,p111
ring_beam_top:          ring4   p130,p131,p231,p230
ring_beam_bottom:       ring4   p101,p100,p200,p201
ring_right_top:         ring4   p220,p221,p321,p320
ring_right_bottom:      ring4   p211,p210,p310,p311
ring_right_end:         ring4   p321,p311,p310,p320
ring_left_top:          ring4   p020,p021,p121,p120
ring_left_bottom:       ring4   p011,p010,p110,p111
ring_left_end:          ring4   p020,p010,p011,p021

; vectors_polygon: fill one face. Its left and its right edges are followed down from
; the highest corner, in 65536ths of a pixel. A span goes from the pixel its left edge is in to the
; one before that of its right edge, so faces side by side do not overlap.
;
; In:       a1.l  the ring of its corners; vectors_colour; vectors_behind
; Out:      vectors_so_far
; Changes:  d0-d7, a0-a6
; Stack:    none beyond the return address
vectors_polygon:
        lea     (vectors_points+POINT_Y).w,a6
        move.w  (a1)+,d0                ; a loop over its corners: the highest, and the lowest
        move.w  (a1),d1
        move.w  (a6,d1.w),d1
        move.w  d1,d2
        moveq   #0,d3
        subq.w  #2,d0
.corner:
        move.w  (a1,d0.w),d4
        move.w  (a6,d4.w),d4
        cmp.w   d1,d4
        bge.s   .lower
        move.w  d4,d1
        move.w  d0,d3
.lower: cmp.w   d2,d4
        ble.s   .higher
        move.w  d4,d2
.higher:
        subq.w  #2,d0
        bne.s   .corner
        cmp.w   d1,d2
        beq.w   .empty
        cmp.w   vectors_so_far.w,d1
        bge.s   .not_top
        move.w  d1,vectors_so_far.w
.not_top:
        cmp.w   (vectors_so_far+2).w,d2
        ble.s   .not_bottom
        move.w  d2,(vectors_so_far+2).w
.not_bottom:
        movea.l vectors_colour.w,a2
        cmp.w   (vectors_behind+2).w,d1 ; if nothing is behind it, setting bits is enough
        bge.s   .fresh
        cmp.w   vectors_behind.w,d2
        bgt.s   .over
.fresh: lea     style_fresh-style_over(a2),a2
.over:  move.l  a2,vectors_style.w
        movea.l (a2),a5
        sub.w   d1,d2
        move.w  d2,vectors_lines.w
        movea.l vectors_screen.w,a0
        adda.w  STYLE_PLANE(a2),a0
        mulu.w  #SCREEN_LINE,d1
        adda.l  d1,a0
        move.l  a0,vectors_row.w
        move.w  -2(a1),d0               ; the same corner once more, for the other way round
        adda.w  d3,a1
        move.l  a1,vectors_left.w
        adda.w  d0,a1
        addq.l  #2,a1
        move.l  a1,vectors_right.w
        clr.l   vectors_left_lines.w    ; and vectors_right_lines
        bra.s   vectors_edges
.empty: rts

; Up to here an edge has come to its end. Go on with the next one, on that side.
; d0, d1    left and right edge, d2, d3 their steps
vectors_edges:
        lea     vectors_points.w,a6
        tst.w   vectors_left_lines.w
        bne.s   .left_goes_on
        movea.l vectors_left.w,a1
.left:  move.w  (a1)+,d4
        move.w  (a1),d5
        move.w  POINT_Y(a6,d5.w),d6
        sub.w   POINT_Y(a6,d4.w),d6
        ble.s   .left                   ; it is level, or by rounding goes up: nothing to fill
        move.l  a1,vectors_left.w
        move.w  d6,vectors_left_lines.w
        move.l  POINT_X(a6,d4.w),d0
        move.w  POINT_SIXTEENTHS(a6,d5.w),d2
        sub.w   POINT_SIXTEENTHS(a6,d4.w),d2
        add.w   d6,d6
        lea     vectors_shares,a1
        muls.w  (a1,d6.w),d2            ; 32768 / lines
        asr.l   #3,d2
.left_goes_on:
        tst.w   vectors_right_lines.w
        bne.s   .right_goes_on
        movea.l vectors_right.w,a1
.right: move.w  -(a1),d4
        move.w  -2(a1),d5
        move.w  POINT_Y(a6,d5.w),d6
        sub.w   POINT_Y(a6,d4.w),d6
        ble.s   .right
        move.l  a1,vectors_right.w
        move.w  d6,vectors_right_lines.w
        move.l  POINT_X(a6,d4.w),d1
        move.w  POINT_SIXTEENTHS(a6,d5.w),d3
        sub.w   POINT_SIXTEENTHS(a6,d4.w),d3
        add.w   d6,d6
        lea     vectors_shares,a1
        muls.w  (a1,d6.w),d3
        asr.l   #3,d3
.right_goes_on:
        move.w  vectors_left_lines.w,d4 ; fill down to where the first of them ends
        move.w  vectors_right_lines.w,d5
        cmp.w   d5,d4
        ble.s   .shorter
        move.w  d5,d4
.shorter:
        cmp.w   vectors_lines.w,d4
        ble.s   .fits
        move.w  vectors_lines.w,d4      ; rounding can make a side longer than the face
.fits:
        sub.w   d4,vectors_left_lines.w
        sub.w   d4,vectors_right_lines.w
        sub.w   d4,vectors_lines.w
        movea.l vectors_row.w,a0
        movea.l vectors_style.w,a6
        cmpi.w  #FEWEST,d4
        bcs.s   .any
        move.l  #$10000,d6              ; does each of them go less than a pixel from line to line?
        move.l  d2,d5
        bpl.s   .left_size
        neg.l   d5
.left_size:
        cmp.l   d6,d5
        bcc.s   .any
        move.l  d3,d5
        bpl.s   .right_size
        neg.l   d5
.right_size:
        cmp.l   d6,d5
        bcs.s   vectors_steep

.any:   lea     vectors_memory+VECTORS_LEFT,a2
        lea     VECTORS_RIGHT-VECTORS_LEFT(a2),a3
        lea     VECTORS_PLACES-VECTORS_RIGHT(a3),a4
        movea.l STYLE_SPANS(a6),a6
        move.w  d4,d5
        subq.w  #1,d5
        jmp     single_line-single_table(a6)

vectors_spans_done:
        move.l  a0,vectors_row.w
        tst.w   vectors_lines.w
        bne.w   vectors_edges
        rts

; Both edges are steep. Then the bits of a span's first and last word stay as they are for
; some lines, so they are kept in registers. The 65536ths of an edge are added up in a word: only
; if there is a carry the edge has moved, by one pixel. For an edge that goes to the left they
; are counted from the other side.
;
; d0, d1    65536ths of the left and right edge, d2, d3 their steps
; d4, d5    the bits of the first and last word, a2, a3 where they are in VECTORS_MASKS
; a1, a4    how far a2 and a3 go when the edge moves: 4 or -4
; a0        the first word, d6.w the lines left less one, a6 the table of loops
vectors_steep:
        movem.l d0-d3,vectors_edge.w    ; and vectors_step
        move.w  d4,vectors_run.w
        move.w  d4,d6
        mulu.w  #SCREEN_LINE,d4
        add.l   d4,vectors_row.w
        subq.w  #1,d6
        movea.l STYLE_MASKS(a6),a2
        lea     MASKS(a2),a3
        move.l  d0,d4
        swap    d4                      ; the column
        moveq   #15,d7
        and.w   d4,d7
        add.w   d7,d7
        add.w   d7,d7
        adda.w  d7,a2
        lsr.w   #1,d4
        andi.w  #$fff8,d4
        adda.w  d4,a0
        movea.w #4,a1
        movea.w a1,a4
        tst.l   d2
        bpl.s   .left_ready
        neg.w   d2
        not.w   d0
        movea.w #-4,a1
.left_ready:
        move.l  d1,d5
        swap    d5
        subq.w  #1,d5                   ; the last pixel
        moveq   #15,d7
        and.w   d5,d7
        add.w   d7,d7
        add.w   d7,d7
        adda.w  d7,a3
        lsr.w   #1,d5
        andi.w  #$fff8,d5
        sub.w   d4,d5
        asr.w   #1,d5                   ; 4 * the words from the first to the last
        move.w  d5,d7
        tst.l   d3
        bpl.s   .right_ready
        neg.w   d3
        not.w   d1
        movea.w #-4,a4
.right_ready:
        move.l  (a2),d4
        move.l  (a3),d5
        move.w  d7,vectors_slot.w
        movea.l STYLE_STEEP(a6),a6
        jmp     (a6,d7.w)

; The left edge has gone to the next word, or to the one before. Then it is the turn of the right one.
steep_left_word:
        adda.w  a1,a0
        adda.w  a1,a0
        move.w  a1,d7
        sub.w   d7,vectors_slot.w
        lsl.w   #4,d7
        suba.w  d7,a2
        move.l  (a2),d4
        add.w   d3,d1
        bcc.s   steep_on
        adda.w  a4,a3
        move.l  (a3),d5
        bne.s   steep_on
steep_right_word:
        move.w  a4,d7
        add.w   d7,vectors_slot.w
        lsl.w   #4,d7
        suba.w  d7,a3
        move.l  (a3),d5
steep_on:
        subq.w  #1,d6
        bmi.s   steep_done
        move.w  vectors_slot.w,d7
        jmp     (a6,d7.w)

; How far they have come. Of one that has ended nobody needs to know.
steep_done:
        tst.w   vectors_lines.w
        beq.s   .done
        movem.l vectors_edge.w,d0-d3
        move.w  vectors_run.w,d4
        tst.w   vectors_left_lines.w
        beq.s   .right
        move.w  d4,d5
        mulu.w  d2,d5
        add.l   d5,d0
        tst.l   d2
        bpl.s   .right
        swap    d0
        sub.w   d4,d0
        swap    d0
.right: tst.w   vectors_right_lines.w
        beq.w   vectors_edges
        move.w  d4,d5
        mulu.w  d3,d5
        add.l   d5,d1
        tst.l   d3
        bpl.w   vectors_edges
        swap    d1
        sub.w   d4,d1
        swap    d1
        bra.w   vectors_edges
.done:  rts

; The styles, for three colours each: how the bits of a span get into the two planes.
; single: into one plane, the other is empty there. double: into both. The other two also
; clear what is in the plane that the colour does not have: the second one, or the first.
STYLE_PLANE     equ     4               ; .w  the plane a0 points to
STYLE_MASKS     equ     6               ; .l  the bits for steep edges
STYLE_STEEP     equ     10              ; .l  the loops for them
STYLE_SPANS     equ     14              ; .l  and those for any
STYLE           equ     18
style   macro                           ; name, pattern, plane, which half of VECTORS_MASKS
        dc.l    \2
        dc.w    \3
        dc.l    vectors_memory+VECTORS_MASKS+\4*2*MASKS+4
        dc.l    \1_steep_table,\1_table
        endm
style_fresh:
        style   single,$ffffffff,0,0
        style   single,$ffffffff,2,0
        style   double,$ffffffff,0,0
style_over:
        style   first,$ffff0000,0,1
        style   second,$0000ffff,2,1
        style   double,$ffffffff,0,0    ; all bits, whatever was there

; What they do in one line. \1 = words from the first to the last, 1 or more. For 0 see below.
single_steep macro
        or.w    d4,(a0)
words   set     1
        rept    \1-1
        move.w  a5,8*words(a0)
words   set     words+1
        endr
        or.w    d5,8*\1(a0)
        endm
double_steep macro
        or.l    d4,(a0)
words   set     1
        rept    \1-1
        move.l  a5,8*words(a0)
words   set     words+1
        endr
        or.l    d5,8*\1(a0)
        endm
; The upper half of d4 and d5 has the opposite of the lower.
first_steep macro
        or.w    d4,(a0)
        swap    d4
        and.w   d4,2(a0)
        swap    d4
words   set     1
        rept    \1-1
        move.l  a5,8*words(a0)
words   set     words+1
        endr
        or.w    d5,8*\1(a0)
        swap    d5
        and.w   d5,8*\1+2(a0)
        swap    d5
        endm
second_steep macro
        or.w    d4,(a0)
        swap    d4
        and.w   d4,-2(a0)
        swap    d4
words   set     1
        rept    \1-1
        move.l  a5,8*words-2(a0)
words   set     words+1
        endr
        or.w    d5,8*\1(a0)
        swap    d5
        and.w   d5,8*\1-2(a0)
        swap    d5
        endm
single_both macro                       ; d7 = the bits, if the first word is the last too
        or.w    d7,(a0)
        endm
double_both macro
        or.w    d7,(a0)
        or.w    d7,2(a0)
        endm
first_both macro
        or.w    d7,(a0)
        not.w   d7
        and.w   d7,2(a0)
        endm
second_both macro
        or.w    d7,(a0)
        not.w   d7
        and.w   d7,-2(a0)
        endm

steep_next macro                        ; go down a line: \1 = the loop's label
        lea     SCREEN_LINE(a0),a0
        add.w   d2,d0
        bcs.s   .left\@
.left_there\@:
        add.w   d3,d1
        bcs.s   .right\@
.right_there\@:
        dbra    d6,\1
        bra.w   steep_done
.left\@:
        adda.w  a1,a2
        move.l  (a2),d4
        bne.s   .left_there\@
        bra.w   steep_left_word
.right\@:
        adda.w  a4,a3
        move.l  (a3),d5
        bne.s   .right_there\@
        bra.w   steep_right_word
        endm
steep_loop macro
\1_steep_\2:
        \1_steep \2
        steep_next \1_steep_\2
        endm
; The table of a style's loops. An edge can be on the wrong side of the other by rounding. There is
; nothing to fill then, so the table begins before 0. The loops are not in a macro of their own:
; the assembler's listing gives a `rept` in the third macro the wrong source.
steep_table macro
        rept    4
        bra.w   steep_none
        endr
\1_steep_table:
        bra.w   \1_steep_0
        bra.w   \1_steep_1
        bra.w   \1_steep_2
        bra.w   \1_steep_3
        bra.w   \1_steep_4
        bra.w   \1_steep_5
        bra.w   \1_steep_6
        bra.w   \1_steep_7
        bra.w   \1_steep_8
        bra.w   \1_steep_9
        bra.w   \1_steep_10
        bra.w   \1_steep_11
        bra.w   \1_steep_12
\1_steep_0:
        move.w  d4,d7
        and.w   d5,d7
        \1_both
        steep_next \1_steep_0
        endm
steep_none:
        steep_next steep_none
        steep_table single
        steep_loop single,1
        steep_loop single,2
        steep_loop single,3
        steep_loop single,4
        steep_loop single,5
        steep_loop single,6
        steep_loop single,7
        steep_loop single,8
        steep_loop single,9
        steep_loop single,10
        steep_loop single,11
        steep_loop single,12
        steep_table double
        steep_loop double,1
        steep_loop double,2
        steep_loop double,3
        steep_loop double,4
        steep_loop double,5
        steep_loop double,6
        steep_loop double,7
        steep_loop double,8
        steep_loop double,9
        steep_loop double,10
        steep_loop double,11
        steep_loop double,12
        steep_table first
        steep_loop first,1
        steep_loop first,2
        steep_loop first,3
        steep_loop first,4
        steep_loop first,5
        steep_loop first,6
        steep_loop first,7
        steep_loop first,8
        steep_loop first,9
        steep_loop first,10
        steep_loop first,11
        steep_loop first,12
        steep_table second
        steep_loop second,1
        steep_loop second,2
        steep_loop second,3
        steep_loop second,4
        steep_loop second,5
        steep_loop second,6
        steep_loop second,7
        steep_loop second,8
        steep_loop second,9
        steep_loop second,10
        steep_loop second,11
        steep_loop second,12

; For any edges: every line gets its columns and the bits for them anew.
;
; d0, d1    left and right edge, d2, d3 their steps; d5.w = the lines left less one
; a0        the line; a2-a4 VECTORS_LEFT, _RIGHT and _PLACES; a6 the table of branches
span_next macro
        lea     SCREEN_LINE(a0),a0
        dbra    d5,\1_line
        bra.w   vectors_spans_done
        endm
span_loop macro
\1_line:
        move.l  d0,d4
        swap    d4
        add.w   d4,d4                   ; 2 * the column
        move.l  d1,d6
        swap    d6
        add.w   d6,d6
        add.l   d2,d0
        add.l   d3,d1
        movea.w (a4,d4.w),a1
        move.w  -2(a4,d6.w),d7          ; the word of the last pixel
        sub.w   a1,d7
        adda.l  a0,a1
        jmp     (a6,d7.w)
        rept    4
        bra.w   \1_none
        nop
        nop
        endr
\1_table:
        span_branch \1,0
        span_branch \1,1
        span_branch \1,2
        span_branch \1,3
        span_branch \1,4
        span_branch \1,5
        span_branch \1,6
        span_branch \1,7
        span_branch \1,8
        span_branch \1,9
        span_branch \1,10
        span_branch \1,11
        span_branch \1,12
\1_0:
        move.w  (a2,d4.w),d7
        and.w   (a3,d6.w),d7
        \1_word
\1_none:
        span_next \1
        endm
span_branch macro
        bra.w   \1_\2
        nop
        nop
        endm
span_words macro
\1_\2:
        move.w  (a2,d4.w),d7
        \1_word
        \1_between \2
        move.w  (a3,d6.w),d7
        lea     8*\2(a1),a1
        \1_word
        span_next \1
        endm
; d7 into the word at a1
single_word macro
        or.w    d7,(a1)
        endm
double_word macro
        or.w    d7,(a1)
        or.w    d7,2(a1)
        endm
first_word macro
        or.w    d7,(a1)
        not.w   d7
        and.w   d7,2(a1)
        endm
second_word macro
        or.w    d7,(a1)
        not.w   d7
        and.w   d7,-2(a1)
        endm
single_between macro
words   set     1
        rept    \1-1
        move.w  a5,8*words(a1)
words   set     words+1
        endr
        endm
double_between macro
words   set     1
        rept    \1-1
        move.l  a5,8*words(a1)
words   set     words+1
        endr
        endm
first_between macro
words   set     1
        rept    \1-1
        move.l  a5,8*words(a1)
words   set     words+1
        endr
        endm
second_between macro
words   set     1
        rept    \1-1
        move.l  a5,8*words-2(a1)
words   set     words+1
        endr
        endm
        span_loop single
        span_words single,1
        span_words single,2
        span_words single,3
        span_words single,4
        span_words single,5
        span_words single,6
        span_words single,7
        span_words single,8
        span_words single,9
        span_words single,10
        span_words single,11
        span_words single,12
        span_loop double
        span_words double,1
        span_words double,2
        span_words double,3
        span_words double,4
        span_words double,5
        span_words double,6
        span_words double,7
        span_words double,8
        span_words double,9
        span_words double,10
        span_words double,11
        span_words double,12
        span_loop first
        span_words first,1
        span_words first,2
        span_words first,3
        span_words first,4
        span_words first,5
        span_words first,6
        span_words first,7
        span_words first,8
        span_words first,9
        span_words first,10
        span_words first,11
        span_words first,12
        span_loop second
        span_words second,1
        span_words second,2
        span_words second,3
        span_words second,4
        span_words second,5
        span_words second,6
        span_words second,7
        span_words second,8
        span_words second,9
        span_words second,10
        span_words second,11
        span_words second,12
