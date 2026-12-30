; Effect: a dive into a pentagram that has another one inside, and so on for ever. When it comes to rest, one is
; left. A cross runs along its lines and leaves others behind, until there are only crosses. Then they come in
; curves, up to 666, and a counter that does not stop there. In the end flames go along the same curves and burn them, until one
; flame is left.
;
; Every second pentagram has the other colour, so the picture is the same again as soon as each one is as big as the next
; one was, with the colours of the two kinds in each other's place. So 24 pictures are enough. A screen has room for two, in
; planes 0 and 1 and in planes 2 and 3, and the palette chooses. The zoom begins slowly, a new picture every 4 frames,
; and that is how fast they are drawn: legion_draw does a part of one in each frame. After that a frame of the zoom is an
; address and 16 colours.
;
; The crosses are the trick with the screens that are shown in turn. There are 8. Each frame puts one more cross on
; each curve, on the screen of that frame, and nothing is ever moved or taken away: a cross that is seen a little further on in each
; frame is really 8 different ones.
;
; Everything follows the tune, not the frames of the effect, and all numbers are those of tools/graphics/legion.ts.
;
; Parameter: none
; Memory:   LEGION_MEMORY: 12 screens, room for a picture, variables. While the crosses fly 8 of the screens
; Screen:   320 x 200, borders closed
; Interrupt: vbl_handler
; PSG:      not used; follows music_beat and the place in the tune
; Per frame: see legion_frame
; Can be ended at any frame.
        include "legion.i"

LEGION_SCREENS  equ     LEGION_PICTURES/2
LEGION_TURNING  equ     8               ; screens for the crosses, a power of two
LEGION_ROOM     equ     LEGION_SCREENS*SCREEN_BYTES ; one picture: planes 0 and 1 of 16 pixels in a long, column by column
LEGION_ROOM_BYTES equ   SCREEN_BYTES/2
LEGION_PALETTE  equ     LEGION_ROOM+LEGION_ROOM_BYTES ; 16 words
LEGION_SLOPES   equ     LEGION_PALETTE+32 ; 10 longs of the lines and 10 of the axes: the 5 twice
LEGION_RECORD   equ     LEGION_ZOOM/LEGION_PICTURES
LEGION_KEPT     equ     LEGION_SLOPES+80 ; the last two records of what was unpacked
LEGION_MEMORY   equ     LEGION_KEPT+2*LEGION_RECORD

; A record: 5 slopes of the lines, 5 of the axes, longs, and 5 points each of 7 pentagrams, words in eighths of a pixel.
LEGION_STARS    equ     40
LEGION_STAR     equ     20

; Behind the 8 screens, when the zoom is over:
LEGION_PLACES   equ     LEGION_TURNING*SCREEN_BYTES ; where the crosses of the pentagram are, x and y, bytes
LEGION_NUMBERS  equ     LEGION_PLACES+LEGION_CHAIN  ; the counter, longs
LEGION_GLYPHS   equ     LEGION_NUMBERS+LEGION_COUNTS
LEGION_SHIFTED  equ     LEGION_PLACES+8192      ; the crosses
LEGION_LINE     equ     16              ; for each line of a cross mask and planes 0 and 1, for 16 pixels and the next 16
LEGION_CROSS    equ     12*LEGION_LINE  ; one place out of 16 for its first pixel
LEGION_KIND     equ     16*LEGION_CROSS
LEGION_SPARKS   equ     LEGION_SHIFTED+2*LEGION_KIND ; the flames that burn them, planes 2 and 3 of 16 pixels and the next 16
LEGION_SPARK    equ     12*8            ; one place out of 16
LEGION_STORE    equ     LEGION_SPARKS+2*16*LEGION_SPARK ; where the crosses of the curves are, 4 bytes each
LEGION_STORED   equ     LEGION_CURVE*LEGION_HEADS*4 ; for one curve
        ifgt    LEGION_STORE+LEGION_CURVES*LEGION_STORED-LEGION_MEMORY
        fail    "no room for where the crosses are"
        endc
        ifgt    LEGION_CHAIN+LEGION_COUNTS+LEGION_DIGITS-8192
        fail    "no room for the numbers of the counter"
        endc

LEGION_WIDTH    equ     320
LEGION_HEIGHT   equ     200
LEGION_COLUMN   equ     4*LEGION_HEIGHT ; in the room for a picture
LEGION_ROWS     equ     40              ; how many lines are unrolled, a fifth

effect_legion:
        dc.l    legion_init
        dc.l    legion_frame
        dc.l    legion_nothing
        dc.l    vbl_handler
        dc.l    LEGION_MEMORY
        dc.l    LEGION_MEMORY

; legion_init: unpack the points, and draw the first pictures.
;
; In:       a5.l  its memory, cleared
; Out:      a0, a1  as the contract says
; Changes:  all other registers but a7
; Stack:    36 bytes beyond the return address
; Memory:   its own, the variables of this file
legion_init:
; Where the last screen will be is room for the points until then.
        lea     legion_zoom_words,a0
        movea.l a5,a1
        adda.l  #(LEGION_SCREENS-1)*SCREEN_BYTES,a1
        lea     legion_zoom_bytes,a2
        bsr.w   unpack
        lea     legion_zoom_sums(pc),a0
        bsr.w   unpack_sums
        movea.l a5,a0
        adda.l  #(LEGION_SCREENS-1)*SCREEN_BYTES+LEGION_ZOOM-2*LEGION_RECORD,a0
        movea.l a5,a1
        adda.l  #LEGION_KEPT,a1
        move.w  #2*LEGION_RECORD/4-1,d0
.keep:  move.l  (a0)+,(a1)+
        dbra    d0,.keep

        clr.w   legion_drawn
        moveq   #4*LEGION_AHEAD-1,d7
.ahead: movem.l d7/a5,-(sp)
        bsr.s   legion_draw
        movem.l (sp)+,d7/a5
        dbra    d7,.ahead

        bsr.w   legion_time
        move.w  d0,legion_shown
        bsr.w   legion_place            ; a0
        movea.l a5,a1
        adda.l  #LEGION_PALETTE,a1      ; black as yet
legion_nothing:
        rts

legion_zoom_sums:
        dc.l    effect_memory+(LEGION_SCREENS-1)*SCREEN_BYTES+LEGION_ZOOM-2*LEGION_ZOOM_SUMS-LEGION_RECORD
        dc.w    LEGION_ZOOM_SUMS,LEGION_RECORD
        dc.l    0

