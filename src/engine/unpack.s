; Unpacks what tools/pack/pack.ts has packed. The format is described there.
;
; Position independent, so that it can be moved out of the way of what it unpacks.

; The control bits: \1 is a branch that is taken if the next one is a 1. d0.w has those that are left, and below them a 1 that
; marks the end. When that comes out, d0 is 0. So only a 1 can be the end, and where the branch goes to is where that is found
; out: with a 0 nobody has to ask.
UNPACK_BIT      macro
        add.w   d0,d0                   ; 4
        bcs.\0  \1                      ; 8
        endm
; UNPACK_ONE: the first instruction there. \1 is an UNPACK_MORE.
UNPACK_ONE      macro
        beq.\0  \1                      ; 8
        endm
; UNPACK_MORE: the next 16 bits. The 1 goes below them. It goes on at \1 with a 0, and at \2 with a 1.
UNPACK_MORE     macro
        move.w  (a0)+,d0
        addx.w  d0,d0
        bcc.\0  \1
        bra.\0  \2
        endm
; UNPACK_NEXT: the end of a piece. As the next one is a copy more often than not, that is there without going through .next.
UNPACK_NEXT     macro
        add.w   d0,d0
        bcc.\0  .new
        bne.\0  .old
        bra.\0  .more1
        endm

UNPACK_COPIES   equ     32

; unpack: unpack to where there is room.
;
; In:       a0.l  the stream of words, even
;           a1.l  where to, even. The result must not reach the streams.
;           a2.l  the stream of bytes
; Out:      a1.l  behind the last word
;           a0.l, a2.l  behind the streams
; Changes:  d0-d2, a3
; Stack:    nothing beyond the return address
; Memory:   what it unpacks
; Interrupts: safe
; Takes:    22 to 26 cycles for a byte of what comes out, measured in Hatari: 1,710,960 for the 78,906 bytes of the title,
;           2,237,120 for the 96,970 of the plasma, 5,169,928 for the 202,836 of the wall's hands
unpack:
        move.w  #$8000,d0
        bra.s   .next
.new:   move.w  (a0)+,(a1)+             ; 12
.next:
        rept    7
        UNPACK_BIT.s .bit1
        move.w  (a0)+,(a1)+
        endr
        UNPACK_BIT.s .bit1
        bra.s   .new

.bit1:  UNPACK_ONE.s .more1
.old:   UNPACK_BIT.s .bit2
.near:  moveq   #-1,d1
        move.b  (a2)+,d1                ; distance - 256
        add.w   d1,d1
        UNPACK_BIT.s .bit3
.near_one:
        move.w  (a1,d1.w),(a1)+         ; more than a third of all copies are one word
        UNPACK_NEXT.s

.more1:  UNPACK_MORE.s .new,.old
.more2:  UNPACK_MORE.s .near,.far
.more3:  UNPACK_MORE.s .near_one,.near_more
.end:   rts

.bit2:  UNPACK_ONE.s .more2
.far:   moveq   #-1,d1
        move.w  (a0)+,d1                ; -2 * distance
        beq.s   .end
        lea     (a1,d1.l),a3
        UNPACK_BIT.s .bit7
.far_two:
        move.l  (a3)+,(a1)+             ; never of themselves
        UNPACK_NEXT.w
.bit7:  UNPACK_ONE.w .more7
.far_more:
        UNPACK_BIT.s .bit8
.far_three:
        UNPACK_BIT.w .bit9
.far_copy3:
        move.l  (a3)+,(a1)+
        move.w  (a3)+,(a1)+
        UNPACK_NEXT.w

; Two or three words from near.
.bit3:  UNPACK_ONE.s .more3
.near_more:
        lea     (a1,d1.w),a3
        UNPACK_BIT.s .bit4
.near_two:
        UNPACK_BIT.w .bit5
.two:   move.w  (a3)+,(a1)+
        move.w  (a3)+,(a1)+
        UNPACK_NEXT.w
