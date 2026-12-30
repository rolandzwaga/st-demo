; Effect: a plasma over the whole monitor, all four borders open, 50 pictures a
; second, with 14 new colours in every line. The wobble of the bass pushes the waves. A text
; goes by as a shadow that falls on it.
;
; The picture stands still. A pixel of it is a step in a cycle of colours, and every
; line gets the 7 colours of its own place in that cycle: the sum of two waves that
; move against each other, and of the time. So nothing has to be drawn. What it takes
; is to write all of the palette, with a black 0 for the border, in the horizontal
; blank, where two of the three border switches are as well.
;
; The picture is in planes 0 to 2. Plane 3 is the shadow: colours 9 to 15 are 1 to 7, but
; darker. So the text is only one plane, and whatever is below it shines through. All of it is
; written again in every frame, 11 of its 26 words in each line, and always before the line it is
; for is displayed. So one screen is enough. Each of its lines can begin at any pixel:
; the text is there 16 times, each time one pixel further to the left.
;
; Not all of it: only the 29 words of each line around those that are seen. These 16 windows move
; through the memory as the text moves on, a word for every 16 pixels, and nothing in them has to
; be copied. When it has drawn all of the text, plasma_vbl shifts the column that comes next,
; 17 lines of it in each frame. So that takes 4 frames, and the text needs 5 or 6 to
; get there.
;
;       cycle   508  open the left border
;                16  256 cycles: a sample, 36, 11 words of the text, 204, and 16 for the loop
;               272  add up the waves, fetch 16 colours
;               372  open the right border
;               396  colours 0 to 7         the right edge of the picture is at 420
;               440  the stabiliser
;               460  colours 8 to 15
;
; Parameter: not used
; Memory:   PLASMA_MEMORY: the picture, the text and the tables, which are packed until then; its
;           colours at the 6 darker levels of a fade; where each part of a line of the text comes
;           from and goes to; the windows
; Screen:   all borders open, 230 bytes per line after the first
; Interrupt: plasma_vbl, which takes the CPU until the last line is drawn
; PSG:      plays the samples (samples.s); follows the wobble of the tune
; Per frame: next to nothing outside the interrupt
; Can be ended at any frame.
        include "plasma.i"              ; generated: PLASMA_SCREEN, _TEXT, _STRIDE, _COLOURS, _WAVE
PLASMA_CYCLE    equ     128*PALETTE_COLOURS*2 ; from here on they repeat
; From tools/graphics/shadow.ts:
PLASMA_ROWS     equ     68              ; lines of the text
PLASMA_LAST     equ     PLASMA_STRIDE*8 ; pixels until all of it has gone by
PLASMA_SPEED    equ     3               ; pixels per frame
PLASMA_TOP      equ     103             ; its first line in the picture, and plane 3:
PLASMA_PLACE    equ     plasma_screen+160+(PLASMA_TOP-1)*230+6
; The effect's memory. First what is unpacked, in the order of tools/build/build.ts:
plasma_screen   equ     effect_memory   ; the picture
plasma_text     equ     plasma_screen+PLASMA_SCREEN ; PLASMA_ROWS lines of PLASMA_STRIDE bytes, and some more
plasma_colours  equ     plasma_text+PLASMA_TEXT ; 233 palettes
plasma_wave1    equ     plasma_colours+PLASMA_COLOURS ; 532 words, 0 to 2048 in steps of 32
plasma_wave2    equ     plasma_wave1+PLASMA_WAVE ; 532 words, 0 to 1280 in steps of 32
plasma_bend     equ     plasma_wave2+PLASMA_WAVE ; 256+PLASMA_ROWS words, 0 to 16: pixels
; Then what is made from it:
plasma_levels   equ     plasma_bend+(256+PLASMA_ROWS)*2 ; the colours at the 6 darker levels of a fade
; For the end of each line of the text from where and to where, and behind that (PLASMA_PAIRS) the
; same for its other two parts. Room for one line more: see plasma_vbl.
plasma_goes     equ     plasma_levels+(FADE_FULL-1)*PLASMA_COLOURS
PLASMA_PAIRS    equ     (PLASMA_ROWS+1)*8
plasma_windows  equ     plasma_goes+PLASMA_PAIRS+(PLASMA_ROWS+1)*2*8
; A line of a window: the words that can be seen, wherever in the first one it begins; the word
; that is being made; and one that is written with it, but is of no use yet.
PLASMA_WORDS    equ     PLASMA_PART*2+PLASMA_REST+1
PLASMA_WIDTH    equ     2*(PLASMA_WORDS+2) ; bytes from one line of a window to the next
PLASMA_WINDOW   equ     PLASMA_ROWS*PLASMA_WIDTH ; bytes from one window to the next
PLASMA_MIDDLE   equ     PLASMA_WINDOW*15/2 ; from the first one: 16 bits with a sign reach all of them
PLASMA_FEEDS    equ     4               ; frames for a column
PLASMA_FED      equ     PLASMA_ROWS/PLASMA_FEEDS ; its lines in a frame, each in 3 of the monitor's
; How a line of the text is drawn, 26 words: 11 and 11, and before all of these the last 4.
PLASMA_PART     equ     11
PLASMA_REST     equ     4
PLASMA_EARLY    equ     30              ; lines of which the rest is drawn before the first line
; At the end the windows are as much further on as a line of the text is long.
PLASMA_MEMORY   equ     (plasma_windows+16*PLASMA_WINDOW+PLASMA_STRIDE+PLASMA_WIDTH-effect_memory+3)&-4

