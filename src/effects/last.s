; The end of effect_lake, and of the demo: 666, which becomes 667, and the logo, whose blood runs out. The model is
; tools/graphics/last.ts.
;
; - The number is shown the way deep.s does it, 25 times a second. It is made of strips of two pixels, and each one falls for itself.
; - The logo is that of the loading screen, on an ordinary screen of 200 lines. There, colours 8 to 15 are other ones in every line,
;   50 times a second. That turns the blood in the letters into iron, line by line; nothing has to be drawn but the drops.
; - It stays for ever.

LAST_COUNT      equ     2500/2          ; pictures: the number appears,
LAST_TICK       equ     2620/2          ; there is one more,
LAST_RUNS       equ     2760/2          ; and it runs down
LAST_FALLS      equ     47              ; so many pictures later there is nothing left of it, and that is black
LAST_LOGO       equ     2900            ; frames
LAST_BLEEDS     equ     3030
LAST_WAKES      equ     3700
LAST_SILENCE    equ     3780            ; before the tune would begin again
LAST_EMPTYING   equ     400             ; frames in which the blood gets less
LAST_LINES      equ     200
LAST_EYE        equ     93              ; the first of the lines with the eyes,
LAST_EYE_LINES  equ     9               ; and how many
LAST_STEPS      equ     32              ; from blood to iron

LAST_STRIPS     equ     22              ; of a digit, two pixels each,
LAST_STRIP      equ     5               ; from this one on
LAST_DIGIT_LINES equ    72
LAST_DIGIT_BYTES equ    3*2*LAST_DIGIT_LINES*4
LAST_TOP        equ     102             ; where they are on the screen,
LAST_LEFT       equ     5*8             ; and in a line
LAST_SPACE      equ     3*8
LAST_WIDTH      equ     10*8
LAST_MIDDLE     equ     136             ; the line from which addresses are counted

; Memory: that of the moons and the others.
last_tables     equ     LAKE_SCREENS2
last_strips     equ     last_tables+LAST_TABLE_BYTES ; of each strip: .w its column, and for each line with something in it .w twice its
                                        ; number, .w .w .w the planes; -1
LAST_STRIP_BYTES equ    2*LAST_STRIPS*(4+8*LAST_DIGIT_LINES)
last_falls      equ     last_strips+LAST_STRIP_BYTES ; for each picture and line .w where it is
last_lines      equ     last_falls+2*LAST_FALLS*LAST_DIGIT_LINES ; for each line of the logo colours 8 to 15
last_drops      equ     last_lines+16*(LAST_LINES+2)
        ifgt    last_drops+LAST_DROP_COUNT*DROP_BYTES-DEEP_LARGE
        fail    There is no room for the end
        endc

; A drop:
DROP_MASK       equ     0               ; .w    its two pixels, 0 when it is gone
DROP_GAINS      equ     2               ; .w    how much faster it gets in a frame,
DROP_SPEED      equ     4               ; .w    lines in a frame, in 128ths,
DROP_PLACE      equ     6               ; .w    and how far it has fallen
DROP_LINE       equ     8               ; .w    where from
DROP_LONG       equ     10              ; .w
DROP_HEAD       equ     12              ; .w    the last line it is in,
DROP_TAIL       equ     14              ; .w    and the first one
DROP_HEAD_AT    equ     16              ; .l    the line below the last one on the screen,
DROP_TAIL_AT    equ     20              ; .l    and the first one
DROP_BYTES      equ     24

; last_frame: from the moment when it is dark. Does not return.
last_frame:
        moveq   #2-1,d6                 ; black, and nothing on both screens
.black: bsr.w   last_taken
        movea.l deep_hidden(pc),a5
        move.w  #DEEP_FIRST+DEEP_COUNT,d7
        bsr.w   deep_murk
        move.w  #-1,DEEP_HANDS(a5)
        move.w  d6,-(sp)
        bsr.w   deep_hands
        move.w  (sp)+,d6
        move.l  #deep_tables+DEEP_PALETTES+32*(DEEP_COUNT/DEEP_COLOURS+1),DEEP_PALETTE(a5)
        move.w  d7,DEEP_PICTURE(a5)
        clr.w   DEEP_SIZE(a5)
        move.w  #1,deep_ready
        dbra    d6,.black
        bsr.w   last_taken
        lea     last_words_there,a0
        lea     last_bytes_there,a2
        lea     last_tables,a1
        jsr     unpack
        bsr.w   last_prepare

.wait:  bsr.w   last_taken
        move.l  _frclock.w,d7
        sub.l   lake_begun,d7
        addq.l  #2,d7
        lsr.w   #1,d7
        cmpi.w  #LAST_COUNT,d7
        bcs.s   .wait
        cmpi.w  #LAST_RUNS+LAST_FALLS-1,d7
        bcs.s   .picture
        move.w  #LAST_RUNS+LAST_FALLS-1,d7 ; the last one is black
.picture:
        bsr.w   last_describe
        move.w  #1,deep_ready
        cmpi.w  #LAST_RUNS+LAST_FALLS-1,d7
        bcs.s   .wait

; The logo, behind black.
        bsr.w   last_taken
        movea.l deep_hidden(pc),a5
        lea     loading_picture,a0
        movea.l DEEP_SCREEN(a5),a1
        move.l  a1,last_screen
        move.w  #LAST_LINES*SCREEN_LINE/32-1,d0
.copy:  rept    8
        move.l  (a0)+,(a1)+
        endr
        dbra    d0,.copy
        lea     deep_tables+DEEP_PALETTES+32*(DEEP_COUNT/DEEP_COLOURS+1),a0
        move.l  a0,DEEP_PALETTE(a5)
        lea     last_tables+LAST_LOOKS,a0
        bsr.w   last_look
        move.w  #1,deep_ready
        bsr.w   last_taken
        jsr     frame_sleep
        move.l  #last_vbl,vbl_vector.w  ; deep_line still serves this frame
        move.l  #last_tables+LAST_LOOKS_AT,last_look_at
        move.l  #last_tables+LAST_LOOKS-32,last_look_now
        move.w  #LAST_BLEEDS-1,last_done
        move.w  #LAST_SURFACE_FIRST,last_surface
        move.l  #last_tables+LAST_SURFACE,last_surface_at
        clr.w   last_drop_count
        move.l  #last_drops,last_drop_first
        move.l  #last_drops,last_drop_end
        moveq   #0,d0
        move.b  last_tables+LAST_DROPS_AT,d0
        move.w  d0,last_drop_at

; From here on d4-d7, a5 and a6 are the interrupts'.
.frame: jsr     frame_sleep
        move.l  _frclock.w,d3
        sub.l   lake_begun,d3           ; d3.w  the frame
; Is there another look?
        movea.l last_look_at(pc),a0
        movea.l last_look_now(pc),a1
        move.w  d3,d0
        subi.w  #LAST_LOGO,d0
        moveq   #0,d1
.look:  cmp.w   (a0),d0
        blt.s   .known
        addq.l  #2,a0
        lea     32(a1),a1
        moveq   #1,d1
        bra.s   .look
.known: tst.w   d1
        beq.s   .same
        move.l  a0,last_look_at
        move.l  a1,last_look_now
        lea     (a1),a0
        bsr.w   last_look
        bsr.w   last_first
.same:
; Blood, for every frame that has gone by.
.bleed: move.w  last_done(pc),d0
        cmp.w   d3,d0
        bge.s   .bled
        addq.w  #1,d0
        move.w  d0,last_done
        move.w  d3,-(sp)
        subi.w  #LAST_BLEEDS,d0
        move.w  d0,-(sp)
        cmpi.w  #LAST_EMPTYING,d0
        bcc.s   .empty
        bsr.w   last_sinks
        bsr.w   last_first
.empty: move.w  (sp)+,d0
        bsr.w   last_drip
        move.w  (sp)+,d3
        bra.s   .bleed
.bled:  move.w  d3,last_shown
        subi.w  #LAST_WAKES,d3
        bcs.w   .frame
; It wakes up.
        cmpi.w  #10,d3
        bls.s   .eyes
        moveq   #10,d3
.eyes:  lea     last_tables+LAST_EYES,a0
        add.w   d3,d3
        move.w  (a0,d3.w),d0
        bsr.w   last_eyes
        cmpi.w  #2*10,d3
        bcs.w   .frame
