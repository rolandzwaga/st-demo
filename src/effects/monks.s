; Effect: the procession, over the whole monitor, all four borders open. Hooded monks with torches come out of a cathedral, step
; by step with the drum. They stop, their hoods come up, and in the dark that is in them eyes open.
;
; A step is 12 pictures of 416 x 152 pixels, every one of which is a new one everywhere. What is above does not move. A picture has
; three inks and black: two planes. So two pictures are in one screen, and the colours say which one is seen: planes 0 and 1,
; or 2 and 3. The next one is copied into the two that are not seen, half of it in a frame, by the lines themselves: each has
; 9 move.l for it, 216 cycles, between the switches that open its borders. There is no other time: 50 frames a second go to the
; borders and the colours, and a picture is there for 3 or 4 of them.
;
;       cycle   508  open the left border
;                16  the colours of the next line, 9 longs of the next picture
;               372  open the right border
;               396  colours 0 to 7
;               440  the stabiliser
;               460  colours 8 to 15
;
; The inks are other ones in every line. There is a table of them for each strength of the light, one for the gate, above, and
; one for the torches below.
;
; The pictures: the monks on the right are the mirror image of those on the left, half a step further. So the second half of the
; pictures are the first ones mirrored, which monks_init does. The pictures of the hoods are read once.
;
; When the hoods are up nothing is copied any more, and the two planes that are left are for the eyes: a few longs per frame, from
; a list, which are written when the picture has been drawn.
;
; Everything follows the place in the tune. tools/graphics/procession.ts makes the tables, and has a model of all of it.
;
; Parameter: not used
; Memory:   MONKS_MEMORY
; Screen:   all borders open, 230 bytes per line after the first
; Interrupt: monks_vbl, which takes the CPU until the last line is drawn
; PSG:      not used
; Per frame: nothing outside the interrupt
; Can be ended at any frame. It does not follow the fades: it begins and ends in the dark.
        include "monks.i"               ; generated: how long the parts are

MONKS_LINE      equ     230             ; bytes from one line of the screen to the next
MONKS_PICTURE   equ     MONKS_LINES*MONKS_GROUPS*4 ; two planes, only the lines that move
MONKS_HALF      equ     MONKS_PICTURE/2 ; what is copied in a frame
MONKS_PICTURES  equ     MONKS_STEPS+MONKS_RAISES
MONKS_SCREEN    equ     160+(MONKS_ROWS+1)*MONKS_LINE
MONKS_ACROSS    equ     MONKS_GROUPS*4  ; bytes of a line of a picture
MONKS_STRONG    equ     MONKS_ROWS*8    ; the inks of all lines, for one strength

; The effect's memory. Behind the pictures there is half of an empty one, which nothing is written to.
monks_pictures  equ     effect_memory
; Then what is unpacked, in the order of processionParts in procession.ts:
monks_inks      equ     monks_pictures+MONKS_PICTURES*MONKS_PICTURE+MONKS_HALF ; 0 and three inks
monks_script    equ     monks_inks+MONKS_INKS ; 8 bytes for each frame
monks_changes   equ     monks_script+MONKS_SCRIPT ; the eyes: where in the screen, and what is there from now on, longs
monks_eye_inks  equ     monks_changes+MONKS_CHANGES
monks_top       equ     monks_eye_inks+MONKS_EYE_INKS ; what does not move, two planes. It is only there while monks_init runs
monks_screen    equ     (monks_top+255)/256*256
monks_end       equ     monks_screen+MONKS_SCREEN
MONKS_MEMORY    equ     (monks_end-effect_memory+3)/4*4

; Meanwhile, in the screen: a picture as it is unpacked, one that is empty, and a table.
monks_unpacked  equ     monks_screen
monks_empty     equ     monks_unpacked+MONKS_PICTURE
monks_turned    equ     monks_empty+MONKS_PICTURE ; the bits of a byte in reverse, for each byte
monks_top_kept  equ     (monks_end-MONKS_TOP)/2*2

; In a record of monks_script:
MONKS_GATE      equ     0               ; .b    the strength of the light above
MONKS_TORCHES   equ     1               ; .b    and below
MONKS_SHOWN     equ     2               ; .b    0: planes 0 and 1; 4: planes 2 and 3; 8: 0 and 1, and the eyes
MONKS_EYES      equ     3               ; .b    which colours these have
MONKS_NEXT      equ     4               ; .b    which half of which picture is copied
MONKS_WHERE     equ     5               ; .b    and where to: 0 or 1, the half, and 2 for planes 2 and 3
MONKS_FROM      equ     6               ; .w    what changes in the eyes, in monks_changes. It ends where the next record's begins
MONKS_RECORD    equ     8

effect_monks:
        dc.l    monks_init
        dc.l    monks_nothing
        dc.l    monks_nothing
        dc.l    monks_vbl
        dc.l    MONKS_MEMORY
        dc.l    0                       ; monks_init does that where it matters

; monks_init
;
; In:       a5.l  its memory
; Out:      a0, a1  as the contract says
; Changes:  d0-d7, a2-a6
; Stack:    8 bytes beyond the return address
; Interrupts: safe with them on
; Takes:    70 frames, measured in Hatari, 31 of them to unpack
monks_init:
        move.w  music_length(pc),d0     ; so many frames are left when this part begins
        addi.w  #4*(MONKS_BEGINS+1),d0
        move.w  d0,monks_base

; The pictures. First the last one of the hoods, each of the others as what is different from the one before it.
        lea     monks_words_there,a0
        lea     monks_bytes_there,a2
        move.l  #monks_empty+MONKS_PICTURE,a0
        move.l  #MONKS_PICTURE,d1
        bsr.w   memory_clear
        movea.l #monks_inks,a0          ; the half of a picture that stays empty
        move.l  #MONKS_HALF,d1
        bsr.w   memory_clear
        lea     monks_words_there,a0
        movea.l #monks_empty,a6
        movea.l #monks_pictures+(MONKS_PICTURES-1)*MONKS_PICTURE,a4
        moveq   #MONKS_RAISES-1,d7
.raise: bsr.w   monks_picture
        movea.l a4,a6
        lea     -MONKS_PICTURE(a4),a4
        dbra    d7,.raise
        movea.l #monks_pictures,a4
        moveq   #MONKS_STEPS/2-1,d7
.step:  bsr.w   monks_picture
        movea.l a4,a6
        lea     MONKS_PICTURE(a4),a4
        dbra    d7,.step
; The tables come behind them.
        movea.l #monks_inks,a1
        bsr.w   unpack
        lea     monks_sums(pc),a0
        bsr.w   unpack_sums

        movea.l #monks_turned,a3
        movea.l a3,a0
        moveq   #0,d0
.byte:  move.w  d0,d1
        moveq   #8-1,d2
.bit:   lsr.b   #1,d1
        addx.b  d3,d3
        dbra    d2,.bit
        move.b  d3,(a0)+
        addq.b  #1,d0
        bne.s   .byte

; The second half of the pictures of a step. The picture begins 4 pixels into the first 16. So the byte in which a pixel is
; and the one in which its mirror image is are 52 together: from the middle of two words to the middle of two words.
        movea.l #monks_pictures,a0
        movea.l #monks_pictures+MONKS_STEPS/2*MONKS_PICTURE,a1 ; d0 = 0
        move.w  #MONKS_STEPS/2*MONKS_LINES-1,d7
.line:
into    set     0
        rept    MONKS_GROUPS
from    set     2*MONKS_GROUPS-2-into   ; the byte that comes first in the picture, and the one before it
plane   set     0
        rept    2
        move.b  from/2*4+plane(a0),d0   ; 12
        move.b  (a3,d0.w),(a1)+         ; 20
        ifne    from
        move.b  from/2*4-3+plane(a0),d0
        move.b  (a3,d0.w),(a1)+
        else
        clr.b   (a1)+                   ; that is beside the monitor
        endc
plane   set     plane+2
        endr
into    set     into+2
        endr
        lea     MONKS_ACROSS(a0),a0
        dbra    d7,.line

; The screen. What does not move goes into all four planes. The place that it was unpacked to is needed first.
        movea.l #monks_top+MONKS_TOP,a0
        movea.l #monks_top_kept+MONKS_TOP,a1
        move.w  #MONKS_TOP/4-1,d0
.keep:  move.l  -(a0),-(a1)
        dbra    d0,.keep
        movea.l #monks_top_kept,a0
        move.l  #monks_top_kept-monks_screen,d1
        andi.w  #-4,d1                  ; the first words are written anyway
        bsr.w   memory_clear
        movea.l #monks_top_kept,a1
        movea.l #monks_screen,a0
        moveq   #160/8-1,d1
        move.w  #MONKS_FIRST-1,d2
.top:
.group: move.l  (a1)+,d0
        move.l  d0,(a0)+
        move.l  d0,(a0)+
        dbra    d1,.group
        tst.w   d2
        beq.s   .topped
        cmpi.w  #MONKS_FIRST-1,d2
        beq.s   .second                 ; the first line has nothing beside the picture
        lea     MONKS_LINE-8*MONKS_GROUPS(a0),a0
