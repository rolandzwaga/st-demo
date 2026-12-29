; Experiment: a solid cross, upside down, that turns about its long beam and sways in the
; other two directions. Its faces are filled, in perspective, on an ordinary screen of 320 x 200.
;
; All faces of a cross have one of three directions, and of each direction only one side
; can be seen at a time. So there are never more than three shades. Two planes are
; enough for them, and the shades follow the light by way of the palette. Planes 2 and 3
; are not touched.
;
; tools/graphics/vectors.ts has the tables, the sizes, and a model of all this for the test.
; The includer provides vectors_memory, VECTORS_MEMORY bytes on a 256-byte boundary.

; The cross in sixteenths of a pixel, from the middle of its long beam. y goes up.
CROSS_HALF      equ     17*16           ; half as wide, and as deep, as a beam
CROSS_SIDE      equ     58*16           ; to the end of an arm
CROSS_END       equ     92*16           ; to the ends of the long beam
CROSS_OVER      equ     -21*16          ; upper and lower side of the arms
CROSS_UNDER     equ     -55*16
CROSS_AWAY      equ     384*16          ; from the eye to the middle
NEAREST         equ     256*16          ; where vectors_nearness begins
; Where the middle is, and half a pixel for rounding.
MIDDLE_X        equ     160*16+8
MIDDLE_Y        equ     100*16+8
; How far it turns from picture to picture, of 1024. Tilt and roll swing: these are the steps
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
p0\1\2          equ     (0+4*\1+16*\2)*4
p1\1\2          equ     (1+4*\1+16*\2)*4
p2\1\2          equ     (2+4*\1+16*\2)*4
p3\1\2          equ     (3+4*\1+16*\2)*4
        endm
        point_row 0,0
        point_row 1,0
        point_row 2,0
        point_row 3,0
        point_row 0,1
        point_row 1,1
        point_row 2,1
        point_row 3,1

; Memory: two screens, then the tables that vectors_init makes. For each column 0 to 335
; there is an entry of 16 bytes, four of them for two planes each:
SPAN_KEEP_LEFT  equ     0               ; of a word where a span begins: what is left of it,
SPAN_LEFT       equ     4               ; and the span's own part in its colour
SPAN_KEEP_RIGHT equ     8               ; the same where it ends
SPAN_RIGHT      equ     12
SPAN_TABLE      equ     336*16
VECTORS_SPANS   equ     2*SCREEN_BYTES  ; for colours 1 to 3
VECTORS_PLACES  equ     VECTORS_SPANS+3*SPAN_TABLE ; the same size: the word's place in the line
VECTORS_MEMORY  equ     VECTORS_PLACES+SPAN_TABLE

WIDEST          equ     16              ; words between the two ends of a span, at most

; vectors_init: clear the screens and make the tables.
;
; Changes:  d0-d5, a0-a2
; Stack:    none beyond the return address
; Memory:   vectors_memory
; Interrupts: safe with them on
vectors_init:
        lea     vectors_memory,a0
        move.w  #2*SCREEN_BYTES/4-1,d0
        moveq   #0,d1
.clear: move.l  d1,(a0)+
        dbra    d0,.clear
        lea     vectors_patterns(pc),a1
        moveq   #3-1,d5
.colour:
        move.l  (a1)+,d4
        moveq   #0,d0                   ; column
.column:
        moveq   #15,d1
        and.w   d0,d1
        moveq   #-1,d2
        lsr.w   d1,d2                   ; from the column on
        move.w  d2,d3
        swap    d2
        move.w  d3,d2                   ; the same for both planes
        move.l  d2,d3
        not.l   d3                      ; what is left of it
        move.l  d3,(a0)+
        move.l  d2,d1
        and.l   d4,d1
        move.l  d1,(a0)+
        move.l  d2,(a0)+
        and.l   d4,d3
        move.l  d3,(a0)+
        addq.w  #1,d0
        cmpi.w  #SPAN_TABLE/16,d0
        bne.s   .column
        dbra    d5,.colour
        moveq   #0,d0
.place: move.w  d0,d1
        lsr.w   #4,d1
        lsl.w   #3,d1
        move.w  d1,(a0)
        lea     16(a0),a0
        addq.w  #1,d0
        cmpi.w  #SPAN_TABLE/16,d0
        bne.s   .place
        clr.w   vectors_drawn+2
        clr.w   vectors_drawn+8
        rts

; times: \2 = \1 * \2, where 16384 in \1 is 1
times macro
        muls.w  \1,\2
        lsl.l   #2,\2
        swap    \2
        endm

; vectors_draw: one picture of the turning cross, in one of the two screens.
;
; In:       d0.w  the picture's number; d1.w = 0 or 1, the screen
; Out:      vectors_colours: three words for colours 1 to 3
; Changes:  all registers but a7
; Stack:    8 bytes beyond the return address
; Memory:   vectors_memory and the variables at the end
; Interrupts: safe with them on
; Takes:    194,000 cycles on average, and 204,000 in one of the heaviest pictures, measured in
;           Hatari: 1.2 and 1.3 PAL frames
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
        mulu.w  #\1*2,d1
        andi.w  #2046,d1
        move.w  (a0,d1.w),d1
        asr.w   #\2,d1
        endm

vectors_turn:
        lea     vectors_sine,a0
        lea     512(a0),a2
        lea     vectors_axes,a1
        swayed  SWAY_ROLL,FAR_ROLL
        turned  d2,d3
        move.w  d0,d1
        mulu.w  #TURN_SPIN,d1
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
;           vectors_bounds: what the picture will cover
; Changes:  d0-d7, a0-a6
; Stack:    4 bytes beyond the return address
vectors_points_set:
        lea     vectors_axes,a0
        lea     vectors_across,a6
        lea     vectors_rows,a5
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

        lea     vectors_rows,a5
        lea     vectors_across,a6
        lea     vectors_points,a1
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
        addq.l  #4,a1
        point_left 6
        point_right 6
        addq.l  #4,a1
        endm
points_arms macro
        movem.w (a5)+,d0-d2
        point_left 0
        point_left 6
        point_right 6
        point_right 0
        endm
        points_end
        points_arms
        points_arms
        points_end
        points_end
        points_arms
        points_arms
        points_end

        lea     vectors_bounds,a0
        move.w  a3,d0
        mulu.w  #SCREEN_LINE,d0
        lsr.w   #8,d6
        lsr.w   #8,d7
        sub.w   d6,d7                   ; groups of 16 pixels, less one
        lsl.w   #3,d6
        add.w   d6,d0
        move.w  d0,(a0)+                ; the first word
        suba.w  a3,a4
        move.w  a4,(a0)+                ; lines: none is drawn at the lowest y
        move.w  d7,(a0)
        rts

; vectors_point: one of them. In: d3-d5.w where it is; a1.l where to put it.
vectors_point:
        neg.w   d5
        addi.w  #CROSS_AWAY,d5
        lsr.w   #1,d5
        andi.w  #$fffe,d5
        move.w  (a2,d5.w),d5            ; 16384 * CROSS_AWAY / distance
        times   d5,d3
        times   d5,d4
        addi.w  #MIDDLE_X,d3
        neg.w   d4
        addi.w  #MIDDLE_Y,d4
        asr.w   #4,d4
        move.w  d3,(a1)+
        move.w  d4,(a1)+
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
.done:  rts

; vectors_erase: take away the picture that this screen has, and remember what the next
; one will cover.
;
; In:       d1.w = 0 or 1, the screen; vectors_bounds
; Out:      vectors_screen
; Changes:  d0-d2, a0-a3
vectors_erase:
        movea.l #vectors_memory,a1
        lea     vectors_drawn,a2
        tst.w   d1
        beq.s   .first
        adda.w  #SCREEN_BYTES,a1
        addq.l  #6,a2
.first: move.l  a1,vectors_screen
        moveq   #0,d0
        move.w  (a2),d0
        adda.l  d0,a1
        move.w  2(a2),d2                ; lines
        move.w  4(a2),d1
        lsl.w   #2,d1
        lea     .last(pc),a3
        suba.w  d1,a3
        moveq   #0,d0
        bra.s   .next
.line:  jmp     (a3)
group   set     19
        rept    19
        move.l  d0,8*group(a1)
group   set     group-1
        endr
.last:  move.l  d0,(a1)
        lea     SCREEN_LINE(a1),a1
.next:  dbra    d2,.line
        lea     vectors_bounds,a0
        move.l  (a0)+,(a2)+
        move.w  (a0),(a2)
        rts

; vectors_light: the shades of the three directions, for the side of each that we see.
;
; In:       vectors_axes, vectors_eye
; Out:      vectors_colours
; Changes:  d0-d3, a0-a3
vectors_light:
        lea     vectors_axes,a0
        lea     vectors_eye,a1
        lea     vectors_colours,a2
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
.dark:  lsr.w   #7,d0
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
vectors_patterns:
        dc.l    $ffff0000,$0000ffff,$ffffffff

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
        lea     vectors_memory+VECTORS_SPANS+(\1-1)*SPAN_TABLE,a2
        movea.l vectors_patterns+(\1-1)*4(pc),a5
        endm
seen macro                              ; draw \4, but not if on axis \1 (0 or 1) we are \2 to plane \3
        cmpi.w  #\3,vectors_eye+\1*2
        \2.s   .hidden\@
        lea     \4(pc),a1
        bsr.w   vectors_polygon
.hidden\@:
        endm

vectors_faces:
        lea     vectors_memory+VECTORS_PLACES,a3
        lea     fresh_table(pc),a4      ; the screen is still empty here
        cmpi.w  #CROSS_HALF,vectors_eye
        bgt.s   .right_later
        bsr.w   vectors_arm_right
.right_later:
        cmpi.w  #-CROSS_HALF,vectors_eye
        blt.s   .left_later
        bsr.w   vectors_arm_left
.left_later:
        lea     over_table(pc),a4       ; and here not
        colour  1
        seen    0,ble,CROSS_HALF,ring_beam_right
        seen    0,bge,-CROSS_HALF,ring_beam_left
        colour  2
        seen    1,ble,CROSS_END,ring_beam_top
        seen    1,bge,-CROSS_END,ring_beam_bottom
        cmpi.w  #CROSS_HALF,vectors_eye
        ble.s   .right_done
        bsr.w   vectors_arm_right
.right_done:
        cmpi.w  #-CROSS_HALF,vectors_eye
        bge.s   .left_done
        bsr.w   vectors_arm_left
.left_done:
        lea     fresh_table(pc),a4      ; colour 3 is all bits, whatever was there
        colour  3
        cmpi.w  #CROSS_HALF,vectors_eye+4
        ble.s   .not_front
        lea     ring_front_beam(pc),a1
        bsr.w   vectors_polygon
        lea     ring_front_arms(pc),a1
        bra.w   vectors_polygon
.not_front:
        cmpi.w  #-CROSS_HALF,vectors_eye+4
        bge.s   .done
        lea     ring_back_beam(pc),a1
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
ring_front_beam:        ring8   p131,p121,p111,p101,p201,p211,p221,p231
ring_front_arms:        ring8   p021,p011,p111,p211,p311,p321,p221,p121
ring_back_beam:         ring8   p230,p220,p210,p200,p100,p110,p120,p130
ring_back_arms:         ring8   p320,p310,p210,p110,p010,p020,p120,p220
ring_beam_right:        ring8   p231,p221,p211,p201,p200,p210,p220,p230
ring_beam_left:         ring8   p130,p120,p110,p100,p101,p111,p121,p131
ring_beam_top:          ring4   p130,p131,p231,p230
ring_beam_bottom:       ring4   p101,p100,p200,p201
ring_right_top:         ring4   p220,p221,p321,p320
ring_right_bottom:      ring4   p211,p210,p310,p311
ring_right_end:         ring4   p321,p311,p310,p320
ring_left_top:          ring4   p020,p021,p121,p120
ring_left_bottom:       ring4   p011,p010,p110,p111
ring_left_end:          ring4   p020,p010,p011,p021

; vectors_polygon: fill one face. Its left and its right edges are followed down from
; the highest corner, in 65536ths of a sixteenth of a pixel. A span goes from the pixel its left
; edge is in to the one before that of its right edge, so faces side by side do not overlap.
;
; In:       a1.l  the ring of its corners; a2.l  its colour's table; a5.l  its pattern
;           a3.l  VECTORS_PLACES; a4.l  fresh_table or over_table
; Changes:  d0-d7, a0, a1, a6
; Stack:    none beyond the return address
vectors_polygon:
        lea     vectors_points+2,a6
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
        sub.w   d1,d2
        beq.w   .empty
        move.w  d2,vectors_lines
        movea.l vectors_screen,a0
        mulu.w  #SCREEN_LINE,d1
        adda.l  d1,a0
        move.w  -2(a1),d0               ; the same corner once more, for the other way round
        adda.w  d3,a1
        move.l  a1,vectors_left
        adda.w  d0,a1
        addq.l  #2,a1
        move.l  a1,vectors_right
        clr.l   vectors_left_lines      ; and vectors_right_lines
        bra.s   vectors_edges
.empty: rts

; Up to here an edge has come to its end. Go on with the next one, on that side.
vectors_edges:
        lea     vectors_points,a6
        tst.w   vectors_left_lines
        bne.s   .left_goes_on
        movea.l vectors_left,a1
.left:  move.w  (a1)+,d4
        move.w  (a1),d5
        move.w  2(a6,d5.w),d6
        sub.w   2(a6,d4.w),d6
        ble.s   .left                   ; it is level, or by rounding goes up: nothing to fill
        move.l  a1,vectors_left
        move.w  d6,vectors_left_lines
        move.w  (a6,d4.w),d0
        move.w  (a6,d5.w),d2
        sub.w   d0,d2
        swap    d0
        clr.w   d0
        add.w   d6,d6
        lea     vectors_shares,a1
        muls.w  (a1,d6.w),d2            ; 32768 / lines
        add.l   d2,d2
.left_goes_on:
        tst.w   vectors_right_lines
        bne.s   .right_goes_on
        movea.l vectors_right,a1
.right: move.w  -(a1),d4
        move.w  -2(a1),d5
        move.w  2(a6,d5.w),d6
        sub.w   2(a6,d4.w),d6
        ble.s   .right
        move.l  a1,vectors_right
        move.w  d6,vectors_right_lines
        move.w  (a6,d4.w),d1
        move.w  (a6,d5.w),d3
        sub.w   d1,d3
        swap    d1
        clr.w   d1
        add.w   d6,d6
        lea     vectors_shares,a1
        muls.w  (a1,d6.w),d3
        add.l   d3,d3
.right_goes_on:
        move.w  vectors_left_lines,d4   ; fill down to where the first of them ends
        cmp.w   vectors_right_lines,d4
        ble.s   .shorter
        move.w  vectors_right_lines,d4
.shorter:
        cmp.w   vectors_lines,d4
        ble.s   .fits
        move.w  vectors_lines,d4        ; rounding can make a side longer than the face
.fits:
        sub.w   d4,vectors_left_lines
        sub.w   d4,vectors_right_lines
        sub.w   d4,vectors_lines
        mulu.w  #SCREEN_LINE,d4
        lea     (a0,d4.l),a6
        moveq   #-16,d5
        jmp     fresh_line-fresh_table(a4)

vectors_edges_next:
        tst.w   vectors_lines
        bne.w   vectors_edges
        rts

; spans: the loop over the lines, in two versions. `fresh` only sets bits: on an empty screen,
; and for colour 3. `over` clears the other plane as well. After it comes a table of
; branches, 8 bytes for each number of words between a span's ends, as many as a word is wide on
; the screen. An edge can be on the wrong side of the other by rounding. There is nothing to
; fill then, so the table begins before 0.
;
; d0, d1    left and right edge, d2, d3 their steps; d5.w = $fff0
; a0        the line, a6 the one to stop at
span_next macro                         ; 26 or 28 cycles
        lea     SCREEN_LINE(a0),a0
        cmpa.l  a6,a0
        bne.w   \1_line
        bra.w   vectors_edges_next
        endm

span_loop macro
\1_line:
        move.l  d0,d4
        swap    d4
        and.w   d5,d4                   ; 16 * the column
        move.l  d1,d6
        swap    d6
        and.w   d5,d6
        add.l   d2,d0
        add.l   d3,d1
        movea.w (a3,d4.w),a1
        move.w  (a3,d6.w),d7
        sub.w   a1,d7
        adda.l  a0,a1
        jmp     (a4,d7.w)
        rept    WIDEST+4
        bra.w   \1_none
        nop
        nop
        endr
\1_table:
        endm
span_branch macro
        bra.w   \1_\2
        nop
        nop
        endm

; Measured in Hatari in one of the heaviest pictures, with the words between the ends: 205 cycles
; for a line with fresh, 300 with over.
        span_loop fresh
        span_branch fresh,0
        span_branch fresh,1
        span_branch fresh,2
        span_branch fresh,3
        span_branch fresh,4
        span_branch fresh,5
        span_branch fresh,6
        span_branch fresh,7
        span_branch fresh,8
        span_branch fresh,9
        span_branch fresh,10
        span_branch fresh,11
        span_branch fresh,12
        span_branch fresh,13
        span_branch fresh,14
        span_branch fresh,15
fresh_none:
        span_next fresh
fresh_0:
        move.l  SPAN_LEFT(a2,d4.w),d7
        and.l   SPAN_RIGHT(a2,d6.w),d7
        or.l    d7,(a1)
        span_next fresh
span_fresh macro
fresh_\1:
        move.l  SPAN_LEFT(a2,d4.w),d7
        or.l    d7,(a1)
words   set     1
        rept    \1-1
        move.l  a5,8*words(a1)
words   set     words+1
        endr
        move.l  SPAN_RIGHT(a2,d6.w),d7
        or.l    d7,8*\1(a1)
        span_next fresh
        endm
        span_fresh 1
        span_fresh 2
        span_fresh 3
        span_fresh 4
        span_fresh 5
        span_fresh 6
        span_fresh 7
        span_fresh 8
        span_fresh 9
        span_fresh 10
        span_fresh 11
        span_fresh 12
        span_fresh 13
        span_fresh 14
        span_fresh 15

        span_loop over
        span_branch over,0
        span_branch over,1
        span_branch over,2
        span_branch over,3
        span_branch over,4
        span_branch over,5
        span_branch over,6
        span_branch over,7
        span_branch over,8
        span_branch over,9
        span_branch over,10
        span_branch over,11
        span_branch over,12
        span_branch over,13
        span_branch over,14
        span_branch over,15
over_none:
        span_next over
over_0:
        move.l  SPAN_KEEP_LEFT(a2,d4.w),d7
        or.l    SPAN_KEEP_RIGHT(a2,d6.w),d7
        and.l   (a1),d7
        move.l  SPAN_LEFT(a2,d4.w),d4
        and.l   SPAN_RIGHT(a2,d6.w),d4
        or.l    d4,d7
        move.l  d7,(a1)
        span_next over
span_over macro
over_\1:
        move.l  (a1),d7
        and.l   SPAN_KEEP_LEFT(a2,d4.w),d7
        or.l    SPAN_LEFT(a2,d4.w),d7
        move.l  d7,(a1)
words   set     1
        rept    \1-1
        move.l  a5,8*words(a1)
words   set     words+1
        endr
        move.l  8*\1(a1),d7
        and.l   SPAN_KEEP_RIGHT(a2,d6.w),d7
        or.l    SPAN_RIGHT(a2,d6.w),d7
        move.l  d7,8*\1(a1)
        span_next over
        endm
        span_over 1
        span_over 2
        span_over 3
        span_over 4
        span_over 5
        span_over 6
        span_over 7
        span_over 8
        span_over 9
        span_over 10
        span_over 11
        span_over 12
        span_over 13
        span_over 14
        span_over 15

; Variables. vectors_eye has to follow vectors_axes.
vectors_axes:   ds.w    9
vectors_eye:    ds.w    3
vectors_rows:   ds.w    8*3             ; for each yi, zi: the point on the beam's middle plane
vectors_across: ds.w    3*2             ; from there to the end of an arm, and to the side of the beam
vectors_points: ds.w    32*2
vectors_bounds: ds.w    3
vectors_drawn:  ds.w    2*3             ; the same for what is in the two screens
vectors_colours: ds.w   3
vectors_screen: ds.l    1
vectors_left:   ds.l    1
vectors_right:  ds.l    1
vectors_left_lines: ds.w 1
vectors_right_lines: ds.w 1
vectors_lines:  ds.w    1

vectors_sine:                           ; 1,280 words, 1,024 to a turn
        incbin  "vectors.sin"
vectors_nearness:                       ; for distances from NEAREST in steps of 4
        incbin  "vectors.nea"
vectors_shares:                         ; 32768 / 0 to 255
        incbin  "vectors.shr"
