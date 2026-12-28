; The floppy drives, as far as leaving them to themselves goes.
;
; Drive select bits: Atari ST Internals, sound chip port A.

; drives_wait_off: return when the ROM has deselected both drives.
;
; After a disk access the motor runs on for a while. The ROM deselects the drive
; when it has stopped, from its VBL interrupt. Take that interrupt away too early
; and the drive's light stays on.
;
; Changes:  d0
; Stack:    2 bytes beyond the return address
; Memory:   reads the sound chip's port A, and leaves that register selected
; Interrupts: must be on, with the ROM's handlers in place; hangs otherwise.
;           They are off while the sound chip is read: the ROM uses it too.
; Takes:    about two seconds after a disk access, otherwise nothing
; Needs supervisor mode.
drives_wait_off:
        move.w  sr,-(sp)
        move.w  #$2700,sr
        move.b  #PSG_PORT_A,psg_select.w
        move.b  psg_select.w,d0         ; reads the selected register
        move.w  (sp)+,sr
        not.b   d0
        andi.b  #PORT_A_DRIVES,d0       ; a 0 bit selects a drive
        bne.s   drives_wait_off
        rts
