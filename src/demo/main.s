; The demo. It is packed on the disk: packed.s unpacks it to LOAD_ADDRESS, which the build
; passes in (tools/build/build.ts), and starts it.
;
; Entered in supervisor mode with the ROM still in charge of the interrupts.
; It takes a stack and the error exceptions for itself, takes the interrupts once
; the ROM has no more use for them, and runs the sequence below for ever.

        include "atari.i"
        include "kept.i"                ; generated: what is in kept.bin, and where
        include "lake.i"

; For borders.s, whose macros effect_plasma uses: one set of open borders.
OPEN_TOP        equ     1
OPEN_BOTTOM     equ     1
OPEN_LEFT       equ     1
OPEN_RIGHT      equ     1
RASTER          equ     0

STACK_SIZE      equ     1024

        org     LOAD_ADDRESS
demo_start:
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

; In:       a0.l  where kept.bin has been loaded to
main:
        lea     stack_top,sp
        move.l  a0,-(sp)
        bsr.w   exceptions_install
        lea     tune,a0
        bsr.w   music_prepare
        bsr.w   drives_wait_off
        jsr     loading_end_wait
        bsr.w   interrupts_take
; The tape goes where it stays, now that the ROM does not need its memory any more.
        lea     tape,a0
        lea     samples_tape,a1
        move.w  #(voice_end-tape)/4-1,d0
.tape:  move.l  (a0)+,(a1)+
        dbra    d0,.tape
; What the effects unpack comes to where that was, behind the tune.
        movea.l (sp)+,a0
        movea.l #kept,a1
        move.w  #KEPT_LENGTH/16-1,d0
.kept:  rept    4
        move.l  (a0)+,(a1)+
        endr
        dbra    d0,.kept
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
; The tune and the sequence start in the same frame. effect_lake begins when that is over, and has a tune of its own.
        bsr.w   frame_sleep
        lea     tune,a0
        bsr.w   music_play
        lea     sequence,a0
        bra.w   sequence_run

; What the demo consists of: effect, frames, parameter. It follows the tune, at 85 1/3
; frames per bar: the first drop is bars 12 to 28, the second one bars 48 to 60, and then come 63 more. An effect
; starts so much before its bar as it needs to prepare itself, and is there when the bar begins.
; Before the drops that is longer, as a voice speaks meanwhile (samples_vbl).
sequence:
        dc.l    effect_title,932,0
        dc.l    effect_land,683,0       ; in the dark until the drop would come: then the tune takes a way round
        dc.l    effect_tunnel,725,tunnel_view
        dc.l    effect_tunnel,689,tunnel_star
        dc.l    effect_stars,1214,0
        dc.l    effect_solid,1325,0
        dc.l    effect_plasma,1094,0
        dc.l    effect_legion,1536,0
        dc.l    effect_face,1280,face_dark
        dc.l    effect_monks,1188,0
        dc.l    effect_face,516,face_hands
        dc.l    effect_face,700,face_scream ; it has been dark for a while then
        dc.l    effect_lake,$7fffffff,0 ; does not return
        dc.l    0

; Half of the effects are in front of the engine, so that all of them can reach it with a branch.
        include "land.s"
        include "legion.s"
        include "solid.s"
        include "vectors.s"
        include "crash.s"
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
        include "face.s"                ; it uses the macros of plasma.s, and so does monks.s
        include "monks.s"
        include "stars.s"
        include "title.s"
        include "tunnel.s"
        include "lake.s"                ; too far from the engine for a branch
        include "deep.s"
        include "last.s"

; The build's memory report goes by the labels from here on.
        even
data_start:
        include "land_data.s"
        include "face_data.s"
        include "lake_data.s"
        include "legion_data.s"
        include "monks_data.s"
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

; The tape is only here until main has moved it. Then comes what the effects unpack. From the next 256-byte boundary behind it
; to the end of RAM the memory belongs to the effect that is running. Effects with samples leave the end of it to them.
tune:
        incbin  "dubstep.tun"
tune_end:
kept            equ     tune_end        ; what effects unpack: main puts it here
effect_memory   equ     LOAD_ADDRESS+(tune_end-demo_start+KEPT_LENGTH+255)/256*256
tape:                                   ; a byte per sample
        incbin  "samples.tap"
tape_end:
        incbin  "voice.tap"             ; what the effects do not play: samples_vbl
voice_end:
vectors_memory  equ     effect_memory
; For effect_solid: the stars are over, and what they had packed is of no use.
solid_spare     equ     kept+KEPT_STARS_WORDS
        ifgt    KEPT_STARS_WORDS+SOLID_SPARE-KEPT_SOLID_WORDS
        fail    The tables of effect_solid do not fit
        endc
; For effect_face: when it runs, the stars and the cross behind them are over, and what those had packed is of no use.
face_spare      equ     kept+KEPT_OTHERS
        ifgt    KEPT_OTHERS+FACE_SPARE-KEPT_FACE_WORDS
        fail    The flame of effect_face does not fit
        endc
; For effect_lake, after which nothing comes: the tune of the demo is over, and what was packed behind its own streams is of no use.
lake_spare      equ     tune
lake_song       equ     kept+KEPT_OTHERS
        ifgt    KEPT_OTHERS+LAKE_SONG_BYTES-KEPT_LENGTH
        fail    The tune of effect_lake does not fit
        endc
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