effect_plasma:
        dc.l    plasma_init
        dc.l    plasma_frame
        dc.l    samples_end
        dc.l    plasma_vbl
        dc.l    PLASMA_MEMORY
        dc.l    PLASMA_MEMORY

; plasma_init
;
; In:       a5.l  its memory
; Out:      a0, a1  as the contract says
; Changes:  d0-d5, a2-a4
; Stack:    4 bytes beyond the return address
; Takes:    24 frames, measured in Hatari, 17 of them to unpack; and the tape of samples, while the voice speaks
plasma_init:
        bsr.w   samples_begin
        lea     plasma_words_there,a0
        lea     plasma_screen,a1
        lea     plasma_bytes_there,a2
        bsr.w   unpack
        lea     plasma_levels,a0
        move.l  a0,plasma_shades        ; the darkest first
        moveq   #1,d3
.level: move.w  d3,d0
        bsr.w   fade_table_of
        lea     plasma_colours,a1
        move.w  #PLASMA_CYCLE/2-1,d2
        bsr.w   fade_words
        lea     -PLASMA_CYCLE(a0),a1    ; the rest is as the beginning
        move.w  #(PLASMA_COLOURS-PLASMA_CYCLE)/4-1,d2
.again: move.l  (a1)+,(a0)+
        dbra    d2,.again
        addq.w  #1,d3
        cmpi.w  #FADE_FULL,d3
        bne.s   .level

; Where the 16 windows on the text are.
        lea     plasma_banks,a3
        move.l  #plasma_windows,d0
        moveq   #16-1,d1
.window:
        move.l  d0,(a3)+
        addi.l  #PLASMA_WINDOW,d0
        dbra    d1,.window

; The text begins with more empty words than are seen of a line, but its first letter sweeps into
; the last of them. That column is shifted here. plasma_vbl does all that follow.
        lea     plasma_text+2*(PLASMA_WORDS-1),a2
        lea     plasma_windows+2*(PLASMA_WORDS-1),a3
        moveq   #PLASMA_ROWS-1,d1
.tip:   move.l  (a2),d2
        movea.l a3,a4
        moveq   #16-1,d0
.shift: move.l  d2,(a4)
        add.l   d2,d2
        lea     PLASMA_WINDOW(a4),a4
        dbra    d0,.shift
        lea     PLASMA_STRIDE(a2),a2
        lea     PLASMA_WIDTH(a3),a3
        dbra    d1,.tip

; Where the parts of its lines go to.
        lea     plasma_goes,a0
        lea     PLASMA_PAIRS(a0),a1
        move.l  #PLASMA_PLACE,d0
        moveq   #PLASMA_ROWS-1,d1
.place: addq.l  #4,a1
        move.l  d0,(a1)+
        addq.l  #4,a1
        addi.l  #PLASMA_PART*8,d0
        move.l  d0,(a1)+
        addq.l  #4,a0
        addi.l  #PLASMA_PART*8,d0
        move.l  d0,(a0)+
        addi.l  #230-2*PLASMA_PART*8,d0
        dbra    d1,.place
        clr.w   plasma_moved

        lea     plasma_screen,a0
        lea     plasma_colours,a1
        rts

