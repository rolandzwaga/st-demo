; What is on the disk: the demo, main.s, with everything behind the loading screen packed.
;
; Loaded at LOAD_ADDRESS, like the demo itself. This moves the packed data out of the way,
; to behind where the unpacked demo ends, unpacks it to where it belongs and starts it.
; tools/build/build.ts makes the included files and passes in the addresses:
;
; UNPACKED_START  the end of the loading screen, where the rest begins
; UNPACKED_END    the end of the demo
; UNPACKED_ENTRY  main, where it starts
;
; Entered in supervisor mode with the ROM in charge of the interrupts, which goes on
; looking after the drive meanwhile. Two seconds after the last sector that has stopped.
; The demo waits for it anyway, so most of the unpacking takes no time at all.

        include "atari.i"

        org     LOAD_ADDRESS
        bra.w   start
        incbin  "packed.top"            ; the crash record and the loading screen

        ifne    *-UNPACKED_START
        fail    "the packed part does not begin where the loading screen ends"
        endc

MOVED_TO        equ     (UNPACKED_END+255)/256*256
MOVED_BYTES     equ     moved_end-moved

start:
        move.w  #COLOUR_NO_ROOM,d0
        cmpi.l  #MOVED_TO+MOVED_BYTES,_memtop.w
        bcs.s   stop
        lea     moved(pc),a0
        lea     MOVED_TO,a1
        move.w  #(MOVED_BYTES+31)/32-1,d0
.move:
        rept    8
        move.l  (a0)+,(a1)+
        endr
        dbra    d0,.move
        jmp     MOVED_TO

stop:   bsr.s   palette_fill
.stay:  bra.s   .stay
        include "palette.s"

; From here on it runs at MOVED_TO.
        even
moved:
        lea     packed_words(pc),a0
        lea     UNPACKED_START,a1
        movea.l a0,a2
        adda.l  #packed_bytes-packed_words,a2
        bsr.w   unpack
        lea     packed_sums(pc),a0
        bsr.w   unpack_sums
        jmp     UNPACKED_ENTRY

        include "unpack.s"
        even
packed_sums:
        incbin  "packed.sum"
packed_words:
        incbin  "packed.wrd"
packed_bytes:
        incbin  "packed.byt"
        even
moved_end:
