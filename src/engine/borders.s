; Opening the screen's borders, any combination of them.
;
; The includer sets OPEN_TOP, OPEN_BOTTOM, OPEN_LEFT, OPEN_RIGHT and RASTER to 0
; or 1 before including this file. RASTER adds a vertical bar behind the picture
; with another colour in every line; the includer then provides raster_colours,
; one palette word for each displayed line after the first.
;
; docs/borders.md explains how it works, what was measured, and how the picture
; has to be laid out in memory. What is written where, and why, comes from Alien
; of ST Connexion, "Overscan Techniques", Alive 9 and 11, and Flix of Delta Force,
; "Fullscreen-Programming". Scanlines and cycles are Hatari's, counted from 0, in
; a 50 Hz frame of 313 scanlines of 512 cycles.

; Found by measuring in Hatari where the writes end up.
TOP_DELAY       equ     1359
SYNC_NOPS       equ     67

NORMAL_LINE     equ     63              ; first displayed line, 50 Hz
FIRST_LINE      equ     34              ; the same with the top border open
LAST_LINE       equ     262             ; last displayed line, 50 Hz
END_LINE        equ     310             ; first line after an open bottom border
BLANK_LINE      equ     308             ; and the first of those that cannot be seen any more

; How often to look for the first line, 24 cycles each time: a few lines longer
; than it takes to come.
        ifne    OPEN_TOP
SYNC_TRIES      equ     100
        else
SYNC_TRIES      equ     720
        endc

; wait_nops: do nothing for this many times 4 cycles, in line.
wait_nops macro
        rept    \1
        nop
        endr
        endm

; The three switches. Each takes the same time whether it is wanted or not. A
; move.b dn,(an) takes 8 cycles and writes in the second four of them.
;
; d0.b = 2 high resolution and 50 Hz, d1.b = 0 low resolution and 60 Hz
; a0 = shift_mode, a1 = sync_mode

; 20 cycles. High resolution at cycle 0 of the line, low again at 12.
switch_left macro
        ifne    OPEN_LEFT
        move.b  d0,(a0)
        nop
        move.b  d1,(a0)
        else
        wait_nops 5
        endc
        endm

; 16 cycles. 60 Hz at cycle 376, 50 Hz again at 384.
switch_right macro
        ifne    OPEN_RIGHT
        move.b  d1,(a1)
        move.b  d0,(a1)
        else
        wait_nops 4
        endc
        endm

; 20 cycles. High resolution at cycle 444, low again at 456. Without it the
; Shifter is left with a line that is not a multiple of 8 bytes, and shifts the
; next ones. A line with only the right border open does not need it.
switch_stabilise macro
        ifne    OPEN_LEFT
        move.b  d0,(a0)
        nop
        move.b  d1,(a0)
        else
        wait_nops 5
        endc
        endm

; line_middle: the time between the left and the right switch, \1 nops of it. The
; raster takes 5 of them for two palette writes, always at the same cycles: colour
; 0 changes at cycle 184 and goes back at 264.
line_middle macro
        ifne    RASTER
        wait_nops \1-49
        move.w  (a2)+,(a3)              ; 12 cycles, writes in the last four
        wait_nops 18
        move.w  d1,(a3)                 ; 8 cycles, the same
        wait_nops 26
        else
        wait_nops \1
        endc
        endm

; open_top: open the top border and synchronise, \1 turns of 12 cycles after the
; start. A handler has to have the same number of cycles before it as borders_vbl, or
; make up for the difference. Ends SYNC_NOPS+2 nops before cycle 508 of the first
; line. Goes to .done if the border did not open.
;
; Changes:  d4, d5
open_top macro
; Top: at cycle 502 of line 33 the GLUE starts the display if the frequency is
; 60 Hz. The interrupt comes within a few cycles of the same place. The pulse
; may come some 25 cycles earlier or 30 later.
        move.w  #\1-1,d4
.top:   dbra    d4,.top
        ifne    OPEN_TOP
        move.b  d1,(a1)
        wait_nops 14
        move.b  d0,(a1)
        endc

; Synchronise with the first displayed line: the video counter's lowest byte
; leaves 0 when the line's first bytes are fetched, and then advances by 2 every
; 4 cycles. The shift takes 4 cycles less for every 2 the counter is ahead, so
; that everything after it is at the same cycle in every frame.
        moveq   #0,d5
        move.w  #SYNC_TRIES-1,d4
.sync:  move.b  video_count_low.w,d5
        dbne    d4,.sync
        beq.w   .done                   ; the top border did not open
        neg.w   d5
        lsl.l   d5,d5
        endm

; For handlers that do other work between the switches, with d7 as their count of lines.
; A line is switch_left, 89 nops, switch_right, 13, switch_stabilise, 12. At the end of a
; loop, subq and bne take 4 of the 12.

; line_setting_d7: a line in which nothing is done but to set d7 to \1.
line_setting_d7 macro
        switch_left
        move.w  #\1,d7                  ; 8 cycles
        wait_nops 87
        switch_right
        wait_nops 13
        switch_stabilise
        wait_nops 12
        endm

; lines_idle: d7 lines in which nothing is done.
lines_idle macro
.idle\@:
        switch_left
        wait_nops 89
        switch_right
        wait_nops 13
        switch_stabilise
        wait_nops 8
        subq.w  #1,d7
        bne.w   .idle\@
        endm

; open_bottom: line 262, whose end opens the bottom border, and 263. Sets d7 to \1.
; borders_vbl below has the same with its reasons.
open_bottom macro
        switch_left
        wait_nops 89
        switch_right
        wait_nops 13
        switch_stabilise
        wait_nops 4
        move.b  d1,(a1)                 ; cycle 480
        wait_nops 6
        switch_left
        move.b  d0,(a1)                 ; cycle 20
        move.w  #\1,d7                  ; 8 cycles
        wait_nops 85
        switch_right
        wait_nops 13
        switch_stabilise
        wait_nops 12
        endm

; borders_vbl: level 4 interrupt handler, once per frame. Keeps the CPU for
; itself until the last displayed line has been drawn.
;
; Changes:  nothing
; Stack:    44 bytes beyond the exception frame
; Memory:   _frclock; the video registers sync_mode and shift_mode, which are
;           50 Hz and low resolution again when it returns; colour 0;
;           what music_tick changes
; PAL:      relies on 313 lines of 512 cycles. No other interrupt may be served
;           while it runs: interrupts_take has seen to that.
; Needs:    the CPU asleep in a stop instruction when the interrupt comes. Running
;           code finishes its instruction first, and one mulu can already take too
;           long for the top border. A frame that comes too late keeps its borders;
;           the next one is on time again.
;           The picture on a 256-byte boundary.
borders_vbl:
        movem.l d0-d5/a0-a3,-(sp)
        addq.l  #1,_frclock.w
        bsr.w   music_tick              ; always takes the same time
        lea     shift_mode.w,a0
        lea     sync_mode.w,a1
        ifne    RASTER
        lea     raster_colours,a2
        else
        wait_nops 3                     ; as long as the lea
        endc
        lea     palette.w,a3
        moveq   #2,d0
        moveq   #0,d1
; d2 and d3 are not read any more. They stay for the time they take: TOP_DELAY counts it.
        moveq   #SYNC_50HZ,d2
        moveq   #0,d3

        open_top TOP_DELAY
        wait_nops SYNC_NOPS

        ifne    OPEN_TOP
        move.w  #LAST_LINE-FIRST_LINE-1,d4
        else
        move.w  #LAST_LINE-NORMAL_LINE-1,d4
        endc

; One line per pass, 128 nops long, from cycle 508 of the line before.
.line:  switch_left
        line_middle 89
        switch_right
        wait_nops 13
        switch_stabilise
        wait_nops 8
        subq.w  #1,d4
        bne.w   .line                   ; 12 cycles, taken or not

; Bottom: at cycle 502 of line 262 the GLUE ends the display if the frequency is
; 50 Hz. This is line 262, then the beginning of 263.
        switch_left
        line_middle 89
        switch_right
        wait_nops 13
        switch_stabilise
        wait_nops 4
        ifne    OPEN_BOTTOM
        move.b  d1,(a1)                 ; cycle 480
        else
        wait_nops 2
        endc
        ifne    OPEN_BOTTOM
        move.w  #END_LINE-LAST_LINE-2,d4 ; 8 cycles
        wait_nops 4
        switch_left
        move.b  d0,(a1)                 ; cycle 20
        line_middle 87
        switch_right
        wait_nops 13
        switch_stabilise
        wait_nops 12
.lower: switch_left
        line_middle 89
        switch_right
        wait_nops 13
        switch_stabilise
        wait_nops 8
        subq.w  #1,d4
        bne.w   .lower
        endc

.done:  movem.l (sp)+,d0-d5/a0-a3
        rte