; legion_draw: the next part of a picture. There are 4 to each, none of which takes a whole frame, and then 4 more for the
; pentagram that is left at the end, which stays where it is drawn.
;
; In:       a5.l  the effect's memory
; Changes:  all registers but a7
; Stack:    24 bytes beyond the return address
; Interrupts: safe with them on
; Cycles:   measured in Hatari, on average: 110,200, 101,700 (at most 121,600 of what was measured), 117,200, 117,400
legion_draw:
        lea     legion_drawn(pc),a0
        move.w  (a0),d7                 ; d7.w  parts that are done
        cmpi.w  #4*LEGION_PICTURES+4,d7
        beq.w   legion_nothing
        addq.w  #1,(a0)
        move.w  d7,d6
        lsr.w   #2,d6                   ; d6.w  the picture
; Its points. The last two are in the way of the last screen.
        movea.l a5,a6
        move.w  d6,d0
        cmpi.w  #LEGION_PICTURES,d0
        bcs.s   .one
        subq.w  #1,d0
.one:   cmpi.w  #LEGION_PICTURES-2,d0
        bcs.s   .there
        subi.w  #LEGION_PICTURES-2,d0
        adda.l  #LEGION_KEPT-(LEGION_SCREENS-1)*SCREEN_BYTES,a6
.there: adda.l  #(LEGION_SCREENS-1)*SCREEN_BYTES,a6
        mulu.w  #LEGION_RECORD,d0
        adda.w  d0,a6
; And where it will be seen.
        move.w  d6,d0
        lsr.w   #1,d0
        mulu.w  #SCREEN_BYTES,d0
        lea     (a5,d0.l),a1
        btst    #0,d6
        beq.s   .low
        addq.l  #4,a1
.low:   andi.w  #3,d7
        cmpi.w  #LEGION_PICTURES,d6
        beq.s   .left

        subq.w  #1,d7
        bpl.s   .second
        move.l  a5,-(sp)
        bsr.w   legion_wipe
        movea.l (sp)+,a5
        moveq   #0,d0                   ; the first pentagram
        moveq   #1,d1
        bra.w   legion_picture
.second: bne.s  .third
        moveq   #1,d0
        moveq   #2,d1
        bra.w   legion_picture
.third: subq.w  #1,d7
        bne.s   .last
        moveq   #2,d0
        moveq   #LEGION_LEVELS,d1
        bra.w   legion_picture
.last:  adda.l  #LEGION_ROOM,a5
        bra.w   legion_fill

.left:  subq.w  #1,d7
        bmi.w   legion_wipe
        beq.w   .outline
        adda.l  #LEGION_ROOM,a5
        subq.w  #1,d7
        beq.s   .half
        adda.w  #LEGION_WIDTH/32*LEGION_COLUMN,a5
.half:  moveq   #LEGION_WIDTH/32-1,d3
.column: moveq  #0,d0
        moveq   #LEGION_HEIGHT/LEGION_ROWS-1,d2
.rows:  rept    LEGION_ROWS
        move.l  (a5),d1
        eor.l   d1,d0
        move.l  d0,(a5)+
        endr
        dbra    d2,.rows
        dbra    d3,.column
        rts
.outline:
        moveq   #1,d0
        moveq   #2,d1
        bra.s   legion_picture

legion_drawn:   ds.w    1

; legion_picture: the outlines of a picture: in every column one pixel of each line, from which on the colour is another one.
;
; In:       a5.l  the effect's memory, in which the room for a picture is empty; a6 = the record;
;           d0.w  the first pentagram and d1.w the one behind the last
; Changes:  all registers
; Stack:    12 bytes beyond the return address
; Interrupts: safe
legion_picture:
; Each pentagram is turned a tenth of a turn against the next. So their lines have the same 5 directions, and
; begin with another one of them.
        movea.l a5,a4
        adda.l  #LEGION_SLOPES,a4
        movem.l (a6),d2-d6
        movem.l d2-d6,(a4)
        movem.l d2-d6,20(a4)
        movem.l 20(a6),d2-d6
        movem.l d2-d6,40(a4)
        movem.l d2-d6,60(a4)
        adda.l  #LEGION_ROOM,a5
        lea     LEGION_STARS(a6),a6
        move.w  d0,d2
        mulu.w  #LEGION_STAR,d2
        adda.w  d2,a6
.star:  move.w  d0,legion_level
        move.l  a4,-(sp)
        move.w  d1,-(sp)
        lea     legion_kinds(pc),a0
        btst    #0,d0
        beq.s   .odd
        lea     3*4(a0),a0
.odd:   lea     legion_light(pc),a1
        move.l  (a0)+,(a1)+
        move.l  (a0)+,(a1)+
        move.l  (a0)+,(a1)+
        move.b  legion_turns(pc,d0.w),d2
        ext.w   d2
        adda.w  d2,a4
        bsr.s   legion_star
        lea     LEGION_STAR(a6),a6
        move.w  (sp)+,d1
        movea.l (sp)+,a4
        move.w  legion_level(pc),d0
        addq.w  #1,d0
        cmp.w   d1,d0
        bne.s   .star
        rts

; The direction with which each of the 6 begins, times 4.
legion_turns:
        dc.b    3*4,0*4,2*4,4*4,1*4,3*4
; The planes in which a line changes something, for its first pixel out of 16: the light side, the dark side, and
; the line between them.
legion_kinds:
        dc.l    $80008000,$00008000,$80000000
        dc.l    $80000000,$00008000,$80008000
legion_light:   ds.l    1
legion_dark:    ds.l    1
legion_axis:    ds.l    1
legion_level:   ds.w    1

; legion_star: the lines of a pentagram. Each goes from a tip to the next but one, past the corners at which the next one
; inside has its tips. Between those it is the end of another tip, half of which is light. The fifth
; part of the star is that line, and the one from that tip to it.
;
; In:       a4 = the slopes; a5 = the room for the picture; a6 = its points, and behind them those of the next one
; Changes:  d0-d7, a0-a3
; Stack:    4 bytes beyond the return address
legion_star:
tip     set     0
        rept    5
next    set     tip+1
        ifeq    tip-4
next    set     0
        endc
to      set     next+1
        ifeq    next-4
to      set     0
        endc
        lea     4*tip(a6),a2
        move.l  4*tip(a4),d2
        move.w  (a2),d0
        move.w  LEGION_STAR+4*next(a6),d1
        move.l  legion_light(pc),d6
        bsr.w   legion_line
        move.w  LEGION_STAR+4*next(a6),d0
        move.w  (a2),d1
        add.w   4*to(a6),d1
        asr.w   #1,d1
        move.l  legion_dark(pc),d6
        bsr.w   legion_line
        move.w  (a2),d0
        add.w   4*to(a6),d0
        asr.w   #1,d0
        move.w  LEGION_STAR+4*to(a6),d1
        move.l  legion_light(pc),d6
        bsr.w   legion_line
        move.w  LEGION_STAR+4*to(a6),d0
        move.w  4*to(a6),d1
        move.l  legion_dark(pc),d6
        bsr.w   legion_line
        move.w  (a2),d1
        add.w   4*to(a6),d1
        asr.w   #1,d1
        lea     4*next(a6),a2
        move.l  40+4*(tip+1)(a4),d2
        move.w  (a2),d0
        move.l  legion_axis(pc),d6
        bsr.w   legion_line