; plasma_frame: the brightness of the next picture, and how far the text has moved in it.
;
; In:       d0.l  frame
; Changes:  d0-d1, a0
; Stack:    none beyond the return address
; Interrupts: safe with them on. Has to be done before the next one: see borders.s
plasma_frame:
        addq.w  #1,d0
        mulu.w  #PLASMA_SPEED,d0
        cmpi.l  #PLASMA_LAST,d0
        bls.s   .there
        move.w  #PLASMA_LAST,d0
.there: move.w  d0,plasma_moved

        move.w  fade_level(pc),d0
        cmpi.w  #FADE_FULL,d0
        beq.s   .full
        subq.w  #1,d0
        mulu.w  #PLASMA_COLOURS,d0
        lea     plasma_levels,a0
        adda.l  d0,a0
        move.l  a0,plasma_shades
        rts
.full:  move.l  #plasma_colours,plasma_shades
        rts

plasma_shades:  ds.l    1               ; the colours at the present brightness
plasma_banks:   ds.l    16              ; the windows on the text, 0 to 15 pixels further to the left
plasma_stack:   ds.l    1               ; the stack pointer while plasma_vbl uses it for its own ends
plasma_fed:     ds.l    1               ; the word of the text that is shifted next
; For each of the PLASMA_FEEDS frames in which a column is shifted: from where, and to where. As
; for a text that has not moved yet.
plasma_feeds:
row     set     0
        rept    PLASMA_FEEDS
        dc.l    plasma_text+2*PLASMA_WORDS+row*PLASMA_STRIDE
        dc.l    plasma_windows+PLASMA_MIDDLE+2*PLASMA_WORDS+row*PLASMA_WIDTH
row     set     row+PLASMA_FED
        endr
plasma_moved:   ds.w    1               ; the first pixel of the text that is seen

; What plasma_vbl still has to wait for the top border, in turns of 12 cycles.
PLASMA_DELAY    equ     17

; The switches of borders.s, at the same cycles, but with no 2 in a register: the addresses in
; a0 and a1 have the right bits (docs/borders.md). So d0 is free to count the lines.
plasma_left macro
        move.w  a0,(a0)
        nop
        move.w  d1,(a0)
        endm

plasma_right macro
        move.w  d1,(a1)
        move.w  a1,(a1)
        endm

; plasma_fetch: 100 cycles. The colours of the next line, in d2-d7 and a5-a6.
plasma_fetch macro
        move.w  (a2)+,d2
        add.w   (a3)+,d2
        movem.l (a4,d2.w),d2-d7/a5-a6
        endm

; plasma_sample: 36 cycles. The sample of a line. The user stack pointer goes through them, as
; no other register is left. Changes d7 and a6.
plasma_sample macro
        move.l  usp,a6                  ; 4
        move.w  (a6)+,d7                ; 8
        movep.w d7,psg_select-shift_mode(a0) ; 20 with the wait of the bus
        move.l  a6,usp                  ; 4
        endm

; plasma_words: \1 words of the text to every fourth word of the screen, 28 cycles and 16 for each.
plasma_words macro
        movem.l (sp)+,a5-a6
plasma_at       set     0
        rept    \1
        move.w  (a5)+,plasma_at(a6)
plasma_at       set     plasma_at+8
        endr
        endm

; plasma_shift: d2.l to \2 of the windows, from window \1 on, and one pixel further to the left
; for each. 16 cycles for each, and 8 between two.
plasma_shift macro
plasma_into     set     (\1)*PLASMA_WINDOW-PLASMA_MIDDLE
        move.l  d2,plasma_into(sp)
        rept    \2-1
plasma_into     set     plasma_into+PLASMA_WINDOW
        add.l   d2,d2
        move.l  d2,plasma_into(sp)
        endr
        endm

; plasma_line: 256 cycles, from cycle 272 of a line to 16 of the next one. After it 256 more
; are left, in which d2-d7 and a5-a6 are free.
plasma_line macro
        plasma_fetch
        plasma_right
        wait_nops 2
        movem.l d2-d5,palette.w         ; 44
        plasma_left                     ; the stabiliser
        movem.l d6-d7/a5-a6,palette+16.w ; 44
        nop
        plasma_left
        endm

