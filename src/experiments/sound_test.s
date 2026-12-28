; Experiment: the sound chip on its own. Plays the register test of
; tools/sound/register-test.ts, over and over, behind a black screen: a tone on each
; voice, noise, a falling envelope, silence, a second each.
;
; tests/integration/sound.test.ts provides sound-test.tun and records what Hatari
; makes of it.

        include "atari.i"

        org     LOAD_ADDRESS
        bra.w   main
        include "crash_record.s"

main:
        lea     stack_top,sp
        bsr.w   exceptions_install
        bsr.w   drives_wait_off
        bsr.w   interrupts_take
        lea     tune,a0
        lea     tune_room,a1
        bsr.w   music_expand
        lea     tune_room,a0
        bsr.w   music_play
        move.l  _frclock.w,started
        moveq   #0,d0
        bsr.w   palette_fill
.stay:  stop    #$2300
        bra.s   .stay

started: ds.l   1                       ; _frclock when the tune was started

        include "drives.s"
        include "exceptions.s"
        include "interrupts.s"
        include "music.s"
        include "palette.s"

        even
tune:
        incbin  "sound-test.tun"
        even
        ds.b    1024
stack_top:
tune_room:                              ; behind what is loaded
