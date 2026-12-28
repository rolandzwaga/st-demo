; The payload: what the boot sector loads and starts.
;
; Assembled for the address it is loaded at, LOAD_ADDRESS, which the build
; passes in and also writes into the boot sector (tools/build/build.ts).
;
; Entered in supervisor mode with the ROM still in charge of the interrupts.
; It takes a stack and the error exceptions for itself, takes the interrupts once
; the ROM has no more use for them, and runs the sequence below for ever.

        include "atari.i"

; For borders.s: one set of open borders, used by effect_picture.
OPEN_TOP        equ     1
OPEN_BOTTOM     equ     1
OPEN_LEFT       equ     1
OPEN_RIGHT      equ     1
RASTER          equ     1

STACK_SIZE      equ     1024

        org     LOAD_ADDRESS
        bra.w   main
        include "crash_record.s"

main:
        lea     stack_top,sp
        bsr.w   exceptions_install
        bsr.w   drives_wait_off
        bsr.w   interrupts_take
        lea     sequence,a0
        bra.w   sequence_run

; What the demo consists of: effect, frames, parameter.
sequence:
        dc.l    effect_picture,1000,0
        dc.l    effect_box,500,1
        dc.l    0

        include "borders.s"
        include "drives.s"
        include "effects.s"
        include "exceptions.s"
        include "interrupts.s"
        include "palette.s"
        include "screen.s"

        include "box.s"
        include "picture.s"

; The build's memory report goes by the labels from here on.
        even
data_start:
        include "picture_data.s"
        even
stack_end:
        ds.b    STACK_SIZE
stack_top:

; Everything from here to the end of RAM belongs to the effect that is running.
        cnop    0,256
effect_memory:
