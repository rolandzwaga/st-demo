; Effect: 1,536 stars that fly towards us, 50 pictures a second, and in front of them the
; credits, page by page.
;
; Every star follows one of 192 ways from the middle to the edge, which takes it 128
; frames. stars_init works out for each step of each way which word of the screen it is
; in and which bit of that. On each way there are 8 stars, 16 steps apart. So a star
; takes no more than four instructions, and two to remove the one from two frames ago.
;
; Parameter: not used
; Memory:   STARS_MEMORY: two screens and the ways
; Screen:   320 x 200, borders closed. Stars in planes 0 and 1, letters in 2 and 3
; Interrupt: vbl_handler
; PSG:      not used
; Per frame: see stars_frame
; Can be ended at any frame.
STARS_QUARTER   equ     48              ; ways in a quarter of the screen
STARS_WAYS      equ     4*STARS_QUARTER
STARS_STEPS     equ     128
STARS_STEP      equ     4               ; bytes: offset on the screen, bit
STARS_WAY       equ     2*STARS_STEPS*STARS_STEP ; everything twice: no need to wrap
STARS_ON_WAY    equ     8
STARS_APART     equ     STARS_STEPS/STARS_ON_WAY*STARS_STEP

STARS_TABLE     equ     2*SCREEN_BYTES
STARS_MEMORY    equ     STARS_TABLE+STARS_WAYS*STARS_WAY

; The credits: frames per page, in the last ones of which it is wiped out.
STARS_PAGES     equ     4
STARS_PAGE      equ     160
STARS_WIPE      equ     16
STARS_WIPE_ROWS equ     9               ; lines per frame
STARS_LETTERS   equ     80              ; room for each page
STARS_FIRST     equ     30              ; the first line with letters

effect_stars:
        dc.l    stars_init
        dc.l    stars_frame
        dc.l    stars_nothing
        dc.l    vbl_handler
        dc.l    STARS_MEMORY

; stars_init
;
; In:       a5.l  its memory, cleared
; Out:      a0, a1  as the contract says
; Changes:  d0-d7, a2-a4, a6
; Stack:    none beyond the return address
; Takes:    32 frames, measured in Hatari
stars_init:
        lea     stars_ways,a0
        movea.l a5,a1
        adda.l  #STARS_TABLE,a1         ; the first of the four ways
        lea     stars_bits(pc),a3
        moveq   #0,d6                   ; where its stars are at the start: a jumble of
        moveq   #STARS_QUARTER-1,d7     ; all steps, or they would fly in rings
.way:   swap    d7
        move.w  #STARS_STEPS-1,d7
.step:  moveq   #0,d0
        move.b  (a0)+,d0                ; to the right of the middle
        moveq   #0,d1
        move.b  (a0)+,d1                ; below it
        mulu.w  #SCREEN_LINE,d1
        cmpi.w  #STARS_STEPS*5/8,d7     ; the second half of the way is brighter
        bcc.s   .dim
        addq.w  #2,d1                   ; plane 1
.dim:   move.w  d0,d2
        lsr.w   #4,d2
        lsl.w   #3,d2                   ; a group of 16 pixels
        andi.w  #15,d0
        add.w   d0,d0
        move.w  (a3,d0.w),d3            ; its bit
        neg.w   d0
        move.w  30(a3,d0.w),d4          ; and in a mirror

; To the right and down, to the left and down, and both once more upwards.
        move.w  d1,d5
        addi.w  #100*SCREEN_LINE+80,d5
        add.w   d2,d5
        movea.l a1,a2
        bsr.s   stars_store
        move.w  d1,d5
        addi.w  #100*SCREEN_LINE+72,d5
        sub.w   d2,d5
        exg     d3,d4
        bsr.s   stars_store
        moveq   #2,d5
        and.w   d1,d5
        neg.w   d1
        add.w   d5,d1
        add.w   d5,d1                   ; upwards, but the plane is the same
        move.w  d1,d5
        addi.w  #99*SCREEN_LINE+72,d5
        sub.w   d2,d5
        bsr.s   stars_store
        move.w  d1,d5
        addi.w  #99*SCREEN_LINE+80,d5
        add.w   d2,d5
        exg     d3,d4
        bsr.s   stars_store
        addq.w  #STARS_STEP,d6
        dbra    d7,.step
        adda.l  #4*STARS_WAY,a1
        swap    d7
        dbra    d7,.way

        movea.l a5,a0
        lea     stars_colours,a1
stars_nothing:
        rts

