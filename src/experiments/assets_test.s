; Experiment: data made by the graphics tools, in use. Shows a converted picture and
; writes a line of text over it, in a one-plane font of 8 x 8 pixels, at a height
; taken from a sine table.
;
; tests/integration/assets.test.ts provides picture.scr, picture.pal, font.fnt and
; sine.tab.

        include "atari.i"

TEXT_COLUMN     equ     3               ; in characters
TEXT_ANGLE      equ     32              ; of 256
SCREEN_LINE     equ     160
FONT_TABLE      equ     96              ; bytes before the font's tiles

        org     LOAD_ADDRESS
        bra.w   main
        include "crash_record.s"

main:
        lea     stack_top,sp
        bsr.w   exceptions_install
        bsr.w   drives_wait_off
        bsr.w   interrupts_take

        lea     sine,a0
        move.w  TEXT_ANGLE*2(a0),d0
        mulu.w  #SCREEN_LINE,d0
        lea     picture,a1
        adda.l  d0,a1
        moveq   #TEXT_COLUMN,d1
        lea     text,a2
.next:  moveq   #0,d0
        move.b  (a2)+,d0
        beq.s   .show
        bsr.s   draw_character
        addq.w  #1,d1
        bra.s   .next

.show:  lea     picture,a0
        lea     colours,a1
        bsr.w   screen_show
.stay:  stop    #$2300
        bra.s   .stay

; draw_character: in colour 15 on colour 0
;
; In:       d0.l  ASCII code; d1.w  column; a1.l  the line's address
; Changes:  d0, d2, a0, a3
; Stack:    none beyond the return address
draw_character:
        lea     font,a0
        moveq   #0,d2
        move.b  -32(a0,d0.w),d2         ; its tile
        lsl.w   #3,d2                   ; times 8 bytes
        lea     FONT_TABLE(a0,d2.w),a0

        move.w  d1,d0                   ; two characters in a group of 8 bytes
        andi.w  #$fffe,d0
        lsl.w   #2,d0
        lea     (a1,d0.w),a3
        btst    #0,d1
        beq.s   .left
        addq.l  #1,a3
.left:  moveq   #8-1,d0
.line:  move.b  (a0)+,d2
        move.b  d2,(a3)
        move.b  d2,2(a3)
        move.b  d2,4(a3)
        move.b  d2,6(a3)
        lea     SCREEN_LINE(a3),a3
        dbra    d0,.line
        rts

text:   dc.b    "TEST ST?",0
        even

        include "drives.s"
        include "exceptions.s"
        include "interrupts.s"
        include "music.s"
        include "palette.s"
        include "screen.s"

        even
        ds.b    1024
stack_top:
sine:
        incbin  "sine.tab"
colours:
        incbin  "picture.pal"
font:
        incbin  "font.fnt"
        cnop    0,256
picture:
        incbin  "picture.scr"
