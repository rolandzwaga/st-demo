; The payload: what the boot sector loads and starts.
;
; Assembled for the address it is loaded at, LOAD_ADDRESS, which the build
; passes in and also writes into the boot sector (tools/build/build.ts).
;
; Entered in supervisor mode with the ROM still in charge of the interrupts.
; For now it only proves that control got here: it takes a stack and the error
; exceptions for itself and turns the whole screen green.

        include "atari.i"

STACK_SIZE      equ     1024

        org     LOAD_ADDRESS
        bra.w   main
        include "crash_record.s"

main:
        lea     stack_top,sp
        bsr.w   exceptions_install
        move.w  #COLOUR_RUNNING,d0
        bsr.w   palette_fill
forever:
        bra.s   forever

        include "exceptions.s"
        include "palette.s"

        even
        ds.b    STACK_SIZE
stack_top:
