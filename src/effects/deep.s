; The second half of effect_lake: what is below the surface. The moon gets smaller and smaller, and past you rise those who went
; before. 25 pictures a second, 320 x 272. The model is tools/graphics/deep.ts.
;
; - Blood is colour 0, up to the edges of the monitor, and has another shade in nearly every line: deep_line sets it.
; - The moon is made in all sizes from one with a byte for each pixel, by code that the program writes for each size: deep_row.
;   That goes on whenever there is time left, and the moon is as large as the last one that is ready.
; - The others have columns of their own as long as they are there: see the model. So they are just copied.
; - Bubbles are one plane, across everything.
;
; No instruction that is used here takes more than about 50 cycles: deep_line has to come while nothing is seen of a line.
;
; a6 is always the interrupts': where the colour of the next line is.

DEEP_FIRST      equ     1560/2          ; pictures: the first one,
DEEP_COUNT      equ     (2330-1560)/2   ; and how many
DEEP_CELLS      equ     176             ; the moon at its largest
DEEP_RADIUS     equ     62
DEEP_MIDDLE     equ     88              ; the line where it is at first
DEEP_COLOURS    equ     8               ; pictures with the same colours
DEEP_WHEEL      equ     20              ; a moon smaller than that has smaller waves

; Memory: that of the lake, as far as that needs it no more.
DEEP_SCREENS    equ     LAKE_SCREENS    ; two of them, each with two more lines, which are fetched but always empty
DEEP_NEXT_SCREEN equ    (LAKE_SCREEN_BYTES+2*SCREEN_LINE+255)&-256
deep_tables     equ     DEEP_SCREENS+2*DEEP_NEXT_SCREEN
deep_lists      equ     deep_tables+DEEP_TABLE_BYTES ; two lists of colours for the lines, with two words more
DEEP_LIST_BYTES equ     2*(LAKE_LINES+2)
deep_bits       equ     deep_lists+2*DEEP_LIST_BYTES ; for two pixels four bytes, one for each plane: four times 64
deep_code       equ     deep_bits+4*4*64 ; a line of the moon
DEEP_CODE_BYTES equ     24*52+2
deep_nibbles    equ     deep_code+DEEP_CODE_BYTES ; three times 16 longs, only for deep_moon
        ifgt    deep_nibbles+3*4*16-LAKE_GRIPS
        fail    There is no room for the tables of the deep
        endc
DEEP_LARGE      equ     LAKE_LAYERS2+5*LAKE_LAYER_BYTES-DEEP_CELLS*DEEP_CELLS ; for each pixel of the moon 4 times its shade
DEEP_LARGE2     equ     DEEP_LARGE-DEEP_CELLS*DEEP_CELLS ; and 32 times
DEEP_RAW        equ     LAKE_LAYERS2    ; the moon in columns
; When no picture of the lake is seen any more:
DEEP_RAW2       equ     LAKE_SCREENS2   ; the others in columns
DEEP_BODIES     equ     DEEP_RAW2+DEEP_BODY_BYTES/2 ; and as they are copied
DEEP_BODY_BYTES equ     3*8*(6*168+4*98+2*56)
DEEP_IMAGES     equ     DEEP_BODIES+DEEP_BODY_BYTES ; two moons
DEEP_IMAGE_BYTES equ    (2*94+4)*6*16
        ifgt    DEEP_IMAGES+2*DEEP_IMAGE_BYTES-DEEP_LARGE2
        fail    There is no room for the moons
        endc

; What belongs to each of the two screens:
DEEP_SCREEN     equ     0               ; .l
DEEP_LIST       equ     4               ; .l    the colours of its lines
DEEP_PALETTE    equ     8               ; .l
DEEP_PICTURE    equ     12              ; .w    its number,
DEEP_SIZE       equ     14              ; .w    and the radius of its moon
DEEP_HANDS      equ     16              ; .w    columns of the hands that are on it
DEEP_AIR        equ     18              ; .w    how many bubbles are on it: .l where, .w lines
DEEP_LINES      equ     DEEP_AIR+2+6*DEEP_BUBBLE_COUNT ; .w for each of the others the first line on it, DEEP_GONE if that is over
DEEP_GONE       equ     -32768
DEEP_VIEW_BYTES equ     DEEP_LINES+2*DEEP_BODY_COUNT

; deep_moon: the moon with a byte for each pixel, and the tables. While the lake is still seen.
;
; Changes:  all registers but a7
; Stack:    4 bytes beyond the return address
deep_moon:
        lea     deep_words_there,a0
        lea     deep_bytes_there,a2
        lea     DEEP_RAW,a1
        jsr     unpack
        lea     deep_tables,a1
        jsr     unpack
        move.l  a0,deep_words           ; there is more
        move.l  a2,deep_bytes
; Four pixels of a plane: for each a byte with 4, 8 or 16.
        lea     deep_nibbles,a0
        moveq   #0,d0
.nibble: moveq  #0,d1
        moveq   #4-1,d3
        move.w  d0,d2
.bit:   lsl.l   #8,d1
        btst    #3,d2
        beq.s   .zero
        addq.b  #4,d1
.zero:  add.w   d2,d2
        dbra    d3,.bit
        move.l  d1,(a0)
        add.l   d1,d1
        move.l  d1,4*16(a0)
        add.l   d1,d1
        move.l  d1,2*4*16(a0)
        addq.l  #4,a0
        addq.w  #1,d0
        cmpi.w  #16,d0
        bne.s   .nibble

        lea     DEEP_RAW,a0
        lea     DEEP_LARGE,a1
        lea     deep_nibbles,a2
        lea     4*16(a2),a3
        lea     4*16(a3),a4
        moveq   #$3c,d7
        moveq   #DEEP_CELLS/16-1,d6
.column: swap   d6
        move.w  #DEEP_CELLS-1,d6
.line:  move.w  4*DEEP_CELLS(a0),d2
        move.w  2*DEEP_CELLS(a0),d1
        move.w  (a0)+,d0
        rol.w   #6,d0                   ; the first four are 4 times their number
        rol.w   #6,d1
        rol.w   #6,d2
        rept    4
        move.w  d0,d3
        and.w   d7,d3
        move.l  (a2,d3.w),d4
        move.w  d1,d3
        and.w   d7,d3
        or.l    (a3,d3.w),d4
        move.w  d2,d3
        and.w   d7,d3
        or.l    (a4,d3.w),d4
        move.l  d4,(a1)+
        rol.w   #4,d0
        rol.w   #4,d1
        rol.w   #4,d2
        endr
        lea     DEEP_CELLS-16(a1),a1
        dbra    d6,.line
        lea     2*2*DEEP_CELLS(a0),a0
        lea     16-DEEP_CELLS*DEEP_CELLS(a1),a1
        swap    d6
        dbra    d6,.column
        rts

; deep_frame: all that is below. The lake is still seen as it begins, but there is only blood and the hands. Does not return.
deep_frame:
; The large moon once more, 8 times as much.
        lea     DEEP_LARGE,a0
        lea     DEEP_LARGE2,a1
        move.w  #DEEP_CELLS*DEEP_CELLS/32-1,d1
.large: rept    8
        move.l  (a0)+,d0
        lsl.l   #3,d0
        move.l  d0,(a1)+
        endr
        dbra    d1,.large
; The bits of two pixels.
        lea     deep_bits,a0
        moveq   #0,d0
.pair:  move.w  d0,d2                   ; the first one is in the lower three bits
        move.w  d0,d3
        lsr.w   #3,d3
        moveq   #0,d1
        moveq   #3-1,d4
.plane: lsl.l   #8,d1
        lsr.w   #1,d2
        bcc.s   .no
        bset    #7,d1
.no:    lsr.w   #1,d3
        bcc.s   .no2
        bset    #6,d1
.no2:   dbra    d4,.plane
        lsl.l   #8,d1                   ; nothing in the last plane
        move.l  d1,(a0)
        lsr.l   #2,d1
        move.l  d1,4*64(a0)
        lsr.l   #2,d1
        move.l  d1,2*4*64(a0)
        lsr.l   #2,d1
        move.l  d1,3*4*64(a0)
        addq.l  #4,a0
        addq.w  #1,d0
        cmpi.w  #64,d0
        bne.s   .pair

        lea     deep_views(pc),a5
        move.l  a5,deep_hidden
        move.l  #DEEP_SCREENS+DEEP_NEXT_SCREEN,d0
        bsr.w   .view
        lea     DEEP_VIEW_BYTES(a5),a5
        move.l  a5,deep_shown
        move.l  #DEEP_SCREENS,d0
        bsr.w   .view
        move.w  #-1,deep_level
        move.l  #deep_lists,deep_list
        clr.w   deep_front
        clr.w   deep_radius
        clr.w   deep_making
        clr.w   deep_made
        clr.w   deep_there
; The first picture.
        move.w  #DEEP_FIRST,d7
        bsr.w   deep_describe
        move.w  #1,deep_ready
.time:  move.l  _frclock.w,d0
        sub.l   lake_begun,d0
        cmpi.l  #2*DEEP_FIRST-1,d0
        bcs.s   .time
        move.l  _frclock.w,d0
.tick:  cmp.l   _frclock.w,d0
        beq.s   .tick
        move.l  #deep_vbl,vbl_vector.w
        move.w  #1,deep_begins          ; lake_raster goes on to deep_seen

.picture:
        tst.w   deep_ready              ; has the last one been taken?
        beq.s   .next
        bsr.w   deep_row                ; meanwhile a line of the next moon
        bra.s   .picture
.next:  move.l  _frclock.w,d7
        sub.l   lake_begun,d7
        addq.l  #2,d7
        lsr.w   #1,d7
        cmpi.w  #DEEP_FIRST+DEEP_COUNT,d7
        bcc.w   last_frame              ; dark
        bsr.w   deep_describe
        move.w  #1,deep_ready
        tst.w   deep_there
        bne.s   .picture
        cmpi.w  #DEEP_FIRST+DEEP_HANDS_COUNT+1,d7 ; the lake is not seen any more, and the hands are gone: there is time now
        bcs.s   .picture
        bsr.s   deep_others
        bra.s   .picture

; A view of the screen at d0. Changes d0, d1, a0.
.view:  move.l  d0,DEEP_SCREEN(a5)
        move.w  #-1,DEEP_HANDS(a5)
        clr.w   DEEP_AIR(a5)
        lea     DEEP_LINES(a5),a0
        moveq   #DEEP_BODY_COUNT-1,d1
