; Effect: 2,048 stars that fly towards us over the whole monitor, all four borders open,
; 50 pictures a second, and in front of them the credits, page by page.
;
; Every star follows one of 256 ways from the middle to the edge, which takes it 128
; frames. On each way there are 8 stars, 16 steps apart. So after 16 frames every star is
; where the one before it was, and there are only 16 different pictures. stars_init makes
; a list for each: which word of the screen every star is in, and which bit of that.
;
; Opening the side borders takes three switches in every line, each at its own cycle. In
; between them stars_vbl goes through the lists. In 108 lines it removes the stars of two
; frames ago, 19 in each, and in 158 lines it draws the new ones, 13 in each. The lists
; have the numbers in the order in which movem.w wants them.
;
; When the credits are over, a cross grows from the middle, upside down. Nothing draws it.
; The stars behind it go, and others fly off its edge. stars_change does that: in every
; frame it changes the lists of the picture that is drawn next, as tools/graphics/cross.ts
; has worked out.
;
; Parameter: not used
; Memory:   STARS_MEMORY: two screens, the lists, the colours, where in the lists each star is
; Screen:   all borders open, 230 bytes per line after the first. Stars in planes 0 and 1,
;           letters in 2 and 3
; Interrupt: stars_vbl, which takes the CPU until the last line is drawn
; PSG:      not used
; Per frame: next to nothing outside the interrupt
; Can be ended at any frame.
        include "stars.i"               ; generated: where the parts of what is unpacked last are

STARS_WAYS      equ     256
STARS_STEPS     equ     128
STARS_ON_WAY    equ     8
STARS_PICTURES  equ     STARS_STEPS/STARS_ON_WAY
STARS           equ     STARS_WAYS*STARS_ON_WAY
STARS_ERASED    equ     19              ; in a line
STARS_DRAWN     equ     13
STARS_ERASING   equ     (STARS+STARS_ERASED-1)/STARS_ERASED ; lines
STARS_DRAWING   equ     (STARS+STARS_DRAWN-1)/STARS_DRAWN
STARS_ABOVE     equ     LAST_LINE-FIRST_LINE-1-STARS_ERASING-1 ; that draw before line 262

STARS_LINE      equ     230
STARS_SCREEN    equ     248*256
STARS_MIDDLE    equ     160+136*STARS_LINE ; line 137: from here a word reaches all lines
STARS_COLUMN    equ     210             ; the middle in pixels from a line's first byte
STARS_RIGHT     equ     206             ; pixels to the edge, either way
STARS_DOWN      equ     136             ; lines, the same

; A list for removing has a word per star, one for drawing a word for the bit and one for
; the place. Both are filled up with zeros to whole lines, which does nothing visible: a
; star that is not there is removed from the middle, and no bit is drawn.
STARS_OLD       equ     STARS_ERASING*STARS_ERASED*2 ; bytes
STARS_NEW       equ     STARS_DRAWING*STARS_DRAWN*4

STARS_OLDS      equ     2*STARS_SCREEN
STARS_NEWS      equ     STARS_OLDS+STARS_PICTURES*STARS_OLD
STARS_SHADES    equ     STARS_NEWS+STARS_PICTURES*STARS_NEW
STARS_BITS      equ     STARS_SHADES+FADE_FULL*32 ; for each star: its bit in a list for drawing
STARS_PLACES    equ     STARS_BITS+STARS*2 ; and its place
STARS_ROOM      equ     STARS_PLACES+STARS*2
STARS_REACH     equ     32000           ; see stars_way
; In that room, for stars_init: a way, twice, tables for pixels and lines, and 64 ways of 128 steps, 2
; bytes each, which are packed until then.
STARS_WAY       equ     0
STARS_X         equ     STARS_WAY+2*STARS_STEPS*4
STARS_Y         equ     STARS_X+2*STARS_RIGHT*4
stars_ways      equ     effect_memory+STARS_ROOM+STARS_Y+4*STARS_DOWN*2
STARS_WAYS_BYTES equ    STARS_WAYS/4*STARS_STEPS*2
; All of that is over when the lists are there, and then the credits, their letters and what the cross changes come to its place.
stars_credits   equ     effect_memory+STARS_ROOM+STARS_CREDITS_PART ; STARS_PAGES pages of STARS_LETTERS letters, 4 bytes each
stars_font      equ     effect_memory+STARS_ROOM+STARS_FONT_PART ; 64 bytes per character
stars_changes   equ     effect_memory+STARS_ROOM+STARS_CHANGES_PART ; frame by frame
        ifgt    STARS_Y+4*STARS_DOWN*2+STARS_WAYS_BYTES-STARS_DATA_BYTES
        fail    "stars: the ways need more room than what comes to their place"
        endc