; plasma_vbl: level 4 interrupt handler, in place of borders_vbl, which explains
; the borders and what this needs.
;
; Changes:  nothing
; Stack:    80 bytes beyond the exception frame. While the text is drawn, the stack pointer
;           goes through plasma_goes, and after that down the windows. Nothing may need a
;           stack then, and nothing does.
; Memory:   as borders_vbl, all of the palette, plasma_goes, plane 3 of plasma_screen, the windows, and what
;           samples_open and samples_close change
; PAL:      as borders_vbl. It draws the text in lines 26 to 31, and while lines 35 to 189 are
;           displayed. The text is in lines 137 to 204, so each line of it is there before it
;           is displayed.
; Takes:    until line 308; 512 cycles for every line
plasma_vbl:
        samples_open
        addq.l  #1,_frclock.w
        music_write
        music_move
        move.l  _frclock.w,d6
        samples_play                    ; line 1
        music_fill

; Where the waves are in this frame. The bass moves them a frame ahead.
        sub.l   effect_started,d6
        moveq   #0,d7
        move.b  music_ready+PLAY_WOBBLE(pc),d7
        add.w   d7,d7                   ; 2 lines per step of the volume
        add.w   d6,d7                   ; 3 lines per frame
        add.w   d6,d7
        add.w   d6,d7
        andi.w  #$ff,d7
        add.w   d7,d7
        wait_nops 2
        samples_play                    ; line 2

; Where each line of the text begins. It bends with the first wave. Three of them take a line of
; the monitor. The text has two lines less than this has turns for, so there is room for one more.
        lea     plasma_bend,a0
        adda.w  d7,a0
        lea     plasma_banks,a1
        lea     plasma_goes,a3
        lea     PLASMA_PAIRS(a3),a4
        move.w  plasma_moved,d1
        moveq   #0,d4                   ; from the first line of the text to this one
        move.w  #PLASMA_WIDTH,d5
        moveq   #(PLASMA_ROWS+2)/3-1,d0
        wait_nops 3
.rows:
plasma_row      set     0
        rept    3
        move.w  (a0)+,d2
        add.w   d1,d2                   ; the first pixel
        moveq   #15,d3
        and.w   d2,d3
        add.w   d3,d3
        add.w   d3,d3
        movea.l (a1,d3.w),a2
        lsr.w   #4,d2
        add.w   d2,d2                   ; and the bytes to its word
        add.w   d4,d2
        adda.w  d2,a2
        add.w   d5,d4
        move.l  a2,2*plasma_row(a4)
        lea     PLASMA_PART*2(a2),a2
        move.l  a2,2*plasma_row+8(a4)
        lea     PLASMA_PART*2(a2),a2
        move.l  a2,plasma_row(a3)
plasma_row      set     plasma_row+8
        endr
        lea     3*8(a3),a3
        lea     3*16(a4),a4
        samples_play                    ; lines 3 to 25
        dbra    d0,.rows

; The end of the text's first lines.
        lea     shift_mode.w,a0
        lea     sync_mode.w,a1
        move.l  sp,plasma_stack
        lea     plasma_goes,sp
        move.l  a6,usp
        moveq   #PLASMA_EARLY/5-1,d0
        move.w  d7,d4                   ; plasma_sample changes d7
        wait_nops 3
.early: rept    5
        plasma_words PLASMA_REST
        endr
        plasma_sample                   ; lines 26 to 31
        wait_nops 1
        dbra    d0,.early
        move.l  usp,a6

        moveq   #2,d0                   ; 50 Hz, for open_top
        moveq   #0,d1                   ; low resolution, 60 Hz
        lea     plasma_wave1,a2
        adda.w  d4,a2
        lea     plasma_wave2,a3         ; 2 lines per frame the other way
        move.w  d6,d3
        neg.w   d3
        add.w   d3,d3
        andi.w  #$ff,d3
        add.w   d3,d3
        adda.w  d3,a3
        movea.l plasma_shades,a4        ; 2 of 128 positions per frame
        move.w  d6,d3
        add.w   d3,d3
        andi.w  #$7f,d3
        lsl.w   #5,d3
        adda.w  d3,a4
        wait_nops 41
        samples_play                    ; line 32

; The first line has its side borders closed and no time for a palette before it. It
; gets that of the second. 192 cycles.
        move.w  (a2),d2
        add.w   (a3),d2
        move.l  a6,usp
        movem.l (a4,d2.w),d2-d7/a5-a6
        movem.l d2-d5,palette.w
        movem.l d6-d7/a5-a6,palette+16.w
        samples_follow d2,a5
        wait_nops 59
        plasma_sample                   ; line 33

        open_top PLASMA_DELAY