.none:  move.w  #LAKE_LINES,(a0)+
        dbra    d1,.none
        rts

; deep_others: those who went before, from columns to lines.
;
; Changes:  d0-d6, a0-a4
; Stack:    none beyond the return address
deep_others:
        movea.l deep_words(pc),a0
        movea.l deep_bytes(pc),a2
        lea     DEEP_RAW2,a1
        jsr     unpack
        lea     DEEP_RAW2,a0
        lea     DEEP_BODIES,a1
        lea     deep_sizes(pc),a2
        moveq   #3-1,d6
.size:  move.w  (a2)+,d5                ; columns
        move.w  (a2)+,d4                ; lines
        move.w  d4,d3
        add.w   d3,d3                   ; from one plane to the next
        moveq   #3-1,d2
.kind:  swap    d2
        move.w  d4,d2
.line:  movea.l a0,a3
        move.w  d5,d1
.cell:  move.w  (a3),d0
        move.w  d0,(a1)+
        adda.w  d3,a3
        or.w    (a3),d0
        move.w  (a3),(a1)+
        adda.w  d3,a3
        clr.w   (a1)+
        move.w  d0,(a1)+                ; colours from 8 on
        subq.w  #1,d1
        bne.s   .cell
        addq.l  #2,a0
        subq.w  #1,d2
        bne.s   .line
        move.w  d5,d0                   ; behind its last plane
        add.w   d0,d0
        subq.w  #1,d0
        mulu.w  d3,d0
        adda.l  d0,a0
        swap    d2
        dbra    d2,.kind
        addq.l  #DEEP_NEXT_SIZE-4,a2
        dbra    d6,.size
        move.w  #1,deep_there
        rts

; For each size, words: columns, lines, by how much it rises in a picture in 256ths of a line, bytes of a picture, where the first
; one is, and how it is copied.
SIZES_LINES     equ     2
SIZES_SPEED     equ     4
SIZES_BYTES     equ     6
SIZES_FIRST     equ     8
SIZES_COPY      equ     10
DEEP_NEXT_SIZE  equ     12
deep_sizes:
        dc.w    6,168,538,6*8*168,0,deep_copy6-deep_sizes
        dc.w    4,98,369,4*8*98,3*6*8*168,deep_copy4-deep_sizes
        dc.w    2,56,256,2*8*56,3*(6*8*168+4*8*98),deep_copy2-deep_sizes

; deep_describe: a picture, on the screen that is not seen.
;
; In:       d7.w  its number
; Changes:  d0-d6, a0-a5
; Stack:    32 bytes beyond the return address
deep_describe:
        movea.l deep_hidden(pc),a5
        move.w  d7,DEEP_PICTURE(a5)
        tst.w   deep_made               ; a new moon?
        beq.s   .moon
        clr.w   deep_made
        eori.w  #1,deep_front
        move.w  deep_making(pc),deep_radius
        clr.w   deep_making
.moon:  move.w  deep_radius(pc),DEEP_SIZE(a5)
        bsr.w   deep_murk
        move.w  d7,d0
        subi.w  #DEEP_FIRST,d0
        andi.w  #-DEEP_COLOURS,d0
        add.w   d0,d0                   ; 32 bytes for 8 pictures
        add.w   d0,d0
        lea     deep_tables+DEEP_PALETTES,a0
        adda.w  d0,a0
        move.l  a0,DEEP_PALETTE(a5)
        bsr.w   deep_hands
        bsr.w   deep_clear_air
        bsr.w   deep_draw_moon
        tst.w   deep_there
        beq.s   .air
        bsr.w   deep_bodies
.air:   bra.w   deep_air

; deep_murk: the colours of the lines. Often they are those of the picture before.
;
; In:       d7.w  the picture; a5.l  its view
; Changes:  d0-d4, a0-a2
; Stack:    none beyond the return address
deep_murk:
        lea     deep_tables+DEEP_MURK-2*DEEP_FIRST,a0
        move.w  d7,d0
        add.w   d0,d0
        adda.w  d0,a0
        move.w  (a0),d1
        cmp.w   deep_level(pc),d1
        beq.w   .same
        move.w  d1,deep_level
        moveq   #0,d2                   ; what there is without the light
        move.b  d1,d2
        lsl.w   #7,d2
        lsr.w   #8,d1                   ; and how much that counts
        lea     deep_lists,a2           ; the other list
        cmpa.l  deep_list(pc),a2
        bne.s   .list
        lea     DEEP_LIST_BYTES(a2),a2
.list:  move.l  a2,deep_list
        lea     deep_tables+DEEP_GLOW,a0
        lea     deep_shades(pc),a1
        moveq   #2*7,d3
        moveq   #LAKE_LINES/8-1,d4
.lines:
deep_shade macro
        moveq   #0,d0                   ; 4
        move.b  (a0)+,d0                ; 8
        mulu.w  d1,d0                   ; up to 54
        add.w   d2,d0                   ; 4
        addi.w  #\1,d0                  ; 8
        rol.w   #4,d0                   ; 16
        and.w   d3,d0                   ; 4
        move.w  (a1,d0.w),(a2)+         ; 20
        endm
        deep_shade 2185                 ; so that the steps between the shades are not seen as such: lineBias
        deep_shade 4369
        deep_shade 3277
        deep_shade 5461
        deep_shade 2731
        deep_shade 4915
        deep_shade 3823
        deep_shade 6007
        dbra    d4,.lines
        move.w  -2(a2),d0               ; the end: once more the same,
        ori.w   #$8000,d0
        move.w  d0,(a2)+
        move.w  #-1,(a2)
        ori.w   #$8000,2*(LAKE_BOTTOM-2)-2*LAKE_LINES-2(a2) ; and here deep_line opens the border below
.same:  move.l  deep_list(pc),DEEP_LIST(a5)
        rts
deep_shades:    dc.w    $000,$100,$200,$300,$300,$300,$300,$300

; deep_hands: they let go.
;
; In:       d7.w  the picture; a5.l  its view
; Changes:  d0-d6, a0-a4
; Stack:    32 bytes beyond the return address
deep_hands:
        moveq   #0,d3
        move.w  d7,d0
        subi.w  #DEEP_FIRST,d0
        cmpi.w  #DEEP_HANDS_COUNT,d0
        bcc.s   .columns
        lea     deep_tables+DEEP_HANDS_LEFT,a0
        move.b  (a0,d0.w),d3
.columns:
        move.w  DEEP_HANDS(a5),d5
        cmp.w   d5,d3
        beq.s   .done
        move.w  d3,DEEP_HANDS(a5)
        move.w  d7,-(sp)
        move.w  d3,-(sp)
        movea.l DEEP_SCREEN(a5),a2
        lea     (a2),a0
        tst.w   d5
        bmi.s   .all                    ; not yet known what is on it
        adda.l  #(HAND_TOP2+GRIP_LINES)*SCREEN_LINE,a0
        move.w  #HAND_TOP2-HAND_TOP+GRIP_LINES-1,d4
        bra.s   .from
.all:   adda.l  #LAKE_SCREEN_BYTES+2*SCREEN_LINE,a0
        move.w  #LAKE_LINES+2-1,d4
.from:
        moveq   #0,d0
        moveq   #0,d1
        moveq   #0,d2
        moveq   #0,d3
.clear: rept    10
        movem.l d0-d3,-(a0)             ; 40
        endr
        dbra    d4,.clear
        move.w  (sp)+,d3
        beq.s   .none
        move.w  d3,d4
        moveq   #0,d5
        moveq   #0,d6
        move.w  #LAKE_LINES,d7
        lea     lake_hand_column4,a3
        move.l  a5,-(sp)
        bsr.w   lake_hands
        movea.l (sp)+,a5
.none:  move.w  (sp)+,d7
.done:  rts

; deep_draw_moon: copies the moon, with a wave in it.
;
; In:       d7.w  the picture; a5.l  its view
; Changes:  d0-d6, a0-a4
; Stack:    4 bytes beyond the return address
deep_draw_moon:
        move.w  deep_radius(pc),d1
        beq.w   .none
        bsr.w   deep_moon_size          ; d2.w  lines to each side, d3.w  columns
        lsl.w   #4,d3                   ; d3.w  bytes in a line of it
        lea     DEEP_IMAGES,a0
        tst.w   deep_front
        beq.s   .front
        adda.l  #DEEP_IMAGE_BYTES,a0
.front: adda.w  d3,a0                   ; two empty lines
        adda.w  d3,a0
        lea     deep_offsets+4(pc),a3   ; from which line to take each one: for -2 to 2 how many bytes to go
        move.w  d3,d0
        move.w  d3,d4
        add.w   d4,d4
        cmpi.w  #DEEP_WHEEL,d1
        bcc.s   .waves
        move.w  d3,d4                   ; half as much, always downwards
        moveq   #0,d0
.waves: move.w  d0,2(a3)
        move.w  d4,4(a3)
        clr.w   (a3)
        neg.w   d4
        move.w  d4,-4(a3)
        move.w  d3,d0
        neg.w   d0
        move.w  d0,-2(a3)

        move.w  d7,d1                   ; its first line
        subi.w  #DEEP_FIRST,d1
        mulu.w  #9,d1
        lsr.l   #8,d1
        neg.w   d1
        addi.w  #DEEP_MIDDLE,d1
        sub.w   d2,d1
        add.w   d2,d2                   ; d2.w  lines
        tst.w   d1
        bpl.s   .top
        add.w   d1,d2
        neg.w   d1
        mulu.w  d3,d1
        adda.l  d1,a0
        moveq   #0,d1
.top:   move.w  d7,d6                   ; d6.b  where the wave is
        mulu.w  #7,d6
        move.w  d1,d0
        lsl.w   #3,d0
        add.w   d0,d6
        andi.w  #255,d6
        movea.l DEEP_SCREEN(a5),a1
        mulu.w  #SCREEN_LINE,d1
        adda.l  d1,a1
        move.w  d3,d0
        lsr.w   #1,d0
        neg.w   d0
        addi.w  #SCREEN_LINE/2,d0
        adda.w  d0,a1                   ; in the middle
        move.w  #SCREEN_LINE,d5
        sub.w   d3,d5                   ; d5.w  to the next line
        lea     deep_tables+DEEP_SWELL,a2
        move.l  a5,-(sp)
        lea     .copied(pc),a5          ; as many longs as there are in a line
        move.w  d3,d0
        lsr.w   #1,d0
        suba.w  d0,a5
        subq.w  #1,d2
.line:  move.b  (a2,d6.w),d0            ; 16
        ext.w   d0                      ; 4
        add.w   d0,d0                   ; 4
        move.w  (a3,d0.w),d0            ; 16
        lea     (a0,d0.w),a4            ; 12
        addq.b  #8,d6                   ; 4
        adda.w  d3,a0                   ; 8
        jmp     (a5)                    ; 8
        rept    24
        move.l  (a4)+,(a1)+             ; 20
        endr
.copied: adda.w d5,a1                   ; 8
        dbra    d2,.line                ; 12
        movea.l (sp)+,a5
.none:  rts
deep_offsets:   ds.w    5

; deep_moon_size: how much room a moon takes. There are 5 empty pixels around it, for the waves and for when
; it gets smaller.
;
; In:       d1.w  its radius
; Out:      d2.w  lines above its middle, and below it; d3.w  columns of 16 pixels to each side
; Changes:  nothing else
deep_moon_size:
        moveq   #0,d2
        move.w  d1,d2
        addq.w  #5,d2
        move.w  d2,d3
        lsl.w   #3,d2
        sub.w   d3,d2
        addq.w  #4,d2
        mulu.w  #205,d2                 ; divided by 5: right up to 455, and a divu would take too long
        lsr.l   #8,d2
        lsr.l   #2,d2
        move.w  d2,d3
        addi.w  #15,d3
        lsr.w   #4,d3
        rts

; deep_bodies: those who went before.
;
; In:       d7.w  the picture; a5.l  its view
; Changes:  d0-d6, a0-a4
; Stack:    24 bytes beyond the return address
deep_bodies:
        movem.l d7/a5,-(sp)
        lea     deep_tables+DEEP_HANGING,a3
        lea     DEEP_LINES(a5),a4
        moveq   #DEEP_BODY_COUNT-1,d6
.body:  move.w  6(a3),d0
        neg.w   d0
        add.w   d7,d0                   ; d0.w  its age
        ble.w   .next
        move.w  (a4),d3                 ; d3.w  the first line it had on this screen
        cmpi.w  #DEEP_GONE,d3
        beq.w   .next
        lea     deep_sizes(pc),a2
        move.w  (a3),d1
        mulu.w  #DEEP_NEXT_SIZE,d1
        adda.w  d1,a2
        mulu.w  SIZES_SPEED(a2),d0
        lsr.l   #8,d0
        neg.w   d0
        addi.w  #LAKE_LINES,d0          ; d0.w  its first line
        move.w  SIZES_LINES(a2),d2
        movea.l DEEP_SCREEN(a5),a1
        adda.w  4(a3),a1                ; its columns
        move.w  d0,(a4)
        move.w  d0,d1
        add.w   d2,d1                   ; d1.w  the line below it
        bgt.s   .there
        move.w  #DEEP_GONE,(a4)
        moveq   #0,d1
        bra.s   .erase
.there: movem.l d1-d3/a1,-(sp)
        movea.l #DEEP_BODIES,a0
        moveq   #0,d4
        move.w  SIZES_FIRST(a2),d4
        adda.l  d4,a0
        move.w  2(a3),d4
        mulu.w  SIZES_BYTES(a2),d4
        adda.l  d4,a0
        tst.w   d0
        bpl.s   .top
        add.w   d0,d2                   ; without what is above
        neg.w   d0
        move.w  (a2),d4
        lsl.w   #3,d4
        mulu.w  d4,d0
        adda.l  d0,a0
        moveq   #0,d0
.top:   move.w  #LAKE_LINES,d4
        sub.w   d0,d4
        cmp.w   d4,d2
        ble.s   .bottom
        move.w  d4,d2
.bottom: tst.w  d2                      ; d2.w  lines
        ble.s   .drawn
        mulu.w  #SCREEN_LINE,d0
        adda.l  d0,a1
        movem.l d6-d7/a2-a5,-(sp)
        move.w  SIZES_COPY(a2),d0
        lea     deep_sizes(pc),a2
        jsr     (a2,d0.w)
        movem.l (sp)+,d6-d7/a2-a5
.drawn: movem.l (sp)+,d1-d3/a1
; From d1.w to where it ended before, nothing is there now.
.erase: add.w   SIZES_LINES(a2),d3
        cmpi.w  #LAKE_LINES,d3
        ble.s   .old
        move.w  #LAKE_LINES,d3
.old:   sub.w   d1,d3
        ble.s   .next
        mulu.w  #SCREEN_LINE,d1
        adda.l  d1,a1
        move.w  (a2),d4
        lsl.w   #3,d4
        move.w  #SCREEN_LINE,d5
        sub.w   d4,d5
        lsr.w   #3,d4
        subq.w  #1,d3
        moveq   #0,d0
.lines: move.w  d4,d1
.cells: move.l  d0,(a1)+
        move.l  d0,(a1)+
        subq.w  #1,d1
        bne.s   .cells
        adda.w  d5,a1
        dbra    d3,.lines
.next:  addq.l  #8,a3
        addq.l  #2,a4
        dbra    d6,.body
        movem.l (sp)+,d7/a5
        rts