STARS_MEMORY    equ     (STARS_ROOM+STARS_DATA_BYTES+3)&-4

; The credits: frames per page, in the last ones of which its letters are wiped out.
STARS_PAGES     equ     3
STARS_PAGE      equ     290
STARS_WIPE      equ     STARS_LETTERS/2
STARS_LETTERS   equ     80              ; room for each page
; The cross: its first frame, and how many stars it can change in a frame.
STARS_CROSS     equ     874
STARS_GONE      equ     64
STARS_MOVED     equ     40
; How long stars_vbl waits before the top border, in turns of 12 cycles. In Hatari, in all
; four wake-up states, two turns more and one fewer than this work as well.
STARS_DELAY     equ     TOP_DELAY-935

effect_stars:
        dc.l    stars_init
        dc.l    stars_frame
        dc.l    stars_nothing
        dc.l    stars_vbl
        dc.l    STARS_MEMORY
        dc.l    2*STARS_SCREEN

; stars_init
;
; In:       a5.l  its memory, the two screens cleared
; Out:      a0, a1  as the contract says
; Changes:  d0-d7, a2-a4, a6
; Stack:    24 bytes beyond the return address
; Takes:    43 frames, measured in Hatari, 10 of them to unpack
stars_init:
        lea     stars_ways_words,a0
        lea     stars_ways,a1
        lea     stars_ways_bytes,a2
        bsr.w   unpack
        lea     stars_sums(pc),a0
        bsr.w   unpack_sums
; For every distance from the middle: which word of a line that is, and which bit.
        movea.l a5,a6
        adda.l  #STARS_ROOM,a6
        lea     STARS_X(a6),a0
        lea     STARS_RIGHT*4(a0),a1
        move.w  #STARS_COLUMN,d1        ; to the right
        move.w  #STARS_COLUMN-1,d2      ; to the left
        move.w  #STARS_RIGHT-1,d7
.pixel: move.w  d1,d0
        bsr.w   stars_pixel
        move.l  d3,(a0)+
        move.w  d2,d0
        bsr.w   stars_pixel
        move.l  d3,(a1)+
        addq.w  #1,d1
        subq.w  #1,d2
        dbra    d7,.pixel

; And which line. For the second half of the way, which is brighter, that in plane 1.
        lea     STARS_Y(a6),a0
        moveq   #0,d1                   ; downwards
        move.w  #-STARS_LINE,d2         ; upwards
        move.w  #STARS_DOWN-1,d7
.row:   move.w  d1,(a0)
        move.w  d1,d0
        addq.w  #2,d0
        move.w  d0,STARS_DOWN*2(a0)
        move.w  d2,2*STARS_DOWN*2(a0)
        move.w  d2,d0
        addq.w  #2,d0
        move.w  d0,3*STARS_DOWN*2(a0)
        addq.l  #2,a0
        addi.w  #STARS_LINE,d1
        subi.w  #STARS_LINE,d2
        dbra    d7,.row