.second: moveq  #MONKS_GROUPS-1,d1
        dbra    d2,.top
.topped: movea.l #monks_end,a0
        move.l  #monks_end-monks_top_kept+2,d1
        andi.w  #-4,d1
        bsr.w   memory_clear
        ifgt    monks_screen+MONKS_FIRST*MONKS_LINE-monks_top_kept
        fail    "monks_init: what is kept lies where it goes to"
        endc

        lea     monks_screen,a0
        lea     monks_inks,a1           ; without any light: black
monks_nothing:
        rts

monks_sums:
        dc.l    monks_script+MONKS_SCRIPT-2*MONKS_SCRIPT_SUMS-MONKS_RECORD
        dc.w    MONKS_SCRIPT_SUMS,MONKS_RECORD
        dc.l    0

; monks_picture: unpack what is different in a picture, which is column by column, each of 16 pixels in two planes, and
; put it together with the other one.
;
; In:       a0.l, a2.l  the streams; a4.l  where to; a6.l  the other picture
; Out:      a0.l, a2.l  what comes behind it in the streams
; Changes:  d0-d6, a1, a3, a5
; Stack:    12 bytes beyond the return address
; Memory:   monks_unpacked
; Interrupts: safe
; Takes:    3 to 4 frames, measured in Hatari
monks_picture:
        movea.l #monks_unpacked,a1
        bsr.w   unpack
        movem.l a0/a2,-(sp)
        movea.l #monks_unpacked,a0
        movea.l a6,a1
        movea.l a4,a2
        moveq   #MONKS_ACROSS/4-1,d2
.column:
        moveq   #MONKS_LINES/38-1,d3
.lines:
line    set     0
        rept    38
        move.l  (a0)+,d0                ; 12
        move.l  line(a1),d1             ; 16
        eor.l   d1,d0                   ; 8
        move.l  d0,line(a2)             ; 16
line    set     line+MONKS_ACROSS
        endr
        lea     line(a1),a1
        lea     line(a2),a2
        dbra    d3,.lines
        lea     4-MONKS_PICTURE(a1),a1
        lea     4-MONKS_PICTURE(a2),a2
        dbra    d2,.column
        movem.l (sp)+,a0/a2
        rts
        ifne    MONKS_LINES%38
        fail    "monks_picture: that is not a multiple of 38 lines"
        endc

monks_base:     ds.w    1               ; what music_at is in frame 0 of this effect
monks_rim:      ds.l    1               ; the colours of the eyes, twice each: around them,
monks_core:     ds.l    1               ; and inside

; What monks_vbl still has to wait for the top border, in turns of 12 cycles.
MONKS_DELAY     equ     1293

; The colours of the next line, from a2.
;
; monks_inks_low: 36 cycles. Planes 0 and 1 are seen. All colours are in d2-d5, twice.
monks_inks_low macro
        movem.l (a2)+,d2-d3             ; 28    black and ink 1, inks 2 and 3
        move.l  d2,d4                   ; 4
        move.l  d3,d5                   ; 4
        endm
; monks_inks_high: 76 cycles. Planes 2 and 3 are seen, so each colour is there 4 times: in d2-d7 and a3-a4. d2 and d3 are 0.
monks_inks_high macro
        movem.l (a2)+,d4/d6             ; 28
        move.l  d4,d5                   ; 4     ink 1
        swap    d4                      ; 4
        move.w  d5,d4                   ; 4
        move.l  d4,d5                   ; 4
        move.l  d6,d7                   ; 4     inks 2 and 3 change places
        swap    d7                      ; 4
        movea.l d7,a3                   ; 4
        move.w  d6,d7                   ; 4     ink 3
        move.w  a3,d6                   ; 4     ink 2
        movea.l d7,a3                   ; 4
        movea.l d7,a4                   ; 4
        move.l  d6,d7                   ; 4
        endm

; monks_copy: 216 cycles. 9 longs of the next picture, from \1 on.
monks_copy macro
group   set     \1
        rept    9
        move.l  (a5)+,group*8(a6)       ; 24
group   set     group+1
        endr
        endm

; The rest of a line, 156 cycles: the switches, which are those of plasma.s, and the colours. \1 are colours 8 to 15.
monks_ends macro
        plasma_right
        wait_nops 2
        movem.l d2-d5,palette.w         ; 44
        plasma_left                     ; the stabiliser
        movem.l \1,palette+16.w         ; 44
        nop
        plasma_left
        endm