; In the first line. From here it is 276 cycles to the next.
        plasma_sample
        wait_nops 12
        plasma_fetch
        movem.l d2-d5,palette.w
        nop
        movem.l d6-d7/a5-a6,palette+16.w

        plasma_left
        plasma_sample
        move.w  #(PLASMA_ROWS-PLASMA_EARLY)/2,d0 ; 8
        wait_nops 53
; The end of its other lines, two at a time.
.rest:  plasma_line
        plasma_sample
        plasma_words PLASMA_REST
        plasma_words PLASMA_REST
        wait_nops 5
        subq.w  #1,d0                   ; 4
        bne.w   .rest                   ; 12, taken or not

        plasma_line
        plasma_sample
        lea     8(sp),sp                ; 8: the line that the text does not have
        move.w  #PLASMA_ROWS*2,d0       ; 8
        wait_nops 51
.text:  plasma_line
        plasma_sample
        plasma_words PLASMA_PART
        subq.w  #1,d0
        bne.w   .text

        plasma_line
        plasma_sample
PLASMA_DRAWN    equ     (PLASMA_ROWS-PLASMA_EARLY)/2+1+PLASMA_ROWS*2+1
; The next column of the windows: where it is in the text, and where in the windows. 220 cycles.
        move.w  plasma_moved(pc),d2     ; 12
        lsr.w   #4,d2                   ; 16
        add.w   d2,d2                   ; 4
        moveq   #PLASMA_FEEDS-1,d3      ; 4
        and.w   (_frclock+2).w,d3       ; 12
        lsl.w   #3,d3                   ; 12
        lea     plasma_feeds,a6         ; 12
        movem.l (a6,d3.w),a5-a6         ; 36
        adda.w  d2,a5                   ; 8
        adda.w  d2,a6                   ; 8
        movea.l a6,sp                   ; 4
        move.l  a5,plasma_fed           ; 20
        move.w  #PLASMA_FED,d0          ; 8
        wait_nops 16
; Three lines of the monitor for one of the text. The long has the word for a window, and one
; behind it that gets its last pixels when its own turn comes.
.feed:  plasma_line
        plasma_sample
        movea.l plasma_fed(pc),a5       ; 16
        move.l  (a5),d2                 ; 12
        plasma_shift 0,6                ; 136
        lea     PLASMA_STRIDE(a5),a5    ; 8
        move.l  a5,plasma_fed           ; 20
        wait_nops 7
        plasma_line
        plasma_sample
        movea.l plasma_fed(pc),a5
        move.l  -PLASMA_STRIDE(a5),d2   ; 16
        lsl.l   #6,d2                   ; 20
        plasma_shift 6,6                ; 136
        wait_nops 8
        plasma_line
        plasma_sample
        movea.l plasma_fed(pc),a5
        move.l  -PLASMA_STRIDE(a5),d2
        lsl.l   #8,d2                   ; 24
        lsl.l   #4,d2                   ; 16
        plasma_shift 12,4               ; 88
        lea     PLASMA_WIDTH(sp),sp     ; 8
        wait_nops 9
        subq.w  #1,d0
        bne.w   .feed

        plasma_line
        plasma_sample
        move.w  #LAST_LINE-FIRST_LINE-1-PLASMA_DRAWN-3*PLASMA_FED-1,d0
        wait_nops 53
.upper: plasma_line
        plasma_sample
        wait_nops 51
        subq.w  #1,d0
        bne.w   .upper

; Line 262, with the 60 Hz that opens the bottom border instead of colours 8 to 15.
        plasma_fetch
        plasma_right
        wait_nops 2
        movem.l d2-d5,palette.w
        plasma_left
        wait_nops 4
        move.w  d1,(a1)                 ; cycle 480
        wait_nops 6
; Line 263, with the way back to 50 Hz.
        plasma_left
        move.w  a1,(a1)                 ; cycle 20
        plasma_sample
        wait_nops 53
        plasma_line
        plasma_sample
        move.w  #BLANK_LINE-LAST_LINE-3,d0
        wait_nops 53
.lower: plasma_line
        plasma_sample
        wait_nops 51
        subq.w  #1,d0
        bne.w   .lower
        plasma_line

.done:  move.l  usp,a6
        movea.l plasma_stack,sp
        samples_close SAMPLES_TAIL