; The last line of each list is not full: there are STARS stars. Nothing happens for a 0.
        movea.l a5,a0
        adda.l  #STARS_OLDS+STARS_PICTURES*STARS_OLD,a0
        movea.l a5,a1
        adda.l  #STARS_NEWS+STARS_PICTURES*STARS_NEW,a1
        moveq   #STARS_PICTURES-1,d7
.list:  moveq   #STARS_ERASED-1,d0
.old:   clr.w   -(a0)
        dbra    d0,.old
        lea     STARS_ERASED*2-STARS_OLD(a0),a0
        moveq   #STARS_DRAWN-1,d0
.new:   clr.l   -(a1)
        dbra    d0,.new
        lea     STARS_DRAWN*4-STARS_NEW(a1),a1
        dbra    d7,.list

; Each way four times: to the right or the left, down or up. Its stars begin at another
; step each time, a jumble of all steps, or they would fly in rings.
        lea     stars_ways,a0
        movea.l a5,a1
        adda.l  #STARS_OLDS,a1          ; the star's place in the first list for removing
        movea.l a5,a2
        adda.l  #STARS_NEWS,a2          ; its line of the first list for drawing
        moveq   #0,d5                   ; and where it is in that line, in words
        moveq   #0,d6                   ; its step at the start, times 4
        moveq   #STARS_WAYS/4-1,d7
.way:   move.w  d7,-(sp)

        lea     STARS_WAY(a6),a3
        moveq   #0,d4                   ; the first half is dim
.half:  moveq   #STARS_STEPS/2/4-1,d1
.step:  rept    4
        moveq   #0,d0
        move.b  (a0)+,d0                ; pixels from the middle
        add.w   d0,d0
        add.w   d0,d0
        swap    d0
        move.b  (a0)+,d0                ; lines from it
        add.w   d0,d0
        add.w   d4,d0
        move.l  d0,STARS_STEPS*4(a3)
        move.l  d0,(a3)+
        endr
        dbra    d1,.step
        tst.w   d4
        bne.s   .there
        move.w  #STARS_DOWN*2,d4
        bra.s   .half
.there:
        move.l  a0,-(sp)
        lea     STARS_X(a6),a3
        lea     STARS_Y(a6),a4
        bsr.w   stars_way
        lea     STARS_RIGHT*4(a3),a3
        bsr.w   stars_way
        lea     2*STARS_DOWN*2(a4),a4
        bsr.w   stars_way
        lea     STARS_X(a6),a3
        bsr.w   stars_way
        movea.l (sp)+,a0

        move.w  (sp)+,d7
        dbra    d7,.way

; Where the bit and the place of each star are in a list for drawing, for stars_change.
        movea.l a5,a0
        adda.l  #STARS_BITS,a0
        movea.l a5,a1
        adda.l  #STARS_PLACES,a1
        moveq   #0,d1                   ; the line of the list
        move.w  #STARS-1,d7
.line:  lea     stars_order(pc),a2
        moveq   #STARS_DRAWN-1,d2
.star:  move.w  (a2)+,d0
        add.w   d1,d0
        move.w  d0,(a0)+
        move.w  (a2)+,d0
        add.w   d1,d0
        move.w  d0,(a1)+
        subq.w  #1,d7
        dbmi    d2,.star
        addi.w  #STARS_DRAWN*4,d1
        tst.w   d7
        bpl.s   .line

        lea     stars_colours,a1
        movea.l a5,a0
        adda.l  #STARS_SHADES,a0
        moveq   #PALETTE_COLOURS,d3
        bsr.w   fade_shades
        movea.l #stars_words_there,a0
        lea     stars_credits-STARS_CREDITS_PART,a1
        movea.l #stars_bytes_there,a2
        bsr.w   unpack
        lea     stars_letters(pc),a0    ; no letter yet
        movea.l a5,a1
        adda.l  #STARS_MIDDLE,a1
        lea     stars_blank,a2
        move.l  a1,(a0)+
        move.l  a2,(a0)+
        move.l  a1,(a0)+
        move.l  a2,(a0)+

        movea.l a5,a0
        adda.l  #STARS_BITS,a0
        move.l  a0,stars_tables
        moveq   #0,d0                   ; for the first two calls of stars_vbl
        move.w  #1,fade_level
        bsr.w   stars_prepare
        movea.l a5,a0
        movea.l stars_shade(pc),a1