; monks_begin: until the first line, after which the lines are the same in all three. \1 nops for what the colours need less.
monks_begin macro
        wait_nops \1
        lea     shift_mode.w,a0
        lea     sync_mode.w,a1
        moveq   #2,d0                   ; 50 Hz, for open_top
        moveq   #0,d1                   ; low resolution, 60 Hz
        open_top MONKS_DELAY
        wait_nops 69                    ; 276 cycles
        plasma_left
        wait_nops 2
        endm

; monks_three: three lines, in which one line of the next picture is copied. 1,520 cycles: there are 16 for a loop.
;
; \1 the colours, \2 colours 8 to 15, \3 the nops of a line
monks_three macro
        monks_inks_\1
        monks_copy 0
        wait_nops \3-4
        monks_ends \2
        monks_inks_\1
        monks_copy 9
        wait_nops \3
        monks_ends \2
        monks_inks_\1
        monks_copy 18
        lea     MONKS_LINE(a6),a6       ; 8
        wait_nops \3-2
        monks_ends \2
        endm

; monks_bottom: from the switch at the end of line 262 on, and line 263. Colours 8 to 15 have to wait: the 60 Hz that open the
; bottom border come instead. Then the lines below, in which nothing is copied.
;
; \1 the colours, \2 colours 8 to 15, \3 nops of a line
monks_bottom macro
        plasma_right
        wait_nops 2
        movem.l d2-d5,palette.w
        plasma_left
        wait_nops 4
        move.w  d1,(a1)                 ; cycle 480
        wait_nops 6
        plasma_left
        move.w  a1,(a1)                 ; cycle 20
        move.w  #BLANK_LINE-LAST_LINE-2,d0 ; 8
        monks_inks_\1
        wait_nops \3
        monks_ends \2
        wait_nops 4
.lower: monks_inks_\1
        wait_nops \3
        monks_ends \2
        subq.w  #1,d0                   ; 4
        bne.w   .lower                  ; 12, taken or not
        endm

; monks_vbl: level 4 interrupt handler, in place of borders_vbl, which explains the borders and what this needs.
;
; Changes:  nothing
; Stack:    70 bytes beyond the exception frame
; Memory:   as borders_vbl, all of the palette, monks_screen, the variables above, the user stack pointer
; PAL:      as borders_vbl. Until the top border is opened everything takes the same time in every frame.
; Takes:    until line 308; 512 cycles for every line. Then up to 1,300 cycles for the eyes
monks_vbl:
        movem.l d0-d7/a0-a6,-(sp)
        addq.l  #1,_frclock.w
        bsr.w   music_tick

; Which frame it is. Before and behind this part it is one behind the last one, which is black.
        move.w  music_at(pc),d7
        sub.w   monks_base(pc),d7
        lsr.w   #2,d7
        subi.w  #MONKS_FRAMES,d7
        subx.w  d6,d6                   ; -1 if it is one of them, else 0
        and.w   d6,d7
        addi.w  #MONKS_FRAMES,d7
        lsl.w   #3,d7
        movea.l #monks_script,a3
        adda.w  d7,a3

; What is to be done with the eyes when the picture has been drawn.
        movea.l #monks_changes,a4
        move.w  MONKS_FROM(a3),d0
        adda.w  d0,a4
        sub.w   MONKS_RECORD+MONKS_FROM(a3),d0
        move.l  a4,-(sp)
        move.w  d0,-(sp)

; The light.
        moveq   #0,d0
        move.b  MONKS_TORCHES(a3),d0
        mulu.w  #MONKS_STRONG,d0
        movea.l #monks_inks+(MONKS_FIRST-1)*8,a2
        adda.l  d0,a2
        move.l  a2,usp                  ; from line MONKS_FIRST on
        moveq   #0,d0
        move.b  MONKS_GATE(a3),d0
        mulu.w  #MONKS_STRONG,d0
        movea.l #monks_inks,a2
        adda.l  d0,a2
        moveq   #0,d0
        move.b  MONKS_EYES(a3),d0
        lsl.w   #3,d0
        movea.l #monks_eye_inks,a4
        adda.w  d0,a4
        move.l  (a4)+,monks_rim
        move.l  (a4)+,monks_core

; What is copied.
        moveq   #0,d0
        move.b  MONKS_NEXT(a3),d0
        mulu.w  #MONKS_HALF,d0
        movea.l #monks_pictures,a5
        adda.l  d0,a5
        moveq   #0,d0
        move.b  MONKS_WHERE(a3),d0
        lsl.w   #2,d0
        movea.l monks_places(pc,d0.w),a6

        moveq   #0,d2
        moveq   #0,d3
        moveq   #0,d0
        move.b  MONKS_SHOWN(a3),d0
        movea.l monks_ways(pc,d0.w),a3
        jmp     (a3)

