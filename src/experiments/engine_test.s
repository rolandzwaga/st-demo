; The engine's test: a picture with all borders open and a bouncing box, in turns, with
; the demo's music. The integration tests run it. It does what src/demo/main.s does.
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
        lea     tune,a0                 ; now, as the drives take two seconds to stop
        bsr.w   music_expand
        bsr.w   drives_wait_off
        bsr.w   interrupts_take
; The tune and the sequence start in the same frame and are equally long.
        bsr.w   frame_sleep
        lea     tune,a0
        bsr.w   music_play
        lea     sequence,a0
        bra.w   sequence_run

; Effect, frames, parameter. The four are as long as the tune.
sequence:
        dc.l    effect_picture,1024,0
        dc.l    effect_box,1366,1
        dc.l    effect_picture,1194,0
        dc.l    effect_box,1024,1
        dc.l    0

        include "borders.s"
        include "drives.s"
        include "effects.s"
        include "exceptions.s"
        include "fade.s"
        include "interrupts.s"
        include "music.s"
        include "palette.s"
        include "screen.s"

        include "box.s"
        include "picture.s"

; The build's memory report goes by the labels from here on.
        even
data_start:
        include "picture_data.s"
        even
memory_start:                           ; for the build's memory report
        dc.l    effect_memory,$100000
stack_end:
        ds.b    STACK_SIZE
stack_top:

; The tune, which takes twice as much when it is ready to be played, and from the next 256-byte
; boundary to the end of RAM the memory of the effect that is running.
        cnop    0,256
tune:
        incbin  "dubstep.tun"
tune_end:
black_vbl       equ     vbl_handler     ; no samples here
TUNE_ROOM_BYTES equ     (tune_end-tune-TUNE_RECORDS)/TUNE_BYTES*PLAY_BYTES
effect_memory   equ     tune+(TUNE_ROOM_BYTES+255)/256*256