; deep_copy6, deep_copy4, deep_copy2: lines with so many columns.
;
; In:       a0.l  from; a1.l  to; d2.w  how many
; Changes:  d0-d2, a2
; Stack:    none beyond the return address
deep_copy macro
        moveq   #7,d0
        and.w   d2,d0                   ; 8 at a time, but not the first time
        lsr.w   #3,d2
        neg.w   d0
        muls.w  #4*(\1)+4,d0
        lea     .copied\@(pc),a2
        lea     (a2,d0.w),a2
        move.w  #SCREEN_LINE-8*(\1),d1
        jmp     (a2)
.lines\@:
        rept    8
        rept    2*(\1)
        move.l  (a0)+,(a1)+             ; 20
        endr
        adda.w  d1,a1                   ; 8
        nop
        endr
.copied\@:
        dbra    d2,.lines\@
        rts
        endm
deep_copy6: deep_copy 6
deep_copy4: deep_copy 4
deep_copy2: deep_copy 2

; deep_clear_air: the bubbles that are on a screen.
;
; In:       a5.l  its view
; Changes:  d0-d2, a0, a1
; Stack:    none beyond the return address
deep_clear_air:
        lea     DEEP_AIR(a5),a0
        move.w  (a0),d0
        clr.w   (a0)+
        subq.w  #1,d0
        bmi.s   .done
        moveq   #0,d2
.bubble: movea.l (a0)+,a1
        move.w  (a0)+,d1
.line:  move.w  d2,(a1)
        move.w  d2,8(a1)
        lea     SCREEN_LINE(a1),a1
        subq.w  #1,d1
        bne.s   .line
        dbra    d0,.bubble
.done:  rts

; deep_air: and new ones.
;
; In:       d7.w  the picture; a5.l  its view
; Changes:  d0-d6, a0-a4
; Stack:    none beyond the return address
deep_air:
        lea     deep_tables+DEEP_BUBBLES,a3
        lea     DEEP_AIR+2(a5),a4
        lea     deep_tables+DEEP_DRIFT,a2
        moveq   #DEEP_BUBBLE_COUNT-1,d6
.bubble: move.w (a3)+,d1                ; d1.w  its middle
        move.w  d7,d0
        sub.w   (a3)+,d0                ; d0.w  its age
        move.w  (a3)+,d2                ; d2.w  its radius
        move.w  (a3)+,d3
        tst.w   d0
        bmi.w   .next
        mulu.w  d0,d3
        lsr.l   #8,d3
        neg.w   d3
        addi.w  #LAKE_LINES+10,d3
        sub.w   d2,d3                   ; d3.w  its first line
        add.w   d0,d0
        add.w   d1,d0
        andi.w  #63,d0
        move.b  (a2,d0.w),d0
        ext.w   d0
        add.w   d0,d1
        sub.w   d2,d1                   ; d1.w  its left edge
        move.w  d2,d4
        add.w   d4,d4
        addq.w  #1,d4                   ; d4.w  lines
        lea     deep_tables+DEEP_SHAPES-2*32,a0
        lsl.w   #5,d2
        adda.w  d2,a0
        tst.w   d3
        bpl.s   .top
        add.w   d3,d4
        suba.w  d3,a0
        suba.w  d3,a0
        moveq   #0,d3
.top:   move.w  #LAKE_LINES,d0
        sub.w   d3,d0
        cmp.w   d0,d4
        ble.s   .bottom
        move.w  d0,d4
.bottom: tst.w  d4
        ble.s   .next
        movea.l DEEP_SCREEN(a5),a1
        mulu.w  #SCREEN_LINE,d3
        adda.l  d3,a1
        moveq   #15,d5
        and.w   d1,d5                   ; d5.w  how far to the right in its column
        eor.w   d5,d1
        lsr.w   #1,d1
        lea     4(a1,d1.w),a1           ; the third plane
        addq.w  #1,DEEP_AIR(a5)
        move.l  a1,(a4)+
        move.w  d4,(a4)+
.line:  moveq   #0,d0
        move.w  (a0)+,d0
        swap    d0
        lsr.l   d5,d0
        or.w    d0,8(a1)
        swap    d0
        or.w    d0,(a1)
        lea     SCREEN_LINE(a1),a1
        subq.w  #1,d4
        bne.s   .line
.next:  dbra    d6,.bubble
        rts

; deep_row: a line of the next moon, if there has to be one. Called whenever there is time.
;
; Changes:  d0-d6, a0-a5
; Stack:    none beyond the return address
; Takes:    a line up to 5,000 cycles, and before the first one about 14,000 for the code
deep_row:
        tst.w   deep_there
        beq.s   .none
        tst.w   deep_made               ; is there one that has not been taken?
        bne.s   .none
        move.w  deep_making(pc),d1
        bne.w   .goes
        move.l  _frclock.w,d0           ; how large should it be in two pictures?
        sub.l   lake_begun,d0
        lsr.w   #1,d0
        subi.w  #DEEP_FIRST-2,d0
        cmpi.w  #DEEP_COUNT-1,d0
        bls.s   .last
        move.w  #DEEP_COUNT-1,d0
.last:  lea     deep_tables+DEEP_RADII,a0
        moveq   #0,d1
        move.b  (a0,d0.w),d1
        cmp.w   deep_radius(pc),d1
        bne.s   .new