MONKS_MOVING    equ     160+(MONKS_FIRST-1)*MONKS_LINE
monks_places:
        dc.l    monks_screen+MONKS_MOVING,monks_screen+MONKS_MOVING+MONKS_LINES/2*MONKS_LINE
        dc.l    monks_screen+MONKS_MOVING+4,monks_screen+MONKS_MOVING+MONKS_LINES/2*MONKS_LINE+4
monks_ways:
        dc.l    monks_low,monks_high,monks_watch

; Three lines at a time: while 40 times three are drawn the colours of the gate come, in the third line of the next
; three those of the torches begin, and the last line of the last three is line 262.
MONKS_ABOVE     equ     (MONKS_FIRST-2)/3
MONKS_BELOW     equ     (LAST_LINE-FIRST_LINE)/3-MONKS_ABOVE-2
        ifne    (LAST_LINE-FIRST_LINE)%3
        fail    "monks_vbl: that is not a multiple of three lines"
        endc
        ifne    (MONKS_FIRST-2)%3-2
        fail    "monks_vbl: the torches do not begin in a third line"
        endc

; monks_drawn: the way of planes 0 and 1, and that of planes 2 and 3. As monks_three; \4 nops for what the colours need less.
monks_drawn macro
        monks_inks_\1
        movem.l d2-d5,palette.w         ; the first line and the second have the same
        movem.l \2,palette+16.w
        monks_begin \4
        move.w  #MONKS_ABOVE,d0         ; 8, with the 2 nops: as long as the loop
.above: monks_three \1,\2,\3
        subq.w  #1,d0
        bne.w   .above
; Three lines with other colours from the third one on.
        monks_inks_\1
        monks_copy 0
        wait_nops \3-4
        monks_ends \2
        monks_inks_\1
        monks_copy 9
        wait_nops \3
        monks_ends \2
        move.l  usp,a2                  ; 4
        monks_inks_\1
        monks_copy 18
        lea     MONKS_LINE(a6),a6
        wait_nops \3-3
        monks_ends \2
        move.w  #MONKS_BELOW,d0         ; 8
        wait_nops 2
.below: monks_three \1,\2,\3
        subq.w  #1,d0
        bne.w   .below
        monks_inks_\1
        monks_copy 0
        wait_nops \3-4
        monks_ends \2
        monks_inks_\1
        monks_copy 9
        wait_nops \3
        monks_ends \2
; Line 262.
        monks_inks_\1
        monks_copy 18
        wait_nops \3
        monks_bottom \1,\2,\3+50
        endm

monks_low:
        monks_drawn low,d2-d5,26,10
.done:  bra.w   monks_done

monks_high:
        monks_drawn high,d6-d7/a3-a4,16,0
.done:  bra.w   monks_done

; monks_inks_eyes: 28 cycles. Planes 2 and 3 are for the eyes: d4-d5 and d6-d7/a3-a4 are their colours.
monks_inks_eyes macro
        movem.l (a2)+,d2-d3
        endm

monks_watch:
        monks_inks_low
        movem.l d2-d5,palette.w
        movem.l d2-d5,palette+16.w
        monks_begin 10
        move.w  #MONKS_FIRST-2,d0
.above: monks_inks_low
        wait_nops 76
        monks_ends d2-d5
        subq.w  #1,d0
        bne.w   .above
; The eyes are below: their colours come with those of the torches.
        move.l  usp,a2                  ; 4
        movem.l (a2)+,d2-d3             ; 28
        move.l  monks_rim(pc),d4        ; 16
        move.l  d4,d5                   ; 4
        move.l  monks_core(pc),d6       ; 16
        move.l  d6,d7                   ; 4
        movea.l d6,a3                   ; 4
        movea.l d6,a4                   ; 4
        wait_nops 65
        monks_ends d6-d7/a3-a4
        move.w  #LAST_LINE-FIRST_LINE-MONKS_FIRST,d0
        wait_nops 2
.below: monks_inks_eyes
        wait_nops 78
        monks_ends d6-d7/a3-a4
        subq.w  #1,d0
        bne.w   .below
        monks_inks_eyes
        wait_nops 78
        monks_bottom eyes,d6-d7/a3-a4,78
.done:

; What changes in the eyes, for the next frame.
monks_done:
        move.w  (sp)+,d0                ; -8 for each long
        movea.l (sp)+,a4
        beq.s   .none                   ; as movea leaves the flags alone
        movea.l #monks_screen,a3
.eye:   movea.l (a4)+,a0
        adda.l  a3,a0
        move.l  (a4)+,(a0)
        addq.w  #8,d0
        bne.s   .eye
.none:  movem.l (sp)+,d0-d7/a0-a6
        rte