tip     set     tip+1
        endr
        rts

; legion_line: a part of a line, one pixel in each column.
;
; In:       d0.w, d1.w  its ends, in eighths of a pixel, in any order; a2 = a point of the line; d2.l  its slope, in 65536ths;
;           d6.l  the planes, for the first of 16 pixels; a5 = the room for the picture; legion_level
; Changes:  d0-d1, d3-d5, d7, a0-a1, a3
; Stack:    none beyond the return address
legion_line:
        addq.w  #7,d0                   ; the first column behind each end
        asr.w   #3,d0
        addq.w  #7,d1
        asr.w   #3,d1
        cmp.w   d0,d1
        beq.s   .none
        bgt.s   .order
        exg     d0,d1
.order: tst.w   d0
        bpl.s   .left
        moveq   #0,d0
.left:  cmpi.w  #LEGION_WIDTH,d1
        ble.s   .right
        move.w  #LEGION_WIDTH,d1
.right: sub.w   d0,d1                   ; d1.w  columns
        bgt.s   .some
.none:  rts
.some:  move.w  d0,d7                   ; d7.w  the first one
; Where the line is there: the point's y, and the slope times the way from it, in 65536ths. All of it in 32 bits.
        lsl.w   #3,d0
        sub.w   (a2),d0
        move.w  d2,d3
        mulu.w  d0,d3
        move.l  d2,d4
        swap    d4
        mulu.w  d0,d4
        tst.w   d0
        bpl.s   .behind
        sub.w   d2,d4
.behind:
        swap    d4
        clr.w   d4
        add.l   d4,d3
        asr.l   #3,d3
        move.w  2(a2),d4
        swap    d4
        clr.w   d4
        asr.l   #3,d4
        add.l   d4,d3
        addi.l  #$ffff,d3               ; d3.l  the first line below, in its upper half

        move.w  d7,d4
        lsr.w   #4,d4
        mulu.w  #LEGION_COLUMN,d4
        lea     (a5,d4.l),a0            ; its 16 columns
        moveq   #15,d4
        and.w   d4,d7
        moveq   #16,d5
        sub.w   d7,d5                   ; d5.w  columns until the next 16
        move.l  d6,d0
        lsr.l   d7,d0                   ; d0.l  the pixel
        cmpi.w  #2,legion_level         ; from the third one on all of it is on the screen
        bcs.w   .big
.inside:
        move.l  d3,d4
        swap    d4
        add.w   d4,d4
        add.w   d4,d4
        adda.w  d4,a0
        move.l  d2,d4
        swap    d4
        add.w   d4,d4
        add.w   d4,d4
        movea.w d4,a3                   ; a3 = whole lines per column, and the rest is d2.w
; Most lines change one plane. That is done with words, 12 cycles faster for each pixel.
        tst.w   d6
        beq.s   .upper
        tst.l   d6
        bmi.w   .both
        addq.l  #2,a0                   ; plane 1
        bra.s   .words
.upper: swap    d0
        bra.s   .words
.unrolled:                              ; for 16 pixels, 15, and so on
pixel   set     0
        rept    17
        dc.w    pixel*12
pixel   set     pixel+1
        endr
.words: sub.w   d5,d1
        bcc.s   .many
        add.w   d1,d5                   ; the last ones
        moveq   #0,d1
.many:  neg.w   d5
        add.w   d5,d5
        move.w  .unrolled+32(pc,d5.w),d5
        jmp     .pixels(pc,d5.w)
.pixels:
        rept    16
        eor.w   d0,(a0)
        lsr.w   #1,d0
        add.w   d2,d3
        bcc.s   *+4
        addq.l  #4,a0
        adda.l  a3,a0
        endr
        lea     LEGION_COLUMN(a0),a0
        move.w  #$8000,d0
        moveq   #16,d5
        tst.w   d1
        bne.w   .words
.done:  rts

.both:  sub.w   d5,d1
        bcc.s   .full
        add.w   d1,d5
        moveq   #0,d1
.full:  subq.w  #1,d5
.pixel: eor.l   d0,(a0)
        lsr.l   #1,d0
        add.w   d2,d3
        bcc.s   .same
        addq.l  #4,a0
.same:  adda.l  a3,a0
        dbra    d5,.pixel
        lea     LEGION_COLUMN(a0),a0
        move.l  d6,d0
        moveq   #16,d5
        tst.w   d1
        bne.s   .both
        rts

; The big ones: a line above the screen changes all of it, and one below nothing.
.big:   move.w  d1,d4                   ; where it ends, or a column further on
        mulu.w  d2,d4
        move.l  d2,d7
        swap    d7
        mulu.w  d1,d7
        swap    d7
        clr.w   d7
        add.l   d7,d4
        add.l   d3,d4
        swap    d4
        swap    d3
        cmpi.w  #LEGION_HEIGHT,d3
        bcs.s   .begins
        bge.s   .under
        tst.w   d4
        bmi.s   .over                   ; all of it is above
        bra.s   .slowly
.under: cmpi.w  #LEGION_HEIGHT,d4
        blt.s   .slowly
        rts                             ; all of it is below
.begins: cmpi.w #LEGION_HEIGHT,d4
        bcc.s   .slowly
        swap    d3
        bra.w   .inside

.slowly:
        swap    d3
.part:  sub.w   d5,d1
        bcc.s   .more
        add.w   d1,d5
        moveq   #0,d1
.more:  subq.w  #1,d5
.each:  swap    d3
        move.w  d3,d4
        bpl.s   .below
        moveq   #0,d4
.below: cmpi.w  #LEGION_HEIGHT,d4
        bcc.s   .off
        add.w   d4,d4
        add.w   d4,d4
        eor.l   d0,(a0,d4.w)
        swap    d3
        add.l   d2,d3
        lsr.l   #1,d0
        dbra    d5,.each
.next:  lea     LEGION_COLUMN(a0),a0
        move.l  d6,d0
        moveq   #16,d5
        tst.w   d1
        bne.s   .part
        rts
.off:   tst.l   d2
        bpl.s   .gone                   ; it goes down, and does not come back
        swap    d3
        add.l   d2,d3
        lsr.l   #1,d0
        dbra    d5,.each
        bra.s   .next
.gone:  rts

; The first line of the screen changes in all columns, 16 at a time.
.over:  moveq   #0,d3                   ; d3.l  the planes, for all pixels
        tst.w   d6
        beq.s   .one
        not.w   d3
.one:   tst.l   d6
        bpl.s   .edges
        swap    d3
        not.w   d3
        swap    d3
.edges: moveq   #16,d4
        sub.w   d5,d4                   ; pixels in front of it
        moveq   #-1,d0
        lsr.w   d4,d0
        move.w  d0,d4
        swap    d0
        move.w  d4,d0
.strip: sub.w   d5,d1
        bcc.s   .whole
        neg.w   d1                      ; pixels behind it
        moveq   #-1,d4
        lsl.w   d1,d4
        move.w  d4,d7
        swap    d4
        move.w  d7,d4
        and.l   d4,d0
        moveq   #0,d1
.whole: and.l   d3,d0
        eor.l   d0,(a0)
        lea     LEGION_COLUMN(a0),a0
        moveq   #-1,d0
        moveq   #16,d5
        tst.w   d1
        bne.s   .strip
        rts

; legion_fill: from the outlines to a picture on a screen.
;
; In:       a5.l  the room for a picture; a1.l  where: planes 0 and 1, or 2 and 3, of a screen
; Changes:  d0-d3, a1-a2, a5
; Stack:    none beyond the return address
; Interrupts: safe
legion_fill:
        moveq   #LEGION_WIDTH/16-1,d3
.column: moveq  #0,d0
        movea.l a1,a2
        moveq   #LEGION_HEIGHT/LEGION_ROWS-1,d2
.rows:
row     set     0
        rept    LEGION_ROWS
        move.l  (a5)+,d1
        eor.l   d1,d0
        move.l  d0,row(a2)
row     set     row+SCREEN_LINE
        endr
        lea     LEGION_ROWS*SCREEN_LINE(a2),a2
        dbra    d2,.rows
        addq.l  #8,a1
        dbra    d3,.column
        rts

; legion_wipe: empty the room for a picture.
;
; In:       a5.l  the effect's memory
; Changes:  d0-d7, a0-a3
; Stack:    none beyond the return address
; Interrupts: safe
legion_wipe:
        movea.l a5,a0
        adda.l  #LEGION_ROOM+LEGION_ROOM_BYTES,a0
        moveq   #0,d0
        moveq   #0,d1
        moveq   #0,d2
        moveq   #0,d3
        moveq   #0,d4
        moveq   #0,d5
        moveq   #0,d6
        movea.l d0,a1
        movea.l d0,a2
        movea.l d0,a3
        moveq   #LEGION_ROOM_BYTES/400-1,d7
.clear: rept    10
        movem.l d0-d6/a1-a3,-(a0)
        endr
        dbra    d7,.clear
        rts

; legion_time: how far the tune is in this part.
;
; Out:      d0.w  frames, up to the last one
; Changes:  the upper half of d0
; Stack:    4 bytes beyond the return address
; Interrupts: safe
legion_time:
        bsr.w   music_position
        subi.w  #LEGION_BEGINS,d0
        bpl.s   .there
        move.w  #LEGION_FRAMES-1,d0     ; the tune is over, and has begun again
.there: rts

; legion_place: the screen with the picture of the zoom for a frame.
;
; In:       a5.l  the effect's memory; d0.w  the frame
; Out:      a0.l  the screen; d0.w  the picture, bit 0 of which says in which planes it is, and with the colours swapped
;           24 more
; Changes:  d1
; Stack:    none beyond the return address
legion_place:
        lea     legion_way,a0
        moveq   #0,d1
        move.b  (a0,d0.w),d1
; Picture 0 is the last one, then comes 1.
        moveq   #0,d0
        cmpi.w  #LEGION_PICTURES,d1
        bcs.s   .first
        moveq   #LEGION_PICTURES,d0
        sub.w   d0,d1
.first: subq.w  #1,d1
        bpl.s   .in
        moveq   #LEGION_PICTURES-1,d1
.in:    add.w   d1,d0
        lsr.w   #1,d1
        mulu.w  #SCREEN_BYTES,d1
        lea     (a5,d1.l),a0
        rts

; legion_frame
;
; In:       a5.l  its memory; d0.l  frame
; Changes:  all registers but a7
; Stack:    40 bytes beyond the return address
; Memory:   its own; the palette, the video base address
; Interrupts: safe with them on
legion_frame:
        move.w  legion_shown(pc),d0
        bsr.w   legion_light_up         ; the colours for the picture that is about to be displayed
        bsr.s   legion_time
        move.w  d0,legion_shown
        move.w  d0,d7
        cmpi.w  #LEGION_RESTS,d7
        bcc.s   .rest
        bsr.s   legion_place
        bsr.w   screen_address
        bra.w   legion_draw

; One pentagram is left on its point: planes 0 and 1 of the last screen get it alone. Meanwhile the 8 screens are
; made ready, step by step: each step is done within its frame.
.rest:  cmpi.w  #LEGION_TURNS,d7
        bcc.s   .turn
        movea.l a5,a0
        adda.l  #(LEGION_SCREENS-1)*SCREEN_BYTES,a0
        bsr.w   screen_address
        subi.w  #LEGION_RESTS,d7
        beq.w   legion_copy
        subq.w  #1,d7
        cmpi.w  #2*LEGION_TURNING,d7
        bcs.s   .screens
        subi.w  #2*LEGION_TURNING,d7
        beq.w   legion_unpack
        subq.w  #1,d7
        beq.w   legion_unpack_counter
        subq.w  #1,d7
        cmpi.w  #2,d7
        bcs.w   legion_shift
        subq.w  #2,d7
        cmpi.w  #2,d7
        bcs.w   legion_kindle
.nothing: rts
.screens:
        moveq   #0,d0
        lsr.w   #1,d7
        scs     d0                      ; first one half, then the other
        mulu.w  #SCREEN_BYTES,d7
        lea     (a5,d7.l),a0
        tst.b   d0
        beq.w   legion_clear
        addq.l  #4,a0
        bra.w   legion_copy

.turn:  move.w  d7,d6
        andi.w  #LEGION_TURNING-1,d6
        mulu.w  #SCREEN_BYTES,d6
        lea     (a5,d6.l),a0
        move.l  a0,legion_screen        ; what the next frame shows
        bsr.w   screen_address

        cmpi.w  #LEGION_LAYS,d7
        bcs.s   .nothing
        cmpi.w  #LEGION_LAID,d7
        bcs.w   legion_lay
        cmpi.w  #LEGION_DARK,d7
        bcs.s   .nothing
        cmpi.w  #LEGION_SAYS,d7
        bcc.s   .curves
        movea.l legion_screen(pc),a0    ; the pentagram is black by now, and goes
        addq.l  #4,a0
        bra.w   legion_clear
.curves:
        cmpi.w  #LEGION_BURNS,d7
        bcc.w   legion_burn
        lea     legion_curves,a4
        movea.l a5,a6
        adda.l  #LEGION_STORE,a6
