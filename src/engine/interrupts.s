; Interrupts: from the ROM's to ours, and back.
;
; Vector addresses: Atari ST Internals, 3.5.1. MFP registers: the same, chapter
; on the MFP, and The Concise Atari ST Reference Guide, appendix B.

; interrupts_take: from now on the vertical blank is the only interrupt, and
; vbl_handler serves it.
;
; The MFP's interrupts are masked, not disabled: one that comes in the meantime
; stays pending and is served after interrupts_restore. That matters for the
; keyboard. Its interrupt is an edge; were it lost, the ROM would never read the
; waiting byte and no further edge could come.
;
; The horizontal blank interrupt keeps the ROM's handler. It is below the
; interrupt level the ROM leaves us with, 3.
;
; The ROM's 200 Hz clock and its floppy handling stop, so its disk functions
; cannot be used, and a drive that is still selected stays so: call
; drives_wait_off first.
;
; Changes:  nothing
; Stack:    6 bytes beyond the return address
; Memory:   writes vector $70 and the MFP's two mask registers; keeps what was
;           there in interrupts_saved
; Interrupts: safe with them on or off, and leaves the level as it was
; Needs supervisor mode. Not to be called again before interrupts_restore.
interrupts_take:
        move.w  sr,-(sp)
        move.w  #$2700,sr
        move.l  a0,-(sp)
        lea     interrupts_saved,a0
        move.l  vbl_vector.w,(a0)+
        move.b  mfp_mask_a.w,(a0)+
        move.b  mfp_mask_b.w,(a0)
        move.b  #0,mfp_mask_a.w
        move.b  #0,mfp_mask_b.w
        move.l  #vbl_handler,vbl_vector.w
        movea.l (sp)+,a0
        move.w  (sp)+,sr
        rts

; interrupts_restore: give back what interrupts_take took.
;
; The ROM's 200 Hz clock has missed the time in between; its frame counter has
; not, because vbl_handler counts in the same place.
;
; Changes:  nothing
; Stack:    6 bytes beyond the return address
; Memory:   writes vector $70 and the MFP's two mask registers
; Interrupts: safe with them on or off, and leaves the level as it was
; Needs supervisor mode.
interrupts_restore:
        move.w  sr,-(sp)
        move.w  #$2700,sr
        move.l  a0,-(sp)
        lea     interrupts_saved,a0
        move.l  (a0)+,vbl_vector.w
        move.b  (a0)+,mfp_mask_a.w
        move.b  (a0),mfp_mask_b.w
        movea.l (sp)+,a0
        move.w  (sp)+,sr
        rts

; vbl_handler: interrupt handler, level 4, once per frame. Counts the frame and
; plays the music.
;
; Changes:  nothing
; Stack:    28 bytes beyond the exception frame
; Memory:   _frclock, the ROM's own frame counter. So everything that waits for
;           a frame works the same whoever serves the interrupt. What music_tick
;           changes.
vbl_handler:
        addq.l  #1,_frclock.w
        movem.l d0-d1/a0-a3,-(sp)
        bsr.w   music_tick
        movem.l (sp)+,d0-d1/a0-a3
        rte

interrupts_saved:
        ds.l    1                       ; vector $70
        ds.b    2                       ; MFP masks A and B
