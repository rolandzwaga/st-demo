; The boot sector: loads the payload from the floppy, checks it and starts it.
;
; The ROM reads this sector into a buffer of its own, checks that its 256
; words add up to $1234 and calls it in supervisor mode. The buffer's address
; is not fixed, so everything here is position independent. The ROM does not
; look at the loader fields below; this code does.
;
; Layout: the conventional Atari boot loader. (The Concise Atari ST Reference
; Guide, pages 2.33 and 2.34; retrovirology.ca, "How Atari bootsectors work".)
; Everything marked "disk builder" is zero here and filled in by
; tools/disk/image.ts, which also makes the checksum come out.
;
; Uses:     all registers; the ROM's stack (about 40 bytes plus XBIOS's own)
; Memory:   writes only the load range, and only after checking that it lies
;           in the memory the ROM reports as free; the video base and the palette
; Interrupts: left as the ROM set them; the ROM's floppy code needs them
; Ends:     jumps to the payload, or stops with a colour. Never returns.

        include "atari.i"

SECTORS_PER_SIDE equ    9               ; the disk builder makes no other format, and
                                        ; leaves the first sector of each side empty
SECTOR_SHIFT    equ     9               ; 512 bytes
ATTEMPTS        equ     3

; PAYLOAD_SUM comes from the build: tools/disk/payload.ts.

        text
sector:
        bra.s   boot                    ; $00
        dc.b    'Loader'                ; $02
        ds.b    3                       ; $08  serial number      disk builder
        ds.b    19                      ; $0B  BIOS parameters    disk builder
        dc.w    0                       ; $1E  execflg: not used, we never return
        dc.w    0                       ; $20  ldmode: 1, sectors disk builder
ssect:  dc.w    0                       ; $22  first sector       disk builder
sectcnt: dc.w   0                       ; $24  number of sectors  disk builder
ldaddr: dc.l    0                       ; $26  load address       disk builder
        dc.l    0                       ; $2A  fatbuf: not used
; The next 11 bytes are fname, not used with ldmode 1. We use the first two.
first_part: dc.w 0                      ; $2E  sectors after which the payload is
                                        ;      called a first time, 0: never  disk builder
        ds.b    9
        ds.b    1                       ; $39  reserved

boot:                                   ; $3A
        moveq   #0,d0                   ; the ROM leaves a white screen
        bsr.w   palette_fill
; Is the load range free memory?
        move.w  sectcnt(pc),d5          ; d5.w  sectors still to read
        movea.l ldaddr(pc),a3           ; a3    where the next one goes
        move.w  #COLOUR_NO_ROOM,d0
        cmpa.l  _membot.w,a3
        bcs.w   stop
        moveq   #0,d1
        move.w  d5,d1
        lsl.l   #8,d1
        add.l   d1,d1                   ; sectors * 512
        add.l   a3,d1                   ; end of the range
        cmp.l   _memtop.w,d1
        bhi.w   stop

; Read it, one side of one track at a time. XBIOS keeps d3-d7 and a3-a6.
;
; The first sector of a side is skipped. Before it reads, the ROM has the disk controller check
; the track, by the next header that comes by. After the last sector of the side before that is
; the one of sector 1. An original TOS (Atari ST Internals, pages 316 to 332) would then wait a
; whole turn for that sector, but is in time for sector 2.
        move.w  ssect(pc),d4            ; d4.w  next logical sector
        move.w  first_part(pc),d3       ; d3.w  how much of the first part is to come, or 0
chunk:
        moveq   #ATTEMPTS-1,d7
attempt:
        moveq   #0,d0
        move.w  d4,d0
        divu.w  #SECTORS_PER_SIDE,d0    ; low: track * 2 + side
        move.l  d0,d1
        swap    d1                      ; sector on that side, from 0
        tst.w   d1
        bne.s   .used
        addq.w  #1,d4
        bra.s   attempt
.used:
        moveq   #SECTORS_PER_SIDE,d6
        sub.w   d1,d6                   ; d6.w  sectors up to the end of the side
        cmp.w   d5,d6
        bls.s   .count
        move.w  d5,d6                   ; ... but no more than are left
.count:
        addq.w  #1,d1                   ; the controller counts from 1
        moveq   #1,d2
        and.w   d0,d2                   ; side
        lsr.w   #1,d0                   ; track
        move.w  d6,-(sp)
        move.w  d2,-(sp)
        move.w  d0,-(sp)
        move.w  d1,-(sp)
        move.w  _bootdev.w,-(sp)
        clr.l   -(sp)
        move.l  a3,-(sp)
        move.w  #8,-(sp)                ; Floprd
        trap    #14
        lea     20(sp),sp
        tst.w   d0
        beq.s   .read
        dbra    d7,attempt
        move.w  #COLOUR_NO_READ,d0
        bra.w   stop
.read:
        add.w   d6,d4
        move.w  d6,d0
        moveq   #SECTOR_SHIFT,d1
        lsl.w   d1,d0                   ; at most 9 * 512
        adda.w  d0,a3

; As soon as the first part is there, call it: it shows the loading screen. It keeps d3-d7
; and a3-a6, as XBIOS does. Not before it is known to be undamaged.
        tst.w   d3
        beq.s   .loaded
        sub.w   d6,d3
        bgt.s   .loaded
        moveq   #0,d3                   ; once
        moveq   #0,d0
        move.w  first_part(pc),d0
        lsl.l   #8,d0
        add.l   d0,d0                   ; sectors * 512
        movea.l ldaddr(pc),a1
        adda.l  d0,a1
        bsr.s   check
        bne.s   damaged
        movea.l ldaddr(pc),a0
        jsr     FIRST_CALL(a0)
.loaded:
        sub.w   d6,d5
        bne.w   chunk

        movea.l a3,a1
        bsr.s   check
        bne.s   damaged
        movea.l ldaddr(pc),a0
        jmp     (a0)

; Did all of it arrive, in the right order? (tools/disk/payload.ts) From the load address
; to a1. Z is set if so. Changes d0, d1 and a0.
check:  movea.l ldaddr(pc),a0
        moveq   #0,d0
.sum:   move.l  d0,d1                   ; sum = sum * 3 + next long word
        add.l   d0,d0
        add.l   d1,d0
        add.l   (a0)+,d0
        cmpa.l  a1,a0
        bne.s   .sum
        cmpi.l  #PAYLOAD_SUM,d0
        rts

damaged: move.w #COLOUR_BAD_DATA,d0

; d0.w: the colour that says what went wrong.
stop:   bsr.s   palette_fill
.stay:  bra.s   .stay

        include "palette.s"