.none:  rts
; Another one: the code for a line.
.new:   move.w  d1,deep_making
        bsr.w   deep_moon_size
        lsl.w   #4,d3                   ; d3.w  pixels to each side, and bytes in a line
        move.w  d3,deep_width
        lea     deep_tables+DEEP_STEPS,a0
        add.w   d1,d1
        moveq   #0,d4
        move.w  (a0,d1.w),d4
        move.l  d4,d5
        lsl.l   #6,d4                   ; d4.l  from one pixel to the next, in 65536ths
        move.l  d4,deep_step
        move.l  d4,d0
        lsr.l   #1,d0
        addi.l  #DEEP_CELLS/2*65536,d0  ; the first pixel right of the middle, and the first line below it
        move.w  d5,d1
        mulu.w  d2,d1
        lsl.l   #6,d1
        neg.l   d1
        add.l   d0,d1
        move.l  d1,deep_line_at
        mulu.w  d3,d5
        lsl.l   #6,d5
        sub.l   d5,d0                   ; d0.l  the first pixel
        add.w   d2,d2
        move.w  d2,deep_rows
        lea     deep_code,a1
        moveq   #0,d6                   ; d6.w  where the 8 pixels go
        lsr.w   #2,d3
        subq.w  #1,d3                   ; 8 pixels at a time
.eight: lea     .bits(pc),a2
.pair:  move.w  #$1028,(a1)+            ; move.b d(a0),d0
        bsr.s   .pixel
        move.w  #$8028,(a1)+            ; or.b d(a0),d0
        bsr.s   .pixel
        subi.w  #DEEP_LARGE-DEEP_LARGE2,-2(a1)
        move.w  (a2)+,(a1)+
        clr.w   (a1)+
        tst.w   (a2)
        bne.s   .pair
        move.w  #$03c9,(a1)+            ; movep.l d1,d(a1)
        move.w  d6,(a1)+
        bchg    #0,d6                   ; the lower bytes, or the next words
        beq.s   .half
        addq.w  #8,d6
.half:  dbra    d3,.eight
        move.w  #$4e75,(a1)
; Two empty lines before it, and two behind it.
        bsr.s   .image
        move.l  a1,deep_line_to
        lea     (a1),a0
        bsr.s   .empty
        move.w  deep_rows(pc),d0
        mulu.w  deep_width(pc),d0
        adda.l  d0,a0
; Two of them at a0. Changes d0.
.empty: move.w  deep_width(pc),d0
        lsr.w   #1,d0
.clear: clr.l   (a0)+
        subq.w  #1,d0
        bne.s   .clear
        rts
; What is done with the two pixels: move.l (a2,d0.w),d1 and or.l (a3,d0.w),d1, (a4,d0.w), (a5,d0.w)
.bits:  dc.w    $2232,$82b3,$82b4,$82b5,0
; Where the pixel at d0.l is. Changes d2.
.pixel: move.l  d0,d2
        add.l   d4,d0
        swap    d2
        cmpi.w  #DEEP_CELLS,d2
        bcs.s   .inside
        moveq   #0,d2                   ; there is nothing in the first column
.inside: move.w d2,(a1)+
        rts
; The moon that is not seen: a1.l
.image: lea     DEEP_IMAGES,a1
        tst.w   deep_front
        bne.s   .free
        adda.l  #DEEP_IMAGE_BYTES,a1
.free:  rts

; The next line of it.
.goes:  move.l  deep_line_to(pc),a1
        move.w  deep_width(pc),d3
        adda.w  d3,a1
        adda.w  d3,a1
        move.l  deep_line_at(pc),d0
        move.l  deep_step(pc),d1
        add.l   d0,d1
        move.l  d1,deep_line_at
        swap    d0
        cmpi.w  #DEEP_CELLS,d0
        bcc.s   .blank
        mulu.w  #DEEP_CELLS,d0
        lea     DEEP_LARGE,a0
        adda.l  d0,a0
        lea     deep_bits,a2
        lea     4*64(a2),a3
        lea     4*64(a3),a4
        lea     4*64(a4),a5
        moveq   #0,d0
        jsr     deep_code
        bra.s   .done
.blank: lsr.w   #2,d3
.long:  clr.l   (a1)+
        subq.w  #1,d3
        bne.s   .long
.done:  move.w  deep_width(pc),d3
        ext.l   d3
        add.l   d3,deep_line_to
        subq.w  #1,deep_rows
        bne.s   .more
        move.w  #1,deep_made
.more:  rts

; deep_vbl: interrupt handler, level 4, once per frame. Counts the frame, plays the music, opens the border above, and starts the
; timer that calls deep_line for every line.
;
; Changes:  a6.l  where the colours of the lines are, from the second one on
; Stack:    40 bytes beyond the exception frame
; Memory:   _frclock, sync_mode, timer B, what music_tick changes
; PAL:      the border opens in line 33. Measured in Hatari: with DEEP_DELAY from 1357 to 1361
DEEP_DELAY      equ     1359
deep_vbl:
        movem.l d0-d5/a0-a3,-(sp)
        addq.l  #1,_frclock.w
        jsr     music_tick
        movea.l deep_shown(pc),a2
        lea     shift_mode.w,a0
        lea     sync_mode.w,a1
        moveq   #2,d0
        moveq   #0,d1
        open_top DEEP_DELAY