.sound: jsr     frame_sleep             ; let the last beat end
        move.l  _frclock.w,d0
        sub.l   lake_begun,d0
        cmpi.w  #LAST_SILENCE,d0
        bcs.s   .sound
        jsr     music_stop
.ever:  stop    #$2300                  ; only a reset helps
        bra.s   .ever

; last_taken: wait until the picture that is ready is seen. Changes nothing.
last_taken:
        tst.w   deep_ready
        bne.s   last_taken
        rts

; last_prepare: the strips, and how they fall.
;
; Changes:  d0-d7, a0-a4
; Stack:    none beyond the return address
last_prepare:
        lea     last_tables+LAST_DIGITS,a2
        lea     last_strips,a1
        lea     last_strip_at(pc),a3
        moveq   #2-1,d7
.digit: moveq   #LAST_STRIP,d6
.strip: move.l  a1,(a3)+
        move.w  d6,d0
        lsr.w   #3,d0                   ; its column
        move.w  d0,d1
        lsl.w   #3,d1
        move.w  d1,(a1)+
        mulu.w  #3*2*LAST_DIGIT_LINES,d0
        lea     (a2,d0.w),a0
        moveq   #7,d0
        and.w   d6,d0
        add.w   d0,d0
        move.w  #$c000,d5
        lsr.w   d0,d5                   ; and its two pixels
        moveq   #0,d4
.line:  move.w  (a0)+,d0
        move.w  2*LAST_DIGIT_LINES-2(a0),d1
        move.w  2*2*LAST_DIGIT_LINES-2(a0),d2
        and.w   d5,d0
        and.w   d5,d1
        and.w   d5,d2
        move.w  d0,d3
        or.w    d1,d3
        or.w    d2,d3
        beq.s   .none
        move.w  d4,(a1)+
        move.w  d0,(a1)+
        move.w  d1,(a1)+
        move.w  d2,(a1)+
.none:  addq.w  #2,d4
        cmpi.w  #2*LAST_DIGIT_LINES,d4
        bne.s   .line
        move.w  #-1,(a1)+
        addq.w  #1,d6
        cmpi.w  #LAST_STRIP+LAST_STRIPS,d6
        bne.s   .strip
        lea     LAST_DIGIT_BYTES(a2),a2
        dbra    d7,.digit

        lea     last_falls,a1
        moveq   #0,d7
.fall:  move.w  d7,d6
        mulu.w  d6,d6
        mulu.w  #23,d6
        lsr.l   #1,d6
        lea     last_tables+LAST_WEIGHTS,a0
        move.w  #LAST_TOP,d5
.place: move.w  (a0)+,d0
        mulu.w  d6,d0
        lsl.l   #2,d0
        swap    d0                      ; divided by 16384
        add.w   d5,d0
        cmpi.w  #LAKE_LINES,d0
        bcs.s   .there
        move.w  #LAKE_LINES+2,d0        ; a line that is never seen
.there: subi.w  #LAST_MIDDLE,d0
        muls.w  #SCREEN_LINE,d0
        move.w  d0,(a1)+
        addq.w  #1,d5
        cmpi.w  #LAST_TOP+LAST_DIGIT_LINES,d5
        bne.s   .place
        addq.w  #1,d7
        cmpi.w  #LAST_FALLS,d7
        bne.s   .fall
        rts

; last_describe: the number, on the screen that is not seen.
;
; In:       d7.w  the picture
; Changes:  d0-d6, a0-a5
; Stack:    none beyond the return address
last_describe:
        movea.l deep_hidden(pc),a5
        move.w  d7,DEEP_PICTURE(a5)
        lea     last_tables+LAST_BRIGHT-LAST_COUNT,a0
        moveq   #0,d0
        move.b  (a0,d7.w),d0
        lsl.w   #5,d0
        lea     last_tables+LAST_COUNT_COLOURS,a0
        adda.w  d0,a0
        move.l  a0,DEEP_PALETTE(a5)
        movea.l DEEP_SCREEN(a5),a4
        lea     (a4),a0
        adda.l  #(LAKE_LINES-1)*SCREEN_LINE+LAST_LEFT+LAST_WIDTH,a0
        moveq   #0,d0
        moveq   #0,d1
        moveq   #0,d2
        moveq   #0,d3
        moveq   #(LAKE_LINES-LAST_TOP)/2-1,d4
