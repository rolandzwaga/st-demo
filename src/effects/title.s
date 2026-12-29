; Effect: the logo, and below it, in the opened lower border, a text that waves past,
; 4 pixels per frame. The goat's eyes light up on every beat.
;
; The text is a picture that is there twice, once 4 pixels further to the left, in
; columns of 8 pixels. movep.l puts one line of a column into all four planes at once,
; so every column can have a height of its own.
;
; Parameter: not used
; Memory:   TITLE_MEMORY: two screens of 248 lines, and the second picture of the text
; Screen:   320 x 200 and 48 lines in the lower border, which title_frame opens
; Interrupt: vbl_handler
; PSG:      not used; follows music_beat
; Per frame: see title_frame
; Can be ended at any frame. The text is over after 1,042 frames, and stays away.
TITLE_SCREEN    equ     248*SCREEN_LINE ; a multiple of 256
TITLE_TEXT      equ     2*TITLE_SCREEN
TITLE_COLUMN    equ     32*4            ; bytes
TITLE_COLUMNS   equ     (title_strip_end-title_strip)/TITLE_COLUMN
TITLE_LAST      equ     TITLE_COLUMNS-42 ; first column on the screen, at most
TITLE_MEMORY    equ     TITLE_TEXT+TITLE_COLUMNS*TITLE_COLUMN
TITLE_GLOW      equ     8
; Nops until 60 Hz and until 50 Hz again. Found by measuring in Hatari.
TITLE_DELAY     equ     63              ; 50 to 76 work
TITLE_60HZ      equ     21              ; 14 to 29 work after that

effect_title:
        dc.l    title_init
        dc.l    title_frame
        dc.l    title_nothing
        dc.l    vbl_handler
        dc.l    TITLE_MEMORY

; title_init
;
; In:       a5.l  its memory, cleared
; Out:      a0, a1  as the contract says
; Changes:  d0-d5, a2-a3
; Stack:    none beyond the return address
; Takes:    14 frames, measured in Hatari
title_init:
        lea     loading_picture,a0
        movea.l a5,a1
        movea.l a5,a2
        adda.l  #TITLE_SCREEN,a2
        move.w  #SCREEN_BYTES/4-1,d1
.logo:  move.l  (a0)+,d0
        move.l  d0,(a1)+
        move.l  d0,(a2)+
        dbra    d1,.logo

; The text once more, 4 pixels to the left.
        lea     title_strip,a0
        lea     TITLE_COLUMN(a0),a1
        movea.l a5,a2
        adda.l  #TITLE_TEXT,a2
        move.l  #$f0f0f0f0,d2
        move.l  #$0f0f0f0f,d3
        move.w  #(TITLE_COLUMNS-1)*TITLE_COLUMN/4-1,d1
.shift: move.l  (a0)+,d0
        lsl.l   #4,d0
        and.l   d2,d0
        move.l  (a1)+,d4
        lsr.l   #4,d4
        and.l   d3,d4
        or.l    d4,d0
        move.l  d0,(a2)+
        dbra    d1,.shift

        movea.l a5,a0
        lea     loading_colours,a1
title_nothing:
        rts

; title_frame: draw the text in the screen that is not shown, have that one shown from
; the next frame on, and open the lower border of this one.
;
; In:       a5.l  its memory; d0.l  frame
; Changes:  d0-d7, a0-a4
; Stack:    8 bytes beyond the return address
; Memory:   its own; colour 15; the video base address; sync_mode, which is 50 Hz again
;           when it returns
; Interrupts: must be off or late enough: the vertical blank has just been
; PAL:      relies on line 262 being the last one displayed at 50 Hz
; Takes:    until line 263, as it waits for that. The work before takes 53,400 cycles, 33%
;           of a PAL frame, measured in Hatari.
title_frame:
        moveq   #0,d1
        move.b  music_beat,d1
        cmpi.w  #TITLE_GLOW-1,d1
        bls.s   .glow
        moveq   #TITLE_GLOW-1,d1
.glow:  add.w   d1,d1
        lea     title_eyes(pc),a0
        move.w  (a0,d1.w),d1
        bsr.w   fade_colour
        move.w  d1,palette+30.w

        move.l  d0,d1                   ; 4 pixels per frame:
        lsr.l   #1,d1                   ; the first column
        cmpi.l  #TITLE_LAST,d1
        bls.s   .there
        move.l  #TITLE_LAST,d1
.there: lsl.l   #7,d1                   ; times TITLE_COLUMN
        btst    #0,d0
        bne.s   .second
        lea     title_strip,a0
        movea.l a5,a4                   ; the screen to draw in
        movea.l a5,a3                   ; and the one that is shown
        adda.l  #TITLE_SCREEN,a3
        bra.s   .both
.second:
        movea.l a5,a0
        adda.l  #TITLE_TEXT,a0
        movea.l a5,a4
        adda.l  #TITLE_SCREEN,a4
        movea.l a5,a3
.both:  adda.l  d1,a0

        move.w  d0,d6                   ; where in the wave the first column is
        mulu.w  #5,d6
        lea     title_wave,a2
        lea     (a4),a1
        adda.w  #SCREEN_BYTES+2*SCREEN_LINE,a1
        moveq   #0,d7
        moveq   #1,d5                   ; from an even column to the next, then 7
        moveq   #40-1,d4
.column:
        andi.w  #$ff,d6
        move.w  d6,d0
        add.w   d0,d0
        move.w  (a2,d0.w),d0
        movea.l a1,a5
        adda.w  d0,a5
        movep.l d7,-2*SCREEN_LINE(a5)   ; what is left of the one before
        movep.l d7,-SCREEN_LINE(a5)
title_line      set     0
        rept    32
        move.l  (a0)+,d0
        movep.l d0,title_line(a5)
title_line      set     title_line+SCREEN_LINE
        endr
        movep.l d7,32*SCREEN_LINE(a5)
        movep.l d7,33*SCREEN_LINE(a5)
        adda.w  d5,a1
        eori.w  #1^7,d5
        addq.w  #6,d6
        dbra    d4,.column

        movea.l a4,a0
        bsr.w   screen_address

; At cycle 502 of line 262 the GLUE ends the display if the frequency is 50 Hz. 60 Hz
; too early would shorten this line, and 50 Hz too late the next one. So first find out
; to the cycle where the beam is: wait for the last line, then for its 16th byte, and
; shift 4 cycles less for every 2 bytes the video counter is ahead.
        move.l  a3,d1
        addi.l  #SCREEN_BYTES-SCREEN_LINE,d1
        lsr.l   #8,d1                   ; reached in the line before
.line:  move.b  video_count_mid.w,d0
        cmp.b   d1,d0
        bne.s   .line
        moveq   #0,d0
.byte:  move.b  video_count_low.w,d0
        cmpi.b  #$70,d0
        bcs.s   .byte
        neg.b   d0
        addi.b  #$80,d0
        lsl.l   d0,d0
        rept    TITLE_DELAY
        nop
        endr
        move.b  #0,sync_mode.w
        rept    TITLE_60HZ
        nop
        endr
        move.b  #SYNC_50HZ,sync_mode.w
        rts

title_eyes:
        dc.w    $0770,$0750,$0730,$0710,$0700,$0600,$0500,$0400