stars_nothing:
        rts

; The ways are only differences when they are unpacked: for unpack_sums.
STARS_SUMS      equ     (STARS_WAYS_BYTES/2-1)&-16
stars_sums:
        dc.l    stars_ways+STARS_WAYS_BYTES-2*STARS_SUMS-2
        dc.w    STARS_SUMS,2
        dc.l    0

; stars_way: the 8 stars of one way, in all 16 lists of either kind.
;
; In:       a1 = their place in the first list for removing
;           a2 = the line of the first list for drawing, d5.w = the star in that line
;           a3 = table of pixels, a4 = table of lines, a6 = the room; d6.w = step at the start
; Out:      a1, a2, d5, d6  those of the next way
; Changes:  d0-d3, a0
; Stack:    12 bytes beyond the return address
stars_way:
        lea     STARS_WAY(a6),a0
        adda.w  d6,a0
        addi.w  #37*4,d6
        andi.w  #(STARS_STEPS-1)*4,d6
        movem.l a5-a6,-(sp)
        moveq   #STARS_ON_WAY-1,d2
.star:  move.l  a1,-(sp)
        move.w  d5,d0
        add.w   d0,d0
        add.w   d0,d0
        lea     stars_order(pc),a6
        adda.w  d0,a6
        movea.l a2,a5
        adda.w  (a6)+,a5                ; its bit
        movea.w (a6),a6
        adda.l  a2,a6                   ; its place
        adda.w  #STARS_REACH,a5         ; so that a word reaches all of the next 8 lists
        adda.w  #STARS_REACH,a6
        move.l  #STARS_PICTURES/2*STARS_NEW,d1
stars_half      set     0
        rept    2
stars_out       set     0
stars_in        set     -STARS_REACH
        rept    STARS_PICTURES/2
        move.w  (a0)+,d0
        move.l  (a3,d0.w),d3
        move.w  (a0)+,d0
        move.w  d3,stars_in(a5)
        swap    d3
        add.w   (a4,d0.w),d3
        move.w  d3,stars_out(a1)
        move.w  d3,stars_in(a6)
stars_out       set     stars_out+STARS_OLD
stars_in        set     stars_in+STARS_NEW
        endr
        ifeq    stars_half
        adda.l  #STARS_PICTURES/2*STARS_OLD,a1
        adda.l  d1,a5
        adda.l  d1,a6
        endc
stars_half      set     1
        endr
        movea.l (sp)+,a1
        addq.l  #2,a1
        addq.w  #1,d5
        cmpi.w  #STARS_DRAWN,d5
        bne.s   .same
        moveq   #0,d5
        lea     STARS_DRAWN*4(a2),a2
.same:  dbra    d2,.star
        movem.l (sp)+,a5-a6
        rts

; Where in a line of a list for drawing each star's bit and place are: three groups of
; four bits and four places, then one of each.
stars_order:
stars_group     set     0
        rept    3
        dc.w    stars_group,stars_group+8,stars_group+2,stars_group+10
        dc.w    stars_group+4,stars_group+12,stars_group+6,stars_group+14
stars_group     set     stars_group+16
        endr
        dc.w    48,50

; stars_pixel
;
; In:       d0.w  pixels from the first one of a line
; Out:      d3.l  the word it is in, as an offset in bytes, and below that its bit
; Changes:  d0, d4
stars_pixel:
        move.w  d0,d3
        lsr.w   #4,d3
        lsl.w   #3,d3
        swap    d3
        not.w   d0
        andi.w  #15,d0
        moveq   #0,d4
        bset    d0,d4
        move.w  d4,d3
        rts