.curve: move.w  d7,d0
        sub.w   (a4),d0
        bmi.s   .count                  ; the rest is still to come
        cmpi.w  #LEGION_CURVE,d0
        bcc.s   .over
        movem.l d7/a4-a6,-(sp)
        bsr.w   legion_fly
        movem.l (sp)+,d7/a4-a6
.over:  lea     LEGION_CURVE_BYTES(a4),a4
        lea     LEGION_STORED(a6),a6
        bra.s   .curve
.count: bra.w   legion_count

legion_shown:   ds.w    1               ; the frame whose picture is displayed
legion_screen:  ds.l    1               ; the one that is worked on

; legion_light_up: the colours for a frame.
;
; In:       a5.l  the effect's memory; d0.w  the frame
; Changes:  d0-d3, d7, a0-a3
; Stack:    16 bytes beyond the return address
; Memory:   the palette
; Interrupts: safe with them on
legion_light_up:
        move.w  d0,d7
        lea     legion_colours,a2
        moveq   #0,d3
        move.b  music_beat,d3
        lsr.w   #BEAT_SHIFT-3,d3        ; 8 bytes for each frame since the beat
        andi.w  #7*8,d3
        cmpi.w  #LEGION_RESTS,d7
        bcc.s   .rest
        bsr.w   legion_place
        lea     (a2,d3.w),a2
        cmpi.w  #LEGION_PICTURES,d0
        bcs.s   .kind
        lea     8*8(a2),a2
        subi.w  #LEGION_PICTURES,d0
.kind:  btst    #0,d0
        bne.s   .high
        bsr.w   legion_own_palette
        move.l  (a2)+,d0                ; planes 0 and 1: all four, four times
        move.l  (a2)+,d1
        rept    4
        move.l  d0,(a0)+
        move.l  d1,(a0)+
        endr
        bra.w   .set
.high:  bsr.w   legion_own_palette      ; planes 2 and 3: each colour four times
        rept    4
        move.w  (a2)+,d0
        move.w  d0,d1
        swap    d0
        move.w  d1,d0
        move.l  d0,(a0)+
        move.l  d0,(a0)+
        endr
        bra.w   .set

; Planes 0 and 1 where they have something, and elsewhere the pentagram, that goes out.
.rest:  lea     LEGION_CROSSES(a2),a3
        cmpi.w  #LEGION_SAYS,d7
        bcc.s   .digits
        move.w  d7,d0
        moveq   #LEGION_LAST,d1
        subi.w  #LEGION_DIMS,d0
        cmpi.w  #LEGION_TURNS,d7
        bcc.s   .steps
        lea     7*8(a2),a3
        move.w  d7,d0
        moveq   #LEGION_OTHERS,d1
        subi.w  #LEGION_RESTS,d0
.steps: tst.w   d0
        bpl.s   .since
        moveq   #0,d0
.since: ext.l   d0
        divu.w  d1,d0
        neg.w   d0
        addq.w  #FADE_FULL,d0
        bpl.s   .level
        moveq   #0,d0
.level: lsl.w   #3,d0
        addi.w  #LEGION_DIMMED,d0
        adda.w  d0,a2
        bsr.w   legion_own_palette
        move.w  2(a3),d1
        move.l  4(a3),d2
        rept    4
        move.w  (a2)+,(a0)+
        move.w  d1,(a0)+
        move.l  d2,(a0)+
        endr
        bra.s   .set

; The digits are in front of the crosses.
.digits:
        lea     LEGION_CROSSES+8(a2),a2
        cmpi.w  #LEGION_REACHED,d7
        bcs.s   .dim
        cmpi.w  #4*8,d3
        bcc.s   .dim
        addq.l  #8,a2
.dim:   bsr.w   legion_own_palette
        move.l  (a3)+,(a0)+
        move.l  (a3)+,(a0)+
        addq.l  #2,a2
        rept    3
        move.w  (a2)+,d0
        move.w  d0,d1
        swap    d0
        move.w  d1,d0
        move.l  d0,(a0)+
        move.l  d0,(a0)+
        endr
.set:   movea.l a5,a1
        adda.l  #LEGION_PALETTE,a1
        bra.w   fade_palette

legion_own_palette:                     ; a0 = it
        movea.l a5,a0
        adda.l  #LEGION_PALETTE,a0
        rts

; In legion_colours, in bytes:
LEGION_DIMMED   equ     16*8
LEGION_CROSSES  equ     24*8
LEGION_CURVE_BYTES equ  22              ; for each of legion_curves

; legion_copy: the pentagram that is left, onto a screen.
;
; In:       a5.l  the effect's memory; a0.l  where: planes 0 and 1, or 2 and 3
; Changes:  d2-d3, a0-a2
; Stack:    none beyond the return address
; Interrupts: safe with them on
legion_copy:
        movea.l a5,a1
        adda.l  #LEGION_ROOM,a1
        moveq   #LEGION_WIDTH/16-1,d3
.column: movea.l a0,a2
        moveq   #LEGION_HEIGHT/LEGION_ROWS-1,d2
.rows:
row     set     0
        rept    LEGION_ROWS
        move.l  (a1)+,row(a2)
row     set     row+SCREEN_LINE
        endr
        lea     LEGION_ROWS*SCREEN_LINE(a2),a2
        dbra    d2,.rows
        addq.l  #8,a0
        dbra    d3,.column
        rts

; legion_clear: two planes of a screen.
;
; In:       a0.l  where: planes 0 and 1, or 2 and 3
; Changes:  d0-d1, a0
; Stack:    none beyond the return address
; Interrupts: safe with them on
legion_clear:
        moveq   #0,d0
        move.w  #SCREEN_BYTES/(8*LEGION_ROWS)-1,d1
.next:
place   set     0
        rept    LEGION_ROWS
        move.l  d0,place(a0)
place   set     place+8
        endr
        lea     8*LEGION_ROWS(a0),a0
        dbra    d1,.next
        rts

; legion_unpack: where the crosses on the lines are. legion_unpack_counter: what the counter needs. Both in one frame are too
; much.
;
; In:       a5.l  the effect's memory
; Changes:  d0-d2, a0-a3
; Stack:    4 bytes beyond the return address
; Interrupts: safe with them on
legion_unpack:
        lea     legion_swarm_words,a0
        movea.l a5,a1
        adda.l  #LEGION_PLACES,a1
        lea     legion_swarm_bytes,a2
        bsr.w   unpack
        lea     legion_swarm_sums(pc),a0
        bra.w   unpack_sums

legion_unpack_counter:
        lea     legion_counter_words,a0
        movea.l a5,a1
        adda.l  #LEGION_NUMBERS,a1
        lea     legion_counter_bytes,a2
        bra.w   unpack