.clear: rept    2
        rept    LAST_WIDTH/16
        movem.l d0-d3,-(a0)             ; 40
        endr
        lea     -(SCREEN_LINE-LAST_WIDTH)(a0),a0
        endr
        dbra    d4,.clear

        lea     LAST_MIDDLE*SCREEN_LINE+LAST_LEFT(a4),a4
        lea     last_tables+LAST_DELAYS,a5
        moveq   #3-1,d6
.digit: moveq   #0,d5                   ; d5.w  its strips in last_strip_at: 6,
        tst.w   d6
        bne.s   .six
        cmpi.w  #LAST_TICK,d7
        bcs.s   .six
        moveq   #4*LAST_STRIPS,d5       ; or 7
.six:   moveq   #LAST_STRIPS-1,d4
.strip: move.w  d7,d0
        subi.w  #LAST_RUNS,d0
        moveq   #0,d1
        move.b  (a5)+,d1
        sub.w   d1,d0                   ; for how long it has been falling
        bpl.s   .falls
        moveq   #0,d0
.falls: mulu.w  #2*LAST_DIGIT_LINES,d0
        lea     last_falls,a2
        adda.w  d0,a2
        lea     last_strip_at(pc),a0
        movea.l (a0,d5.w),a0
        addq.w  #4,d5
        lea     (a4),a3
        adda.w  (a0)+,a3
        move.w  (a0)+,d0
.line:  movea.w (a2,d0.w),a1            ; 16
        adda.l  a3,a1                   ; 8
        move.l  (a0)+,d1                ; 12
        or.l    d1,(a1)+                ; 20
        move.w  (a0)+,d1                ; 8
        or.w    d1,(a1)                 ; 12
        move.w  (a0)+,d0                ; 8
        bpl.s   .line                   ; 12
        dbra    d4,.strip
        lea     LAST_SPACE(a4),a4
        dbra    d6,.digit
        rts

; last_look: the same colours for every line, from this frame on: the first line of the picture has not been reached yet.
;
; In:       a0.l  the 16 colours
; Changes:  d0-d2, a0-a3
; Stack:    none beyond the return address
last_look:
        lea     last_seal(pc),a1
        lea     palette.w,a2            ; last_vbl has been there already
        rept    4
        move.l  (a0),(a2)+
        move.l  (a0)+,(a1)+
        endr
        lea     last_lines,a1
        moveq   #LAST_LINES/8-1,d2
        move.l  8(a0),d0
        move.l  12(a0),d1
        movea.l (a0),a2
        movea.l 4(a0),a3
.lines: rept    8
        move.l  a2,(a1)+
        move.l  a3,(a1)+
        move.l  d0,(a1)+
        move.l  d1,(a1)+
        endr
        dbra    d2,.lines
        moveq   #0,d0
; last_eyes: d0.w is the colour of the eyes. Changes a1.
last_eyes:
        lea     last_lines+16*LAST_EYE+14,a1
EYE     set     0
        rept    LAST_EYE_LINES
        move.w  d0,EYE(a1)
EYE     set     EYE+16
        endr
        rts

; last_first: colours 8 to 15 of the first two lines, which last_vbl has fetched already, before last_lines was changed.
;
; Out:      d4-d7 the colours of the second line, for last_line
; Changes:  d0-d3
; Stack:    none beyond the return address
; PAL:      only before the first line of the picture, line 63
last_first:
        movem.l last_lines,d0-d3
        movem.l d0-d3,palette+16.w
        movem.l last_lines+16,d4-d7
        rts

; last_sinks: the blood in the letters is a little further down.
;
; Changes:  d0-d3, a0-a2
; Stack:    none beyond the return address
last_sinks:
        movea.l last_surface_at(pc),a0
        move.b  (a0)+,d0
        move.l  a0,last_surface_at
        ext.w   d0
        add.w   last_surface(pc),d0
        move.w  d0,last_surface         ; in quarters of a line
        moveq   #3,d1
        and.w   d0,d1                   ; how much iron there is in the first line that has any,
        asr.w   #2,d0                   ; and which line that is
        move.w  d0,d2
        ext.l   d2
        lsl.l   #4,d2
        lea     last_lines,a1
        adda.l  d2,a1
        moveq   #LAST_STEPS/4+2-1,d3