.done:  move.b  #0,timer_b_control.w
        movea.l DEEP_LIST(a2),a6
        addq.l  #2,a6
        move.l  #deep_line,timer_b_vector.w
        move.b  #1,timer_b_data.w       ; at the end of every line
        move.b  #COUNT_LINES,timer_b_control.w
        movem.l (sp)+,d0-d5/a0-a3
        rte

; deep_line: interrupt handler, level 6: timer B, at the end of every line. The blood in the next one. If the highest bit of a colour
; is set there is more to do: the first time that is the border below, the second time it was the last line.
;
; Changes:  a6.l  goes on
; Stack:    none beyond the exception frame, 28 bytes for the border, and 60 after the last line, when deep_vbl comes on top
; Memory:   the palette; sync_mode; after the last line what deep_seen changes
; Takes:    92 cycles with the exception
; PAL:      the border opens if the frequency is 60 Hz at cycle 502 of line 262. In step with the video counter as lake_raster is
DEEP_ALIGN      equ     LAKE_ALIGN+24   ; nops: puts the colours where nothing is seen
DEEP_WIDTH      equ     123             ; and the switch over the end of the line
deep_line:
        move.w  (a6)+,palette.w         ; 20
        bmi.s   .more                   ; 8
        rte                             ; 20
.more:  tst.w   (a6)
        bmi.w   deep_end
        movem.l d0-d1/a0-a1,-(sp)
        lea     video_count_low.w,a0
        lea     sync_mode.w,a1
        moveq   #0,d0
        move.w  #((LAKE_BOTTOM-1)*SCREEN_LINE)&$ff,d1
.before: cmp.b  (a0),d1                 ; the end of line LAKE_BOTTOM-2
        bne.s   .before
        wait_nops 22                    ; until nothing more is seen of it
        move.w  (a6)+,palette.w
.sync:  move.b  (a0),d0                 ; 24 cycles
        sub.b   d1,d0
        beq.s   .sync
        neg.w   d0
        lsl.l   d0,d0
        moveq   #2,d0                   ; 4
        moveq   #0,d1                   ; 4
        wait_nops DEEP_ALIGN
        move.w  (a6)+,palette.w         ; 20    line LAKE_BOTTOM
        wait_nops DEEP_WIDTH
        move.b  d1,(a1)                 ; 8     60 Hz over its end
        move.w  (a6)+,palette.w         ; 20    and the next one
        wait_nops 7
        move.b  d0,(a1)
        move.b  #~(1<<TIMER_B_BIT),mfp_pending_a.w ; it has not been asked for the lines in between
        movem.l (sp)+,d0-d1/a0-a1
        rte

deep_end:
        movem.l d0-d7/a0-a6,-(sp)
; deep_seen: what is seen in the next frame? lake_raster comes here as well, with all registers on the stack.
deep_seen:
        move.b  #0,timer_b_control.w
        tst.w   deep_ready
        beq.s   .show
        move.l  _frclock.w,d0
        sub.l   lake_begun,d0
        addq.l  #1,d0
        lsr.w   #1,d0
        movea.l deep_hidden(pc),a0
        cmp.w   DEEP_PICTURE(a0),d0     ; is it time for that picture?
        bcs.s   .show
        move.l  deep_shown(pc),deep_hidden
        move.l  a0,deep_shown
        move.w  DEEP_PICTURE(a0),deep_picture
        move.w  DEEP_SIZE(a0),deep_seen_radius
        clr.w   deep_ready
.show:  movea.l deep_shown(pc),a0
        move.l  DEEP_SCREEN(a0),d0
        lsr.l   #8,d0
        move.b  d0,video_base_low.w
        lsr.w   #8,d0
        move.b  d0,video_base_high.w
        movea.l DEEP_PALETTE(a0),a1
        movem.l (a1),d0-d7
        movea.l DEEP_LIST(a0),a1
        swap    d0
        move.w  (a1),d0
        swap    d0
        movem.l d0-d7,palette.w
        movem.l (sp)+,d0-d7/a0-a6
        stop    #$2300                  ; so that deep_vbl finds the CPU asleep
        rte

deep_shown:     ds.l    1               ; the view that is seen
deep_hidden:    ds.l    1               ; and the other one
deep_words:     ds.l    1               ; the streams of what is still packed
deep_bytes:     ds.l    1
deep_list:      ds.l    1               ; the last list of colours,
deep_level:     ds.w    1               ; and what is in it, from DEEP_MURK
deep_begins:    ds.w    1               ; whether lake_raster is the last one of the lake
deep_ready:     ds.w    1               ; whether there is a picture that has not been taken
deep_there:     ds.w    1               ; whether deep_others is done
deep_picture:   ds.w    1               ; what is seen,
deep_seen_radius: ds.w  1               ; and the radius of its moon
deep_radius:    ds.w    1               ; that of the last moon that is ready, 0 for none
deep_front:     ds.w    1               ; which of the two that is
deep_making:    ds.w    1               ; that of the one that is made, 0 for none
deep_made:      ds.w    1               ; whether it is ready
deep_rows:      ds.w    1               ; lines that are missing
deep_width:     ds.w    1               ; bytes in a line
deep_step:      ds.l    1               ; from one line to the next
deep_line_at:   ds.l    1               ; in the large moon
deep_line_to:   ds.l    1               ; and in this one, two lines less
deep_views:     ds.b    2*DEEP_VIEW_BYTES
