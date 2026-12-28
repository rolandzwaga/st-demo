; exceptions_install: take over the CPU's error exceptions, vectors 2 to 11.
;
; Whatever the ROM would have done with them (a panic screen, or silently
; emulating an instruction the 68000 does not have), a mistake now ends in a
; red screen and a record (crash_record.s) that a test can read.
;
; Vector numbers: The Concise Atari ST Reference Guide, appendix A;
; Atari ST Internals, exception vector table.
;
; Changes:  d0, a0, a1
; Stack:    none beyond the return address
; Memory:   writes vectors $08 to $2F
; Interrupts: safe; interrupt and trap vectors are not touched
FIRST_VECTOR    equ     2               ; bus error
LAST_VECTOR     equ     11              ; line F
LAST_LONG_FRAME equ     3               ; bus and address error push 8 bytes more

exceptions_install:
        lea     exception_stubs,a0
        lea     FIRST_VECTOR*4.w,a1
        moveq   #LAST_VECTOR-FIRST_VECTOR,d0
.next:  move.l  a0,(a1)+
        addq.l  #4,a0
        dbra    d0,.next
        rts

; One stub per vector. The address each pushes says which one it was.
exception_stubs:
        rept    LAST_VECTOR-FIRST_VECTOR+1
        bsr.w   exception_crash
        endr

; Not a subroutine: records the exception and stops the machine for good.
; Works on whatever supervisor stack is current; an unusable one makes the CPU
; halt, which leaves the record empty.
exception_crash:
        move.w  #$2700,sr
        movem.l d0-d7/a0-a7,crash_registers
        move.l  (sp)+,d0
        sub.l   #exception_stubs,d0
        lsr.l   #2,d0
        addq.w  #FIRST_VECTOR-1,d0
        cmpi.w  #LAST_LONG_FRAME,d0
        bhi.s   .short
        addq.l  #2,sp                   ; access type
        move.l  (sp)+,crash_access
        addq.l  #2,sp                   ; instruction register
.short: move.w  (sp)+,crash_sr
        move.l  (sp)+,crash_pc
        move.w  d0,crash_vector         ; last: the record is complete
        move.w  #COLOUR_CRASHED,d0
        bsr.w   palette_fill
.stay:  bra.s   .stay
