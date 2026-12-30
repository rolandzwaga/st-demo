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
        lea     tape,a0                 ; now, as the drives take two seconds to stop
        lea     effect_memory,a1        ; the loading screen is further up
        bsr.s   tape_copy
        lea     tune,a0
        bsr.w   music_expand
        bsr.w   drives_wait_off
        jsr     loading_end_wait
        bsr.w   interrupts_take
        lea     effect_memory,a0        ; now, as the ROM does not need its memory any more
        lea     samples_tape,a1
        bsr.s   tape_copy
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
        lea     tune,a0
        bsr.w   music_play
        lea     sequence,a0
        bra.w   sequence_run

; tape_copy: move the tape of samples out of the way.
;
; In:       a0.l  the tape; a1.l  where to
; Changes:  d0, a0, a1
; Stack:    none beyond the return address
; Interrupts: safe
tape_copy:
        move.w  #(voice_end-tape)/4-1,d0
.next:  move.l  (a0)+,(a1)+
        dbra    d0,.next
        rts

; What the demo consists of: effect, frames, parameter. It follows the tune, at 85 1/3
; frames per bar: the first drop is bars 12 to 28, the second one bars 48 to 60. An effect
; starts so much before its bar as it needs to prepare itself, and is there when the bar begins.
; Before the drops that is longer, as a voice speaks meanwhile (samples_vbl).
sequence:
        dc.l    effect_title,932,0
        dc.l    effect_land,683,0       ; in the dark until the drop would come: then the tune takes a way round
        dc.l    effect_tunnel,724,tunnel_view
        dc.l    effect_tunnel,696,tunnel_star
        dc.l    effect_stars,1210,0
        dc.l    effect_solid,1323,0
        dc.l    effect_plasma,1094,0
        dc.l    0

        include "borders.s"
        include "drives.s"
        include "effects.s"
        include "exceptions.s"
        include "fade.s"
        include "interrupts.s"
        include "music.s"
        include "palette.s"
        include "samples.s"
        include "screen.s"
        include "unpack.s"

        include "plasma.s"
        include "solid.s"
        include "stars.s"
        include "title.s"
        include "tunnel.s"
        include "vectors.s"
        include "crash.s"
        include "land.s"

; The build's memory report goes by the labels from here on.
        even
data_start:
        include "land_data.s"
        include "plasma_data.s"
        include "solid_data.s"
        include "stars_data.s"
        include "title_data.s"
        include "tunnel_data.s"
        include "vectors_data.s"
        even
memory_start:                           ; for the build's memory report
        dc.l    effect_memory,samples_room
stack_end:
        ds.b    STACK_SIZE
stack_top:

; The tune takes twice as much when it is ready to be played, so the tape behind it has to get
; out of the way first. From the next 256-byte boundary to the end of RAM the memory belongs to
; the effect that is running. Effects with samples leave the end of it to them.
        cnop    0,256
tune:
        incbin  "dubstep.tun"
tune_end:
tape:                                   ; a byte per sample
        incbin  "samples.tap"
tape_end:
        incbin  "voice.tap"             ; what the effects do not play: samples_vbl
voice_end:
TUNE_ROOM_BYTES equ     (tune_end-tune-TUNE_RECORDS)/TUNE_BYTES*PLAY_BYTES
effect_memory   equ     tune+(TUNE_ROOM_BYTES+255)/256*256
vectors_memory  equ     effect_memory
RAM_END         equ     $100000
samples_room    equ     RAM_END-2*(tape_end-tape)
; Where the tape stays: right below the demo, in what was the ROM's own memory.
samples_tape    equ     LOAD_ADDRESS-(voice_end-tape)
samples_tape_end equ    samples_tape+(tape_end-tape)
; effect_land borrows a part of it, but not of the voice, which speaks while that prepares itself.
        ifgt    land_changes+LAND_LOW_BYTES-samples_tape_end
        fail    "effect_land would overwrite the voice"
        endc
; Who counts the frames between two effects:
black_vbl       equ     samples_vbl