legion_swarm_sums:
        dc.l    effect_memory+LEGION_PLACES+LEGION_CHAIN-2*LEGION_CHAIN_SUMS-2
        dc.w    LEGION_CHAIN_SUMS,2
        dc.l    0

; legion_shift: a cross in all 16 places it can have in 16 pixels.
;
; In:       a5.l  the effect's memory; d7.w  which kind, 0 or 1
; Changes:  d0-d7, a0-a2
; Stack:    none beyond the return address
; Interrupts: safe with them on
legion_shift:
        lea     legion_cross,a0
        movea.l a5,a1
        adda.l  #LEGION_SHIFTED,a1
        tst.w   d7
        beq.s   .first
        lea     12*4(a0),a0
        lea     LEGION_KIND(a1),a1
.first: moveq   #0,d6                   ; the place
.place: movea.l a0,a2
        moveq   #12-1,d5
.line:  move.b  (a2)+,d0                ; what is left of the picture, and all around it
        ror.l   #8,d0
        ori.l   #$00ffffff,d0
        ror.l   d6,d0
        moveq   #0,d1
        move.b  (a2)+,d1
        ror.l   #8,d1
        lsr.l   d6,d1
        moveq   #0,d2
        move.b  (a2)+,d2
        ror.l   #8,d2
        lsr.l   d6,d2
        addq.l  #1,a2
        move.w  d0,d3                   ; the next 16 pixels
        swap    d0
        move.w  d0,(a1)+
        move.w  d0,(a1)+
        swap    d1
        move.w  d1,(a1)+
        swap    d2
        move.w  d2,(a1)+
        move.w  d3,(a1)+
        move.w  d3,(a1)+
        swap    d1
        move.w  d1,(a1)+
        swap    d2
        move.w  d2,(a1)+
        dbra    d5,.line
        addq.w  #1,d6
        cmpi.w  #16,d6
        bne.s   .place
        rts

; legion_lay: the next crosses on the lines of the pentagram, 6 in 5 frames, on all 8 screens. The one that is
; displayed comes first, before its first line does.
;
; In:       a5.l  the effect's memory; d7.w  the frame
; Changes:  d0-d7, a0-a4, a6
; Stack:    20 bytes beyond the return address
; Interrupts: safe with them on
legion_lay:
        move.w  d7,d5
        subi.w  #LEGION_LAYS,d5
        mulu.w  #6,d5
        move.l  d5,d6
        divu.w  #5,d5                   ; d5.w  the first cross
        addq.w  #6,d6
        ext.l   d6
        divu.w  #5,d6                   ; d6.w  the one behind the last
        sub.w   d5,d6
        subq.w  #1,d6
        lsl.w   #4,d5                   ; 8 places each, and 2 bytes for one
        movea.l a5,a6
        adda.l  #LEGION_PLACES,a6
        adda.w  d5,a6
        movea.l a5,a3
        adda.l  #LEGION_SHIFTED,a3
        moveq   #LEGION_TURNING-1,d4
        subq.w  #1,d7
.screen:
        and.w   d4,d7                   ; d7.w  the screen
        move.w  d7,d0
        mulu.w  #SCREEN_BYTES,d0
        lea     (a5,d0.l),a4
        add.w   d7,d7
        lea     (a6,d7.w),a2
        lsr.w   #1,d7
        move.w  d6,d5
.cross: moveq   #0,d0
        move.b  (a2),d0
        moveq   #0,d1
        move.b  1(a2),d1
        bsr.w   legion_stamp
        lea     2*LEGION_TURNING(a2),a2
        dbra    d5,.cross
        addq.w  #1,d7
        addi.l  #$10000,d4              ; its upper half counts the screens
        cmpi.l  #LEGION_TURNING*$10000,d4
        bcs.s   .screen
        rts

; legion_find: from the upper left corner of a cross, d0.w and d1.w, to where it is on a screen, d1.w, and how far it is shifted
; there, times LEGION_CROSS, d0.w. Changes d2.
legion_find macro
        mulu.w  #SCREEN_LINE,d1
        move.w  d0,d2
        lsr.w   #4,d2
        lsl.w   #3,d2
        add.w   d2,d1
        moveq   #15,d2
        and.w   d2,d0
        lsl.w   #6,d0
        move.w  d0,d2
        add.w   d0,d0
        add.w   d2,d0
        endm

; legion_fly: one more cross for each part of a curve. It is that of a small circle that goes round on a big one. Where they are
; is kept, for legion_burn. 68,500 cycles, measured in Hatari.
;
; In:       a5.l  the effect's memory; a4 = the curve in legion_curves; a6 = where its places are kept; d0.w  its frame;
;           legion_screen
; Changes:  d0-d7, a0-a6
; Stack:    28 bytes beyond the return address
; Interrupts: safe with them on
legion_fly:
        movea.l a5,a3
        adda.l  #LEGION_SHIFTED,a3
        tst.w   2(a4)
        beq.s   .kind
        lea     LEGION_KIND(a3),a3
.kind:  move.w  d0,d7
        move.l  4(a4),d1
        bsr.w   legion_times
        move.l  d1,d4                   ; d4.l  where the big circle is for the first part
        move.w  d7,d0
        move.l  8(a4),d1
        bsr.w   legion_times
        move.l  d1,d5                   ; d5.l  and the small one
        moveq   #LEGION_CURVE,d0
        move.l  4(a4),d1
        bsr.w   legion_times
        move.l  d1,legion_apart         ; from one part to the next
        moveq   #LEGION_CURVE,d0
        move.l  8(a4),d1
        bsr.w   legion_times
        move.l  d1,legion_apart+4
        mulu.w  #LEGION_HEADS*4,d7
        lea     (a6,d7.w),a5            ; a5 = where the places are kept
        lea     12(a4),a6               ; a6 = the sizes
        movea.l legion_screen(pc),a4
        lea     vectors_sine,a2
        moveq   #LEGION_HEADS-1,d7
.part:  move.l  d4,d0
        swap    d0
        lsr.w   #5,d0
        andi.w  #$7fe,d0                ; 1,024 words to a turn
        move.l  d5,d1
        swap    d1
        lsr.w   #5,d1
        andi.w  #$7fe,d1
        move.w  (a2,d0.w),d2
        muls.w  (a6),d2
        move.w  (a2,d1.w),d3
        muls.w  2(a6),d3
        add.l   d3,d2
        addi.l  #$8000,d2
        swap    d2
        addi.w  #512,d0                 ; a quarter further on
        addi.w  #512,d1
        move.w  (a2,d0.w),d3
        muls.w  4(a6),d3
        move.w  (a2,d1.w),d1
        muls.w  6(a6),d1
        add.l   d3,d1
        addi.l  #$8000,d1
        swap    d1
        addi.w  #LEGION_HEIGHT/2-6,d1
        move.w  #LEGION_WIDTH/2-4,d0
        sub.w   d2,d0
        legion_find
        move.w  d1,(a5)+
        move.w  d0,(a5)+
        bsr.s   legion_put
        add.l   legion_apart(pc),d4
        add.l   legion_apart+4(pc),d5
        dbra    d7,.part
        rts