; stars_frame: have the picture shown that stars_vbl has just drawn, and tell it what to
; draw in the next frame.
;
; In:       a5.l  its memory; d0.l  frame
; Changes:  d0-d2, a0-a2
; Stack:    8 bytes beyond the return address
; Memory:   the video base address; the variables of stars_vbl
; Interrupts: safe with them on. Has to be done before the next one: see borders.s
; Takes:    up to 1,240 cycles, measured in Hatari. There are some 1,700 for it.
stars_frame:
        move.w  d0,d2
        movea.l a5,a0
        btst    #0,d0
        beq.s   .shown
        adda.l  #STARS_SCREEN,a0
.shown: bsr.w   screen_address
        moveq   #0,d0
        move.w  d2,d0
        bsr.w   stars_type
        move.w  d2,d0
        ; fall through

; stars_prepare: the variables of stars_vbl for the frame after d0.w, but for the letters.
;
; Changes:  d0-d1, a0
stars_prepare:
        addq.w  #1,d0
        movea.l a5,a0
        btst    #0,d0
        beq.s   .even
        adda.l  #STARS_SCREEN,a0
.even:  adda.l  #STARS_MIDDLE,a0
        move.l  a0,stars_middle
        moveq   #STARS_PICTURES-1,d1
        and.w   d0,d1
        mulu.w  #STARS_NEW,d1
        movea.l a5,a0
        adda.l  #STARS_NEWS,a0
        adda.l  d1,a0
        move.l  a0,stars_new
        moveq   #STARS_PICTURES-1,d1
        and.w   d0,d1
        mulu.w  #STARS_OLD,d1
        movea.l a5,a0
        adda.l  #STARS_OLDS,a0
        adda.l  d1,a0
        move.l  a0,stars_next
        subq.w  #2,d0
        moveq   #STARS_PICTURES-1,d1
        and.w   d0,d1
        mulu.w  #STARS_OLD,d1
        movea.l a5,a0
        adda.l  #STARS_OLDS,a0
        adda.l  d1,a0
        move.l  a0,stars_old
        addq.w  #2,d0                   ; the cross: from its first frame until its data ends
        cmpi.w  #STARS_CROSS,d0
        bcs.s   .none
        beq.s   .first
        movea.l stars_cross_next(pc),a0
        tst.w   (a0)
        bpl.s   .cross
.none:  lea     stars_no_cross(pc),a0
        bra.s   .cross
.first: lea     stars_changes,a0
.cross: move.l  a0,stars_cross
        move.w  fade_level(pc),d1
        subq.w  #1,d1
        lsl.w   #5,d1
        movea.l a5,a0
        adda.l  #STARS_SHADES,a0
        adda.w  d1,a0
        move.l  a0,stars_shade
        rts

; stars_type: the next two letters of the credits, or spaces in their place. When there
; are none, stars_vbl draws the last ones once more.
;
; In:       a5.l  its memory; d0.l  frame, from 1
; Changes:  d0-d1, a0-a2
stars_type:
        subq.w  #1,d0
        divu.w  #STARS_PAGE,d0          ; low the page, high the frame of it
        cmpi.w  #STARS_PAGES,d0
        bcc.w   stars_nothing
        move.w  d0,d1
        mulu.w  #STARS_LETTERS*4,d1
        lea     stars_credits,a0
        adda.w  d1,a0
        move.w  d0,d1
        swap    d0
        cmpi.w  #STARS_LETTERS/2,d0
        bcs.s   .type
        subi.w  #STARS_PAGE-STARS_WIPE,d0
        bcs.w   stars_nothing
        lsl.w   #3,d0
        adda.w  d0,a0
        lea     stars_letters(pc),a1
        bsr.w   .space
.space: move.w  (a0)+,d0
        bmi.s   .done
        addq.l  #2,a0
        ext.l   d0
        add.l   d0,d0                   ; it is stored as half of it
        add.l   a5,d0
        move.l  d0,(a1)+
        move.l  #stars_blank,(a1)+
        rts

