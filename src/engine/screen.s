; The low-resolution screen, 16 colours, 50 Hz: 320 x 200, or more with the
; borders open (borders.s).
;
; Registers and system variables: The Concise Atari ST Reference Guide,
; appendix A ($466) and appendix B ($FF8201 to $FF8260).

SCREEN_BYTES    equ     32000           ; a multiple of 256
SCREEN_LINE     equ     160

; screen_show: display a picture that is already in memory.
;
; The display is black while it changes over, so nothing half-set is seen.
;
; In:       a0.l  bitmap, 32000 bytes, on a 256-byte boundary (the hardware
;                 has no register for the lowest address byte); more with the
;                 borders open
;           a1.l  palette, 16 words
; Changes:  d0, d1, a1
; Stack:    8 bytes beyond the return address
; Memory:   writes only the video registers
; Interrupts: must be on: the frames are counted by the VBL interrupt, the
;           ROM's or ours. Neither touches the registers set here.
; Takes:    three to four frames
; Needs supervisor mode.
screen_show:
        move.l  a1,-(sp)
        bsr.s   frame_wait
        moveq   #0,d0
        bsr.w   palette_fill
        move.b  #SYNC_50HZ,sync_mode.w
        move.b  #SHIFT_LOW,shift_mode.w
        bsr.s   screen_address
        bsr.s   frame_wait              ; the new address counts from a frame's
        bsr.s   frame_wait              ; start; two waits include one for sure
        movea.l (sp)+,a1
        ; fall through

; palette_set: set all 16 palette entries.
;
; In:       a1.l  16 words
; Changes:  d0, d1, a1
; Stack:    none beyond the return address
; Memory:   writes the 16 palette registers
; Interrupts: safe with them on or off
palette_set:
        move.l  a0,d0                   ; keep a0
        lea     palette.w,a0
        moveq   #PALETTE_COLOURS-1,d1
.next:  move.w  (a1)+,(a0)+
        dbra    d1,.next
        movea.l d0,a0
        rts

; screen_address: where the picture is, from the next frame on.
;
; In:       a0.l  the address, on a 256-byte boundary
; Changes:  d0
; Stack:    none beyond the return address
; Memory:   the two video base registers
; Interrupts: safe with them on or off. If a frame begins between the two writes, that
;           frame starts at a mixture of both addresses.
screen_address:
        move.l  a0,d0
        lsr.l   #8,d0
        move.b  d0,video_base_low.w     ; address bits 8 to 15
        lsr.w   #8,d0
        move.b  d0,video_base_high.w    ; address bits 16 to 23
        rts

; frame_wait: return just after the next vertical blank interrupt.
;
; Changes:  d0
; Stack:    none beyond the return address
; Memory:   reads the frame counter
; Interrupts: must be on, served by the ROM or by vbl_handler; hangs otherwise
frame_wait:
        move.l  _frclock.w,d0
.same:  cmp.l   _frclock.w,d0
        beq.s   .same
        rts