.line:  tst.w   d0
        bmi.s   .done
        cmpi.w  #LAST_LINES,d0
        bge.s   .next
        move.w  d1,d2
        cmpi.w  #LAST_STEPS,d2
        bls.s   .step
        moveq   #LAST_STEPS,d2
.step:  lsl.w   #4,d2
        lea     last_tables+LAST_DRAINED,a2
        adda.w  d2,a2
        move.l  (a2)+,(a1)
        move.l  (a2)+,4(a1)
        move.l  (a2)+,8(a1)
        move.l  (a2),12(a1)
.next:  lea     -16(a1),a1
        addq.w  #4,d1
        subq.w  #1,d0
        dbra    d3,.line
.done:  moveq   #0,d0
        bra.w   last_eyes

; last_drip: all drops, one frame further. It draws on the screen that is seen: where the beam has been already, a drop is a frame
; late.
;
; In:       d0.w  the frame, counted from the first one that has any
; Changes:  d0-d3, a0-a4
; Stack:    none beyond the return address
; Takes:    80,000 cycles with 80 drops
last_drip:
; New ones.
.begins: cmp.w  last_drop_at(pc),d0
        blt.w   .begun
        move.w  last_drop_count(pc),d1
        cmpi.w  #LAST_DROP_COUNT,d1
        bcc.w   .begun
        addq.w  #1,last_drop_count
        lea     last_tables+LAST_DROPS_AT+1,a0
        moveq   #0,d2
        move.b  (a0,d1.w),d2
        add.w   d2,last_drop_at
        movea.l last_drop_end(pc),a2
        addi.l  #DROP_BYTES,last_drop_end
        move.w  d1,d2                   ; two numbers that look like chance
        mulu.w  #5,d2
        andi.w  #7,d2
        addq.w  #6,d2
        move.w  d2,DROP_GAINS(a2)
        move.w  d1,d2
        mulu.w  #7,d2
        andi.w  #15,d2
        addq.w  #5,d2
        move.w  d2,DROP_LONG(a2)
        clr.w   DROP_SPEED(a2)
        clr.w   DROP_PLACE(a2)
        lea     last_tables+LAST_DROPS_Y,a0
        moveq   #0,d2
        move.b  (a0,d1.w),d2
        move.w  d2,DROP_LINE(a2)
        move.w  d2,DROP_HEAD(a2)
        addq.w  #1,d2
        move.w  d2,DROP_TAIL(a2)
        mulu.w  #SCREEN_LINE,d2
        movea.l last_screen(pc),a1
        adda.l  d2,a1
        lea     last_tables+LAST_DROPS_X,a0
        moveq   #0,d2
        move.b  (a0,d1.w),d2
        moveq   #7,d1
        and.w   d2,d1
        eor.w   d1,d2
        adda.w  d2,a1                   ; 8 bytes for 8 times two pixels
        move.l  a1,DROP_HEAD_AT(a2)
        move.l  a1,DROP_TAIL_AT(a2)
        add.w   d1,d1
        move.w  #$c000,d2
        lsr.w   d1,d2
        move.w  d2,DROP_MASK(a2)
        bra.w   .begins
.begun:
        lea     loading_picture,a4      ; from the screen to the picture as it was
        suba.l  last_screen(pc),a4
        movea.l last_drop_first(pc),a2
        cmpa.l  last_drop_end(pc),a2
        bcc.w   .done
        tst.w   DROP_MASK(a2)           ; the first one is gone?
        bne.s   .drop
        addi.l  #DROP_BYTES,last_drop_first
.drop:  move.w  DROP_MASK(a2),d2
        beq.w   .next
        move.w  DROP_SPEED(a2),d0
        add.w   DROP_GAINS(a2),d0
        move.w  d0,DROP_SPEED(a2)
        add.w   DROP_PLACE(a2),d0
        move.w  d0,DROP_PLACE(a2)
        lsr.w   #7,d0
        add.w   DROP_LINE(a2),d0        ; d0.w  where it is now
        move.w  d0,d1
        cmpi.w  #LAST_LINES-1,d1
        ble.s   .above
        move.w  #LAST_LINES-1,d1
.above: sub.w   DROP_HEAD(a2),d1        ; d1.w  lines more
        ble.s   .tail
        add.w   d1,DROP_HEAD(a2)
        movea.l DROP_HEAD_AT(a2),a1
        lea     6(a1,a4.l),a0