legion_apart:   ds.l    2

; legion_times: d1.l = d0.w * d1.l, of which only 32 bits are left. Changes d2.
legion_times:
        move.w  d1,d2
        mulu.w  d0,d2
        swap    d1
        mulu.w  d0,d1
        swap    d1
        clr.w   d1
        add.l   d2,d1
        rts

; legion_stamp: a cross.
;
; In:       d0.w, d1.w  its upper left corner; a3 = the crosses of its kind; a4.l  the screen
; Changes:  d0-d2, a0-a1
; Stack:    none beyond the return address
; Interrupts: safe with them on
legion_stamp:
        legion_find
; legion_put: the same, in: d0.w, d1.w  as legion_find leaves them.
legion_put:
        lea     (a4,d1.w),a0
        lea     (a3,d0.w),a1
        cmpi.w  #8*LEGION_CROSS,d0
        bhi.w   .wide
line    set     0
        rept    12
        move.l  line*SCREEN_LINE(a0),d0
        and.l   (a1)+,d0
        or.l    (a1)+,d0
        move.l  d0,line*SCREEN_LINE(a0)
        addq.l  #8,a1
line    set     line+1
        endr
        rts
.wide:
line    set     0
        rept    12
        move.l  line*SCREEN_LINE(a0),d0
        and.l   (a1)+,d0
        or.l    (a1)+,d0
        move.l  d0,line*SCREEN_LINE(a0)
        move.l  line*SCREEN_LINE+8(a0),d0
        and.l   (a1)+,d0
        or.l    (a1)+,d0
        move.l  d0,line*SCREEN_LINE+8(a0)
line    set     line+1
        endr
        rts

; legion_burn: flames along the curves, where the crosses have come. In each frame every flame is one place further on. What was
; drawn 8 frames ago on this screen goes, and the cross with it. 71,000 cycles in a frame in which two curves burn, 28,000 for the last flame, measured in Hatari.
;
; In:       a5.l  the effect's memory; d7.w  the frame; legion_screen
; Changes:  d0-d7, a0-a4, a6
; Stack:    8 bytes beyond the return address
; Interrupts: safe with them on
LEGION_STRIP    equ     (LEGION_HEIGHT-LEGION_HIGH)/2*SCREEN_LINE+6*8+4 ; planes 2 and 3 of the longest number
legion_burn:
        movea.l legion_screen(pc),a4
; The counter gets shorter.
        lea     LEGION_STRIP(a4),a0
        moveq   #0,d0
        moveq   #LEGION_HIGH-1,d1
.strip:
group   set     0
        rept    8
        move.l  d0,group(a0)
group   set     group+8
        endr
        lea     SCREEN_LINE(a0),a0
        dbra    d1,.strip

        moveq   #LEGION_TURNING,d5
        lea     legion_wash(pc),a6
        bsr.w   legion_along
; The last one has gone along the pentagram, 16 places in each frame, and takes 16 crosses from this screen.
        move.w  d7,d6
        subi.w  #LEGION_RUNS,d6
        bmi.s   .embers
        move.w  d6,d0
        subq.w  #LEGION_TURNING,d0
        bmi.s   .chain
        bsr.w   legion_run
        bsr.w   legion_wash
.chain: move.w  d6,d5
        subq.w  #LEGION_TURNING,d5
        add.w   d5,d5                   ; d5.w  the first cross
        moveq   #2*LEGION_TURNING-1,d4
.cross: cmpi.w  #LEGION_CHAINED,d5
        bcc.s   .none                   ; or it is before the first one
        moveq   #LEGION_TURNING-1,d1
        and.w   d7,d1
        move.w  d5,d0
        lsl.w   #3,d0
        add.w   d1,d0
        bsr.w   legion_placed
        bsr.w   legion_wash
.none:  addq.w  #1,d5
        dbra    d4,.cross

.embers:
        movea.l a5,a3
        adda.l  #LEGION_SPARKS,a3
        btst    #2,d7
        beq.s   .shape
        lea     16*LEGION_SPARK(a3),a3
.shape: moveq   #0,d5
        lea     legion_spark(pc),a6
        bsr.s   legion_along
        move.w  d7,d0
        subi.w  #LEGION_RUNS,d0
        bmi.s   .counts
        bsr.s   legion_run
        bsr.w   legion_spark
.counts:
        cmpi.w  #LEGION_ALONE,d7
        bcs.w   legion_count
        rts

; legion_along: do something with all flames on the curves.
;
; In:       a5.l  the effect's memory; a4.l  the screen; a6 = the routine, which gets d0 and d1 as from legion_find;
;           d7.w  the frame; d5.w  how many frames ago
; Changes:  d0-d4, d6, a0-a2, and what the routine changes
; Stack:    4 bytes beyond the return address
legion_along:
        moveq   #0,d6                   ; d6.w  22 for each curve
        move.l  a5,d3
        addi.l  #LEGION_STORE,d3        ; d3.l  where its places are
.curve: lea     legion_curves+LEGION_CURVE_BYTES-2,a2
        move.w  d7,d4
        sub.w   (a2,d6.w),d4
        sub.w   d5,d4
        cmpi.w  #LEGION_CURVE,d4
        bcc.s   .next                   ; not yet, or not any more
        mulu.w  #LEGION_HEADS*4,d4
        movea.l d3,a2
        adda.w  d4,a2
        moveq   #LEGION_HEADS-1,d4
.part:  move.w  (a2)+,d1
        move.w  (a2)+,d0
        jsr     (a6)
        dbra    d4,.part
.next:  addi.l  #LEGION_STORED,d3
        addi.w  #LEGION_CURVE_BYTES,d6
        cmpi.w  #LEGION_CURVES*LEGION_CURVE_BYTES,d6
        bne.s   .curve
        rts

; legion_run: where the flame on the pentagram is. In: d0.w  its frame. Out: as legion_find. Changes d2, a0.
; legion_placed: the same for a place, d0.w.
legion_run:
        lsl.w   #4,d0
        cmpi.w  #LEGION_CHAINED*LEGION_TURNING,d0
        bcs.s   legion_placed
        move.w  #LEGION_CHAINED*LEGION_TURNING-1,d0
legion_placed:
        add.w   d0,d0
        movea.l a5,a0
        adda.l  #LEGION_PLACES,a0
        adda.w  d0,a0
        moveq   #0,d0
        move.b  (a0)+,d0
        moveq   #0,d1
        move.b  (a0),d1
        legion_find
        rts

; legion_wash: take away all that is where a cross is, or was.
;
; In:       d0.w, d1.w  as legion_find leaves them; a4.l  the screen
; Changes:  d0-d2, a0-a1
; Stack:    none beyond the return address
legion_wash:
        lea     (a4,d1.w),a0
        lsr.w   #4,d0                   ; 12 bytes for each place
        lea     legion_holes(pc),a1
        adda.w  d0,a1
        cmpi.w  #8*LEGION_CROSS/16,d0
        bhi.s   .wide
        move.l  (a1),d0
line    set     0
        rept    12
        and.l   d0,line*SCREEN_LINE(a0)
        and.l   d0,line*SCREEN_LINE+4(a0)
line    set     line+1
        endr
        rts
.wide:  move.l  (a1)+,d0
        move.l  (a1),d1
line    set     0
        rept    12
        and.l   d0,line*SCREEN_LINE(a0)
        and.l   d0,line*SCREEN_LINE+4(a0)
        and.l   d1,line*SCREEN_LINE+8(a0)
        and.l   d1,line*SCREEN_LINE+12(a0)
line    set     line+1
        endr
        rts
; What is left of 16 pixels, for two planes, and of the next 16.
legion_holes:
place   set     0
        rept    16
hole    set     $ff<<(24-place)          ; not $ff000000>>place: that keeps the sign
        dc.w    ~(hole>>16)&$ffff,~(hole>>16)&$ffff
        dc.w    ~hole&$ffff,~hole&$ffff
        dc.l    0
place   set     place+1
        endr

; legion_spark: a flame, in planes 2 and 3.
;
; In:       d0.w, d1.w  as legion_find leaves them; a3 = its picture in 16 places; a4.l  the screen
; Changes:  d0, a0-a1
; Stack:    none beyond the return address
legion_spark:
        lea     4(a4,d1.w),a0
        lsr.w   #1,d0
        lea     (a3,d0.w),a1
        cmpi.w  #8*LEGION_SPARK,d0
        bhi.s   .wide
line    set     0
        rept    12
        move.l  (a1)+,d0
        or.l    d0,line*SCREEN_LINE(a0)
        addq.l  #4,a1
line    set     line+1
        endr
        rts
.wide:
line    set     0
        rept    12
        move.l  (a1)+,d0
        or.l    d0,line*SCREEN_LINE(a0)
        move.l  (a1)+,d0
        or.l    d0,line*SCREEN_LINE+8(a0)
line    set     line+1
        endr
        rts

; legion_kindle: a flame in all 16 places. 33,000 cycles, measured in Hatari. One of the two in a frame.
;
; In:       a5.l  the effect's memory; d7.w  which one, 0 or 1
; Changes:  d0-d1, d5-d7, a0-a2
; Stack:    none beyond the return address
; Interrupts: safe with them on
legion_kindle:
        lea     legion_embers,a0
        movea.l a5,a1
        adda.l  #LEGION_SPARKS,a1
        tst.w   d7
        beq.s   .first
        lea     2*12(a0),a0
        lea     16*LEGION_SPARK(a1),a1
.first: moveq   #0,d6
.place: movea.l a0,a2
        moveq   #12-1,d5
.line:  move.w  (a2)+,d0                ; a byte for each plane
        move.w  d0,d1
        andi.w  #$ff00,d0
        swap    d0
        clr.w   d0
        lsr.l   d6,d0
        lsl.w   #8,d1
        swap    d1
        clr.w   d1
        lsr.l   d6,d1
        swap    d0
        move.w  d0,(a1)+
        swap    d1
        move.w  d1,(a1)+
        swap    d0
        move.w  d0,(a1)+
        swap    d1
        move.w  d1,(a1)+
        dbra    d5,.line
        addq.w  #1,d6
        cmpi.w  #16,d6
        bne.s   .place
        rts

; legion_count: the counter in the middle of the screen, in planes 2 and 3. It covers the last one, unless it gets shorter:
; legion_burn takes that away.
;
; In:       a5.l  the effect's memory; d7.w  the frame; legion_screen
; Changes:  d0-d7, a0-a3
; Stack:    4 bytes beyond the return address
; Interrupts: safe with them on
LEGION_COLUMNS  equ     2*LEGION_HIGH   ; bytes of 8 pixels of a digit
legion_count:
        subi.w  #LEGION_SAYS,d7
        add.w   d7,d7
        add.w   d7,d7
        movea.l a5,a3
        adda.l  #LEGION_NUMBERS,a3
        move.l  (a3,d7.w),d6
        movea.l a5,a3
        adda.l  #LEGION_GLYPHS,a3
        moveq   #8,d5                   ; d5.w  digits
.zero:  rol.l   #4,d6
        subq.w  #1,d5
        moveq   #15,d0
        and.w   d6,d0
        beq.s   .zero
        ror.l   #4,d6
        addq.w  #1,d5
; Two columns for each, and one for each comma.
        move.w  d5,d4
        add.w   d4,d4
        cmpi.w  #4,d5
        bcs.s   .wide
        addq.w  #1,d4
        cmpi.w  #7,d5
        bcs.s   .wide
        addq.w  #1,d4
.wide:  lsr.w   #1,d4
        neg.w   d4
        addi.w  #LEGION_WIDTH/16,d4     ; d4.w  the first column
        movea.l legion_screen(pc),a0
        lea     (LEGION_HEIGHT-LEGION_HIGH)/2*SCREEN_LINE+4(a0),a0
        move.w  d4,d0
        lsr.w   #1,d0
        lsl.w   #3,d0
        adda.w  d0,a0
        andi.w  #1,d4
        adda.w  d4,a0
.digit: rol.l   #4,d6
        moveq   #15,d0
        and.w   d6,d0
        mulu.w  #2*LEGION_COLUMNS,d0
        lea     (a3,d0.w),a1
        bsr.s   legion_column
        bsr.s   legion_column
        subq.w  #1,d5
        beq.s   .done
        cmpi.w  #3,d5
        beq.s   .comma
        cmpi.w  #6,d5
        bne.s   .digit
.comma: lea     10*2*LEGION_COLUMNS(a3),a1
        bsr.s   legion_column
        bra.s   .digit
.done:  rts

; legion_column: 8 pixels of a digit, one below the other.
;
; In:       a0.l  the byte in plane 2; a1 = what comes there; d4.w  1 if it is the second one of a word, else 0
; Out:      all for the next one
; Changes:  nothing else
legion_column:
line    set     0
        rept    LEGION_HIGH
        move.b  (a1)+,line*SCREEN_LINE(a0)
        move.b  (a1)+,line*SCREEN_LINE+2(a0)
line    set     line+1
        endr
        addq.l  #1,a0
        eori.w  #1,d4
        bne.s   .same
        addq.l  #6,a0
.same:  rts