.bit4:  UNPACK_ONE.s .more4
.near_three:
        UNPACK_BIT.w .bit6
.three: move.w  (a3)+,(a1)+
        move.w  (a3)+,(a1)+
        move.w  (a3)+,(a1)+
        UNPACK_NEXT.w

.bit8:  UNPACK_ONE.s .more8
.far_four:
        UNPACK_BIT.w .bit10
.far_copy4:
        move.l  (a3)+,(a1)+
        move.l  (a3)+,(a1)+
        UNPACK_NEXT.w

.more4:  UNPACK_MORE.w .near_two,.near_three
.more5:  UNPACK_MORE.w .two,.near_long2
.more6:  UNPACK_MORE.w .three,.near_long3
.more7:  UNPACK_MORE.w .far_two,.far_more
.more8:  UNPACK_MORE.w .far_three,.far_four
.more9:  UNPACK_MORE.w .far_copy3,.far_long2
.more10: UNPACK_MORE.w .far_copy4,.far_long3

; Numbers from 4 on: the digits that are left. d2 has the first two.
.bit5:  UNPACK_ONE.s .more5
.near_long2:
        moveq   #2,d2
        bra.s   .near_digit
.bit6:  UNPACK_ONE.s .more6
.near_long3:
        moveq   #3,d2
.near_digit:
        add.w   d0,d0
        beq.s   .more11
.bit11: addx.w  d2,d2
        add.w   d0,d0
        beq.s   .more12
.bit12: bcs.s   .near_digit
        bra.s   .copy
.bit9:  UNPACK_ONE.s .more9
.far_long2:
        moveq   #2,d2
        bra.s   .far_digit
.bit10: UNPACK_ONE.s .more10
.far_long3:
        moveq   #3,d2
.far_digit:
        add.w   d0,d0
        beq.s   .more13
.bit13: addx.w  d2,d2
        add.w   d0,d0
        beq.s   .more14
.bit14: bcs.s   .far_digit
        addq.w  #1,d2
        bra.s   .copy

; Here the 16 bits come in where a digit is needed as X.
.more11: move.w (a0)+,d0
        addx.w  d0,d0
        bra.s   .bit11
.more12: move.w (a0)+,d0
        addx.w  d0,d0
        bra.s   .bit12
.more13: move.w (a0)+,d0
        addx.w  d0,d0
        bra.s   .bit13
.more14: move.w (a0)+,d0
        addx.w  d0,d0
        bra.s   .bit14

; Copy d2.w words from a3.
.copy:
        moveq   #UNPACK_COPIES,d1
.blocks: cmp.w  d1,d2
        bls.s   .rest
        rept    UNPACK_COPIES
        move.w  (a3)+,(a1)+
        endr
        sub.w   d1,d2
        bra.s   .blocks
.rest:
        add.w   d2,d2
        neg.w   d2
        jmp     .copied(pc,d2.w)
        rept    UNPACK_COPIES
        move.w  (a3)+,(a1)+
        endr
.copied:
        UNPACK_NEXT.w

; unpack_sums: turn differences back into the words they were made from, where they are.
;
; In:       a0.l  a list. For each area: the address of the word that the first difference
;                 is to be added to, long; how many differences there are, word, a
;                 multiple of 16; how many bytes apart the two words are, word. Then a long 0.
; Changes:  d0-d1, a0-a2
; Stack:    nothing beyond the return address
; Memory:   the areas
; Interrupts: safe
; Takes:    21 cycles per word
unpack_sums:
.area:  move.l  (a0)+,d0
        beq.s   .done
        movea.l d0,a1
        move.w  (a0)+,d1
        lsr.w   #4,d1
        subq.w  #1,d1
        movea.l a1,a2
        adda.w  (a0)+,a2
.sixteen:
        rept    16
        move.w  (a1)+,d0
        add.w   d0,(a2)+
        endr
        dbra    d1,.sixteen
        bra.s   .area
.done:  rts