.more:  move.w  (a0),d3                 ; 8     not in front of the letters
        not.w   d3                      ; 4
        and.w   d2,d3                   ; 4
        or.w    d3,(a1)+                ; 12
        or.w    d3,(a1)+
        or.w    d3,(a1)+
        or.w    d3,(a1)+
        lea     SCREEN_LINE-8(a1),a1    ; 8
        lea     SCREEN_LINE(a0),a0      ; 8
        subq.w  #1,d1                   ; 4
        bne.s   .more                   ; 12
        move.l  a1,DROP_HEAD_AT(a2)
.tail:  sub.w   DROP_LONG(a2),d0
        cmpi.w  #LAST_LINES,d0
        ble.s   .seen
        move.w  #LAST_LINES,d0
.seen:  move.w  d0,d1
        sub.w   DROP_TAIL(a2),d1        ; d1.w  lines less: none as long as it has not got its length
        ble.s   .next
        move.w  d0,DROP_TAIL(a2)
        movea.l DROP_TAIL_AT(a2),a1
        lea     (a1,a4.l),a0
        not.w   d2
.less:  rept    4
        move.w  (a0)+,d0                ; 8     a drop is ones in all planes, so what was there is a part of it
        or.w    d2,d0                   ; 4
        and.w   d0,(a1)+                ; 12
        endr
        lea     SCREEN_LINE-8(a1),a1
        lea     SCREEN_LINE-8(a0),a0
        subq.w  #1,d1
        bne.s   .less
        move.l  a1,DROP_TAIL_AT(a2)
        cmpi.w  #LAST_LINES,DROP_TAIL(a2)
        bcs.s   .next
        clr.w   DROP_MASK(a2)
.next:  lea     DROP_BYTES(a2),a2
        cmpa.l  last_drop_end(pc),a2
        bcs.w   .drop
.done:  rts

; last_vbl: interrupt handler, level 4, once per frame. Counts the frame, plays the music, sets the colours of the first line, and
; starts the timer that calls last_line for every line.
;
; Changes:  d4-d7 and a6: the colours of the next line, and where those behind it are; a5
; Stack:    32 bytes beyond the exception frame
; Memory:   _frclock, the palette, timer B, what music_tick changes
last_vbl:
        movem.l d0-d3/a0-a3,-(sp)
        addq.l  #1,_frclock.w
        jsr     music_tick
        move.b  #0,timer_b_control.w
        lea     last_seal(pc),a0
        movem.l (a0),d0-d3
        lea     last_lines,a6
        movem.l (a6)+,d4-d7
        movem.l d0-d7,palette.w
        movem.l (a6)+,d4-d7
        lea     palette+16.w,a5
        move.l  #last_line,timer_b_vector.w
        move.b  #1,timer_b_data.w
        move.b  #COUNT_LINES,timer_b_control.w
        movem.l (sp)+,d0-d3/a0-a3
        rte

; last_line: interrupt handler, level 6: timer B, at the end of every line. The colours of the next one.
;
; In:       d4-d7 the colours; a5.l  where they go; a6.l  the ones behind them
; Changes:  d4-d7, a6
; Stack:    none beyond the exception frame
; Takes:    150 cycles with the exception, and has changed the colours after 85 of them
; PAL:      there are 192 cycles from the last pixel of a line to the first one of the next
last_line:
        movem.l d4-d7,(a5)              ; 40
        movem.l (a6)+,d4-d7             ; 44
        rte                             ; 20

last_seal:      ds.l    4               ; colours 0 to 7
last_screen:    ds.l    1
last_look_at:   ds.l    1               ; when the next look begins,
last_look_now:  ds.l    1               ; and the one that is seen
last_surface_at: ds.l   1
last_drop_first: ds.l   1               ; the first one that is not gone
last_drop_end:  ds.l    1               ; behind the last one
last_drop_at:   ds.w    1               ; when the next one begins,
last_drop_count: ds.w   1               ; and its number
last_surface:   ds.w    1
last_done:      ds.w    1               ; the last frame that has been done
last_shown:     ds.w    1               ; the one that is seen
last_strip_at:  ds.l    2*LAST_STRIPS