.type:  lsl.w   #3,d0
        adda.w  d0,a0
        lea     stars_letters(pc),a1
        bsr.w   .letter
.letter:
        move.w  (a0)+,d0
        bmi.s   .done
        ext.l   d0
        add.l   d0,d0                   ; it is stored as half of it
        add.l   a5,d0
        move.l  d0,(a1)+
        lea     stars_font,a2
        adda.w  (a0)+,a2
        move.l  a2,(a1)+
.done:  rts

stars_shade:    ds.l    1               ; the palette
stars_old:      ds.l    1               ; the list of stars to remove
stars_new:      ds.l    1               ; and of those to draw
stars_next:     ds.l    1               ; the list with which those are removed later
stars_tables:   ds.l    1               ; STARS_BITS
stars_middle:   ds.l    1               ; STARS_MIDDLE of the screen to draw in
stars_cross:    ds.l    1               ; the next frame's part of stars_changes
stars_cross_next: ds.l  1               ; and the one after that
stars_no_cross: dc.w    0,0,-1          ; one in which nothing changes, and the end
stars_letters:  ds.l    2*2             ; twice: a place on the first screen, a picture

; stars_change: change the lists of the picture that is drawn next, as the data of the cross
; says. The stars of that picture were removed 14 frames ago, so nothing is left behind.
;
; In:       d1.w = 0; a2.l  this frame's part of stars_changes
;           a3.l, a4.l  STARS_BITS and STARS_PLACES
;           a5.l, a6.l  the picture's lists for drawing and for removing
; Out:      a2.l  the next frame's part
; Changes:  d2-d7
; Stack:    2 bytes beyond the return address
; Memory:   both lists
; Interrupts: only for the interrupt handler, or with it off: the lists must be complete
; Takes:    9,424 cycles, always, measured in Hatari
stars_change:
        move.w  (a2)+,d7                ; stars that go: their bit is not drawn any more
        moveq   #STARS_GONE,d6
        sub.w   d7,d6
        bra.s   .gone_next
.gone:  move.w  (a2)+,d2                ; 8
        move.w  (a3,d2.w),d2            ; 16
        move.w  d1,(a5,d2.w)            ; 16
.gone_next:
        dbra    d7,.gone
        bra.s   .idle_next              ; for the others the same time passes
.idle:  wait_nops 10
.idle_next:
        dbra    d6,.idle

        move.w  (a2)+,d7                ; stars that get another place
        moveq   #STARS_MOVED,d6
        sub.w   d7,d6
        move.w  d6,-(sp)
        bra.s   .moved_next
.moved: move.w  (a2)+,d2                ; 8: twice its number, and its bit in the top four
        move.w  d2,d4                   ; 4
        rol.w   #4,d4                   ; 16
        moveq   #0,d5                   ; 4
        bset    d4,d5                   ; 8: bit 4 of d4 is 0, as d2 was even
        andi.w  #$0fff,d2               ; 8
        move.w  (a2)+,d3                ; 8: its place
        move.w  (a3,d2.w),d6            ; 16
        move.w  d5,(a5,d6.w)            ; 16
        move.w  (a4,d2.w),d6            ; 16
        move.w  d3,(a5,d6.w)            ; 16
        move.w  d3,(a6,d2.w)            ; 16
.moved_next:
        dbra    d7,.moved
        move.w  (sp)+,d6
        bra.s   .wait_next
.wait:  wait_nops 34
.wait_next:
        dbra    d6,.wait
        rts

; stars_lines: d7 lines that draw 13 stars each.
stars_lines macro
.line\@:
        switch_left
        rept    2
        movem.w (a2)+,d2-d6/a3-a4/a6    ; 44: four bits, four places
        or.w    d2,(a5,d6.w)            ; 20
        or.w    d3,(a5,a3.w)
        or.w    d4,(a5,a4.w)
        or.w    d5,(a5,a6.w)
        endr
        movem.w (a2)+,d2-d6/a3-a4/a6
        or.w    d2,(a5,d6.w)
        or.w    d3,(a5,a3.w)
        or.w    d4,(a5,a4.w)
        nop
        switch_right
        or.w    d5,(a5,a6.w)
        movem.w (a2)+,d2/a3             ; 20
        wait_nops 3
        switch_stabilise
        or.w    d2,(a5,a3.w)
        wait_nops 3
        subq.w  #1,d7
        bne.w   .line\@
        endm

; stars_vbl: level 4 interrupt handler, in place of borders_vbl, which explains the
; borders and what this needs.
;
; Changes:  nothing
; Stack:    70 bytes beyond the exception frame
; Memory:   as borders_vbl, all of the palette, and both screens
; PAL:      as borders_vbl. It removes and draws while lines 35 to 303 are displayed.
; Takes:    until line 308; 512 cycles for every line
stars_vbl:
        movem.l d0-d7/a0-a6,-(sp)
        addq.l  #1,_frclock.w
        bsr.w   music_tick              ; always takes the same time
        movea.l stars_shade(pc),a2
        movem.l (a2),d0-d7
        movem.l d0-d7,palette.w

; Two letters, each in both screens.
        lea     stars_letters(pc),a6
        rept    2
        movea.l (a6)+,a2
        movea.l (a6)+,a3
        movea.l a2,a4
        adda.l  #STARS_SCREEN,a4
stars_row       set     0
        rept    16
        move.l  (a3)+,d2
        move.l  d2,stars_row(a2)
        move.l  d2,stars_row(a4)
stars_row       set     stars_row+STARS_LINE
        endr
        endr

        lea     shift_mode.w,a0
        lea     sync_mode.w,a1
        moveq   #2,d0                   ; high resolution, 50 Hz
        moveq   #0,d1                   ; low resolution, 60 Hz; and no star

        movea.l stars_cross(pc),a2
        movea.l stars_new(pc),a5
        movea.l stars_next(pc),a6
        movea.l stars_tables(pc),a3
        lea     STARS_PLACES-STARS_BITS(a3),a4
        bsr.w   stars_change
        move.l  a2,stars_cross_next

        open_top STARS_DELAY

        movea.l stars_old,a2            ; 20
        movea.l stars_middle,a5         ; 20
        move.w  #STARS_ERASING,d7       ; 8
        wait_nops SYNC_NOPS+2-12

.erase: switch_left
        rept    2
        movem.w (a2)+,d2-d6/a3-a4/a6    ; 44
        move.w  d1,(a5,d2.w)            ; 16
        move.w  d1,(a5,d3.w)
        move.w  d1,(a5,d4.w)
        move.w  d1,(a5,d5.w)
        move.w  d1,(a5,d6.w)
        move.w  d1,(a5,a3.w)
        move.w  d1,(a5,a4.w)
        move.w  d1,(a5,a6.w)
        endr
        wait_nops 3
        switch_right
        movem.w (a2)+,d2-d3             ; 20
        move.w  d1,(a5,d2.w)
        move.w  d1,(a5,d3.w)
        switch_stabilise
        move.w  (a2)+,d2                ; 8
        move.w  d1,(a5,d2.w)
        wait_nops 2
        subq.w  #1,d7
        bne.w   .erase

        switch_left
        movea.l stars_new,a2            ; 20
        move.w  #STARS_ABOVE,d7         ; 8
        wait_nops 82
        switch_right
        wait_nops 13
        switch_stabilise
        wait_nops 12

        stars_lines
        open_bottom STARS_DRAWING-STARS_ABOVE
        stars_lines
; Not the last two lines that are displayed: they are in the vertical blank, and
; stars_frame needs the time.
        line_setting_d7 BLANK_LINE-LAST_LINE-2-(STARS_DRAWING-STARS_ABOVE)-1
        lines_idle

.done:  movem.l (sp)+,d0-d7/a0-a6
        rte
