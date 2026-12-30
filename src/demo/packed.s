; What is on the disk: the demo, main.s, packed.
;
; Loaded behind the place where the demo ends, so that it can be unpacked to where it
; belongs. In two parts: as soon as the first one is there, the boot sector calls it, and it
; shows the loading screen. When all is loaded, it starts at the first instruction.
;
; tools/build/build.ts makes the included files and passes in the addresses:
;
; UNPACKED_TO     where the demo belongs
; UNPACKED_COLOURS, UNPACKED_LOADING  its loading screen: loading.s
; UNPACKED_ENTRY  main, where it starts, with a0.l where kept.bin is (tools/build/kept.ts)
;
; Entered in supervisor mode with the ROM in charge of the interrupts, which goes on
; looking after the drive meanwhile. Two seconds after the last sector that has stopped.
; The demo waits for it anyway, so unpacking the rest takes no time.

        include "atari.i"

        org     LOAD_ADDRESS
        bra.w   start

        ifne    *-LOAD_ADDRESS-FIRST_CALL
        fail    "the boot sector calls another place"
        endc

; show: unpack the loading screen and what is in front of it, and show it.
;
; Changes:  d0-d2, a0-a2
; Stack:    8 bytes beyond the return address
; Memory:   from UNPACKED_TO to the end of the picture; what loading_begin changes; the palette
; Interrupts: safe
; Takes:    about 9 frames
; Needs supervisor mode. Stops with a colour if the memory is not free.
show:
        move.w  #COLOUR_NO_ROOM,d0
        cmpi.l  #UNPACKED_TO,_membot.w
        bhi.s   stop
        move.l  a3,-(sp)
        lea     top_words,a0
        lea     UNPACKED_TO,a1
        lea     top_bytes,a2
        bsr.w   unpack
        movea.l (sp)+,a3
        lea     first_part_end,a0
        move.l  #last_part_end-first_part_end,d0
        jsr     UNPACKED_LOADING
        lea     UNPACKED_COLOURS,a0
        lea     palette.w,a1
        moveq   #PALETTE_COLOURS-1,d0
.colour: move.w (a0)+,(a1)+
        dbra    d0,.colour
        rts

stop:   bsr.s   palette_fill
.stay:  bra.s   .stay

        include "palette.s"
        include "unpack.s"

        even
top_words:
        incbin  "top.wrd"
top_bytes:
        incbin  "top.byt"
; Up to the end of a sector. Its last long word is for the sum of this part.
        ds.b    (LOAD_ADDRESS-*-4)&511
        ds.b    4
first_part_end:

; The rest. It has copies from the loading screen's picture, which is in front of it.
start:
        lea     rest_words,a0
        lea     UNPACKED_REST,a1
        lea     rest_bytes,a2
        bsr.w   unpack
        lea     rest_sums,a0
        bsr.w   unpack_sums
        lea     kept,a0
        jmp     UNPACKED_ENTRY

        even
rest_sums:
        incbin  "rest.sum"
rest_words:
        incbin  "rest.wrd"
rest_bytes:
        incbin  "rest.byt"
; What effects unpack themselves. It is not packed twice: main.s takes it from here.
        even
kept:
        incbin  "kept.bin"
; Up to the end of a sector here as well, with a long word for the sum of all.
        ds.b    (LOAD_ADDRESS-*-4)&511
last_part_end   equ     *+4             ; tools/disk/payload.ts adds it
