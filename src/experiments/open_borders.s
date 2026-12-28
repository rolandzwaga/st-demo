; Experiment: each border on its own, and any combination of them.
;
; Set OPEN_TOP, OPEN_BOTTOM, OPEN_LEFT and OPEN_RIGHT to 0 or 1 before including
; this file, and provide picture.scr and picture.pal beside the build's output
; (toOverscanMemory in tools/graphics/overscan.ts). tests/integration/borders.test.ts
; does both. With DISTURB_AT and DISTURB_FOR it also serves one frame too late.

        include "atari.i"

RASTER          equ     0
STACK_SIZE      equ     1024

        org     LOAD_ADDRESS
        bra.w   main
        include "crash_record.s"

main:
        lea     stack_top,sp
        bsr.w   exceptions_install
        bsr.w   drives_wait_off
        bsr.w   interrupts_take
; The picture is laid out for open borders and would be garbled without them, so
; it stays black until they are open.
        lea     picture,a0
        lea     black,a1
        bsr.w   screen_show
        move.l  #borders_vbl,vbl_vector.w
        stop    #$2300
        lea     colours,a1
        bsr.w   palette_set
forever:
        stop    #$2300
        ifd     DISTURB_AT
        cmpi.l  #DISTURB_AT,_frclock.w
        bne.s   forever
        move.w  #$2700,sr               ; keep the next interrupt waiting for
        move.w  #DISTURB_FOR-1,d0       ; some time
.late:  dbra    d0,.late
        endc
        bra.s   forever

        include "borders.s"
        include "drives.s"
        include "exceptions.s"
        include "interrupts.s"
        include "music.s"
        include "palette.s"
        include "screen.s"

        even
        ds.b    STACK_SIZE
stack_top:
black:  ds.w    PALETTE_COLOURS

colours:
        incbin  "picture.pal"
        cnop    0,256                   ; borders_vbl needs this
picture:
        incbin  "picture.scr"