; stars_store: one step of a way, in both places of the table. Each of the four ways
; starts elsewhere.
;
; In:       a2 = the way, d6.w = 4 * step, d5.w = offset on the screen, d3.w = bit
; Out:      a2 = the next way
; Changes:  a4
stars_store:
        swap    d6
        addi.w  #37*STARS_STEP,d6
        move.w  d6,d0
        swap    d6
        add.w   d6,d0
        andi.w  #(STARS_STEPS-1)*STARS_STEP,d0
        lea     (a2,d0.w),a4
        move.w  d5,(a4)
        move.w  d3,2(a4)
        move.w  d5,STARS_STEPS*STARS_STEP(a4)
        move.w  d3,STARS_STEPS*STARS_STEP+2(a4)
        lea     STARS_WAY(a2),a2
        rts

stars_bits:
        dc.w    $8000,$4000,$2000,$1000,$0800,$0400,$0200,$0100
        dc.w    $0080,$0040,$0020,$0010,$0008,$0004,$0002,$0001

; stars_frame: move all stars by a step in the screen that is not shown, have that one
; shown from the next frame on, and write or wipe the credits in both.
;
; In:       a5.l  its memory; d0.l  frame
; Changes:  d0-d7, a0-a4
; Stack:    4 bytes beyond the return address
; Memory:   its own; the video base address
; Interrupts: safe with them on
; Takes:    up to 126,000 cycles, 79% of a PAL frame, measured in Hatari
stars_frame:
        move.l  d0,d6
        movea.l a5,a1
        btst    #0,d0
        beq.s   .screen
        adda.w  #SCREEN_BYTES,a1
.screen:
        movea.l a5,a4
        adda.l  #STARS_TABLE,a4
        moveq   #STARS_STEPS-1,d1
        and.w   d1,d0
        lsl.w   #2,d0
        lea     (a4,d0.w),a0            ; where they are now
        move.w  d6,d0
        subq.w  #2,d0
        and.w   d1,d0
        lsl.w   #2,d0
        lea     (a4,d0.w),a2            ; where they are in this screen

        moveq   #0,d7
        move.w  #STARS_WAY,d5
        moveq   #STARS_WAYS/2-1,d1
.erase: rept    2
stars_at        set     0
        rept    STARS_ON_WAY
        move.w  stars_at(a2),d0
        move.w  d7,(a1,d0.w)
stars_at        set     stars_at+STARS_APART
        endr
        adda.w  d5,a2
        endr
        dbra    d1,.erase

        moveq   #STARS_WAYS/2-1,d1
.draw:  rept    2
stars_at        set     0
        rept    STARS_ON_WAY
        move.w  stars_at(a0),d0
        move.w  stars_at+2(a0),d2
        or.w    d2,(a1,d0.w)
stars_at        set     stars_at+STARS_APART
        endr
        adda.w  d5,a0
        endr
        dbra    d1,.draw

        movea.l a1,a0
        bsr.w   screen_address

; The credits. d6 is still the frame.
        subq.l  #1,d6
        divu.w  #STARS_PAGE,d6          ; low the page, high the frame of it
        cmpi.w  #STARS_PAGES,d6
        bcc.w   stars_nothing
        move.l  d6,d0
        swap    d0
        cmpi.w  #STARS_PAGE-STARS_WIPE,d0
        bcc.w   .wipe
        cmpi.w  #STARS_LETTERS/2,d0
        bcc.w   stars_nothing

; Two letters per frame, each in both screens.
        mulu.w  #STARS_LETTERS*4,d6
        lea     stars_credits,a0
        adda.w  d6,a0
        lsl.w   #3,d0
        adda.w  d0,a0
        bsr.w   .letter
.letter:
        move.w  (a0)+,d0
        bmi.w   stars_nothing
        lea     stars_font,a1
        adda.w  (a0)+,a1
        lea     (a5,d0.w),a2
        lea     SCREEN_BYTES(a2),a3
stars_line      set     0
        rept    16
        move.l  (a1)+,d0
        move.l  d0,stars_line(a2)
        move.l  d0,stars_line(a3)
stars_line      set     stars_line+SCREEN_LINE
        endr
        rts

.wipe:  cmpi.w  #STARS_PAGES-1,d6       ; the last page stays
        beq.w   stars_nothing
        subi.w  #STARS_PAGE-STARS_WIPE,d0
        mulu.w  #STARS_WIPE_ROWS*SCREEN_LINE,d0
        lea     STARS_FIRST*SCREEN_LINE+4(a5),a2
        adda.w  d0,a2
        lea     SCREEN_BYTES(a2),a3
        move.w  #STARS_WIPE_ROWS*20-1,d1
.words: move.l  d7,(a2)
        addq.l  #8,a2
        move.l  d7,(a3)
        addq.l  #8,a3
        dbra    d1,.words
        rts
