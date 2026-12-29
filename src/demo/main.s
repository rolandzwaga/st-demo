; The demo. It is packed on the disk: packed.s unpacks it to LOAD_ADDRESS, which the build
; passes in (tools/build/build.ts), and starts it.
;
; Entered in supervisor mode with the ROM still in charge of the interrupts.
; It takes a stack and the error exceptions for itself, takes the interrupts once
; the ROM has no more use for them, and runs the sequence below for ever.

        include "atari.i"

; For borders.s, whose macros effect_plasma uses: one set of open borders.
OPEN_TOP        equ     1
OPEN_BOTTOM     equ     1
OPEN_LEFT       equ     1
OPEN_RIGHT      equ     1
RASTER          equ     0

STACK_SIZE      equ     1024

        org     LOAD_ADDRESS
        bra.w   start
        include "crash_record.s"
start:  jmp     main                    ; behind the picture, out of reach of a branch

; The loading screen. It is unpacked and shown as soon as it is there: packed.s.
        include "loading.s"
        ds.b    LOAD_ADDRESS+$600-2*PALETTE_COLOURS-*
loading_start:
loading_colours:
        incbin  "logo.pal"
loading_picture:
        incbin  "logo.scr"
loading_end:

main:
        lea     stack_top,sp
        bsr.w   exceptions_install
        lea     tune,a0                 ; now, as the drives take two seconds to stop
        lea     tune_room,a1
        bsr.w   music_expand
        bsr.w   drives_wait_off
        jsr     loading_end_wait
        bsr.w   interrupts_take
; The loading screen goes the way of every part: darker, level by level.
        moveq   #FADE_FULL-1,d7
.fade:  move.w  d7,fade_level
        lea     loading_colours,a1
        bsr.w   fade_palette
        moveq   #FADE_FRAMES-1,d6
.hold:  bsr.w   frame_sleep
        dbra    d6,.hold
        subq.w  #1,d7
        bne.s   .fade
; The tune and the sequence start in the same frame and are equally long.
        bsr.w   frame_sleep
        lea     tune_room,a0
        bsr.w   music_play
        lea     sequence,a0
        bra.w   sequence_run

; What the demo consists of: effect, frames, parameter. It follows the tune, at 85 1/3
; frames per bar: the first drop is bars 12 to 28, the second one bars 36 to 48. An effect
; starts 35 to 47 frames before its bar, the time it needs to prepare itself, and is there
; when the bar begins.
sequence:
        dc.l    effect_title,977,0
        dc.l    effect_tunnel,683,tunnel_view
        dc.l    effect_tunnel,692,tunnel_star
        dc.l    effect_stars,685,0
        dc.l    effect_plasma,1059,0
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

        include "plasma.s"
        include "stars.s"
        include "title.s"
        include "tunnel.s"

; The build's memory report goes by the labels from here on.
        even
data_start:
        include "plasma_data.s"
        include "stars_data.s"
        include "title_data.s"
        include "tunnel_data.s"
        even
tune:
        incbin  "dubstep.tun"
tune_end:
        even
memory_start:                           ; for the build's memory report
        dc.l    effect_memory
stack_end:
        ds.b    STACK_SIZE
stack_top:

; Behind what is loaded: the tune as it is played, and from the next 256-byte
; boundary to the end of RAM the memory of the effect that is running.
        cnop    0,256
tune_room:
TUNE_ROOM_BYTES equ     (tune_end-tune-TUNE_RECORDS)/TUNE_BYTES*PLAY_BYTES
effect_memory   equ     tune_room+(TUNE_ROOM_BYTES+255)/256*256
