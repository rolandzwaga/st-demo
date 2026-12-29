; Unpacks what tools/pack/pack.ts has packed. The format is described there.
;
; Position independent, so that it can be moved out of the way of what it unpacks.

; UNPACK_BIT: the next control bit, in C and X. d0.w has those that are left, and below them a
; 1 that marks the end. When that comes out, d0 is 0, and the 1 goes below the next 16.
;
; The new word comes in out of line: one bit in 16 needs it, and the others save 4 cycles.
UNPACK_BIT      macro
        add.w   d0,d0
        beq.s   .refill\1
.bit\1:
        endm
UNPACK_REFILL   macro
.refill\1:
        move.w  (a0)+,d0
        addx.w  d0,d0
        bra.s   .bit\1
        endm

UNPACK_COPIES   equ     32

; unpack: unpack to where there is room.
;
; In:       a0.l  the stream of words, even
;           a1.l  where to, even. The result must not reach the streams.
;           a2.l  the stream of bytes
; Out:      a1.l  behind the last word
; Changes:  d0-d2, a0-a3
; Stack:    nothing beyond the return address
; Memory:   what it unpacks
; Interrupts: safe
; Takes:    24.8 cycles per byte for the demo's data, 305,152 bytes from 114,529, measured in
;           Hatari with interrupts off: 47 frames. The loading screen: 27.7, 6 frames
unpack:
        move.w  #$8000,d0
        bra.w   .next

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

.next:
        UNPACK_BIT 1
        bcs.s   .old
        move.w  (a0)+,(a1)+
        UNPACK_BIT 2
        bcs.s   .old
        move.w  (a0)+,(a1)+
        UNPACK_BIT 3
        bcs.s   .old
        move.w  (a0)+,(a1)+
        bra.s   .next

.old:
        moveq   #-1,d1
        UNPACK_BIT 4
        bcs.s   .far
        move.b  (a2)+,d1                ; distance - 256
        add.w   d1,d1
        UNPACK_BIT 5
        bcs.s   .near_more
        move.w  (a1,d1.w),(a1)+         ; more than a third of all copies are one word
        bra.s   .next
.near_more:
        lea     (a1,d1.w),a3
        moveq   #1,d2
.near_digit:
        UNPACK_BIT 6
        addx.w  d2,d2
        UNPACK_BIT 7
        bcs.s   .near_digit
        bra.w   .copy

.far:
        move.w  (a0)+,d1                ; -distance, as d1 was -1
        beq.s   .end
        add.l   d1,d1
        lea     (a1,d1.l),a3
        UNPACK_BIT 8
        bcs.s   .far_more
        move.l  (a3)+,(a1)+             ; two words, and never of themselves
        bra.s   .next
.far_more:
        moveq   #1,d2
.far_digit:
        UNPACK_BIT 9
        addx.w  d2,d2
        UNPACK_BIT 10
        bcs.s   .far_digit
        addq.w  #1,d2
        bra.w   .copy
.end:
        rts

        UNPACK_REFILL 1
        UNPACK_REFILL 2
        UNPACK_REFILL 3
        UNPACK_REFILL 4
        UNPACK_REFILL 5
        UNPACK_REFILL 6
        UNPACK_REFILL 7
        UNPACK_REFILL 8
        UNPACK_REFILL 9
        UNPACK_REFILL 10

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
