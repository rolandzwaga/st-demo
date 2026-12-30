; Fades: palettes at 6 degrees of darkness, and the brightness of the running effect.
;
; Uses palette_set (screen.s).

FADE_FULL       equ     7               ; fade_level: from 1, the darkest, to this
FADE_FRAMES     equ     3               ; frames at each level
FADE_LEVEL      equ     128             ; bytes of fade_table for one level
FADE_TIME       equ     (FADE_FULL-1)*FADE_FRAMES ; frames that a fade takes

; fade_one: a colour at another brightness.
;
; In:       d0.w  the colour; a2 = the table of the level
; Out:      d1.w  the darker one
; Changes:  d0
fade_one macro
        move.w  d0,d1
        lsr.w   #8,d1
        move.b  (a2,d1.w),d1            ; red
        lsl.w   #8,d1
        andi.w  #$ff,d0
        move.b  (a2,d0.w),d1            ; green and blue
        endm

; fade_colour: a colour as it should be now. 248 cycles during a fade, measured in Hatari.
;
; In:       d1.w  the colour
; Out:      d1.w  the same, darker during a fade
; Changes:  a2
; Stack:    4 bytes beyond the return address
; Interrupts: safe with them on or off
fade_colour:
        cmpi.w  #FADE_FULL,fade_level
        beq.s   .done
        move.l  d0,-(sp)
        move.w  fade_level(pc),d0
        bsr.w   fade_table_of
        move.w  d1,d0
        fade_one
        move.l  (sp)+,d0
.done:  rts

; fade_palette: set all 16 palette entries to these colours as they should be now.
;
; In:       a1.l  16 words
; Changes:  d0, d1, a1, a2
; Stack:    12 bytes beyond the return address
; Memory:   writes the 16 palette registers
; Interrupts: safe with them on or off
; Takes:    2,048 cycles during a fade and 456 at other times, measured in Hatari
fade_palette:
        move.w  fade_level(pc),d0
        cmpi.w  #FADE_FULL,d0
        beq.w   palette_set
        movem.l d2/a0,-(sp)
        bsr.s   fade_table_of
        lea     palette.w,a0
        moveq   #PALETTE_COLOURS-1,d2
.colour: move.w (a1)+,d0                ; as words: these are no memory for bytes
        fade_one
        move.w  d1,(a0)+
        dbra    d2,.colour
        movem.l (sp)+,d2/a0
        rts

; fade_words: colours at another brightness.
;
; In:       a1.l  colours; a0.l  where to, in memory; d2.w  how many, less 1; a2 = the table of the
;           level, from fade_table_of
; Out:      a0, a1  behind the last one
; Changes:  d0, d2
; Stack:    none beyond the return address
; Interrupts: safe with them on or off
; Takes:    62 cycles for a colour, measured in Hatari
fade_words:
        moveq   #0,d0
        lsr.w   #1,d2                   ; two at a time
        bcc.s   .one
.two:   move.b  (a1)+,d0                ; 8     red
        move.b  (a2,d0.w),(a0)+         ; 20
        move.b  (a1)+,d0                ; green and blue
        move.b  (a2,d0.w),(a0)+
.one:   move.b  (a1)+,d0
        move.b  (a2,d0.w),(a0)+
        move.b  (a1)+,d0
        move.b  (a2,d0.w),(a0)+
        dbra    d2,.two
        rts

; fade_shades: colours in every brightness, for an effect that sets its palette itself.
;
; In:       a1.l  colours; a0.l  where to; d3.w  how many
; Out:      a0  behind FADE_FULL times as many, the darkest first and themselves last
; Changes:  d0-d2, d4, a2
; Stack:    4 bytes beyond the return address
; Interrupts: safe with them on or off
fade_shades:
        moveq   #1,d4
.level: move.w  d4,d0
        bsr.s   fade_table_of
        move.w  d3,d2
        subq.w  #1,d2
        bsr.s   fade_words
        suba.w  d3,a1
        suba.w  d3,a1
        addq.w  #1,d4
        cmpi.w  #FADE_FULL,d4
        bne.s   .level
        move.w  d3,d2
        subq.w  #1,d2
.same:  move.w  (a1)+,(a0)+
        dbra    d2,.same
        rts

; fade_table_of
;
; In:       d0.w  a level, 1 to 6
; Out:      a2 = its table
; Changes:  d0
fade_table_of:
        subq.w  #1,d0
        lsl.w   #7,d0                   ; times FADE_LEVEL
        lea     fade_table(pc),a2
        adda.w  d0,a2
        rts

; fade_follow: the brightness of an effect in a frame: up at its beginning, down before
; its end.
;
; In:       d0.l  the frame of the effect, from 0; d1.l  frames it has left, from 1
; Changes:  d1, d2
; Stack:    none beyond the return address
; Memory:   writes fade_level
; Interrupts: safe with them on or off
fade_follow:
        subq.l  #1,d1
        cmp.l   d0,d1
        bls.s   .nearest
        move.l  d0,d1
.nearest:                               ; frames to the nearer end
        moveq   #FADE_FULL,d2
        cmpi.l  #FADE_TIME,d1
        bcc.s   .set
        move.b  fade_steps(pc,d1.w),d2  ; a division would take 140 cycles, and the tunnel has not got them
.set:   move.w  d2,fade_level
        rts

fade_steps:                             ; the level for each frame of a fade
fade_step       set     1
        rept    FADE_FULL-1
        dcb.b   FADE_FRAMES,fade_step
fade_step       set     fade_step+1
        endr
        even

fade_level:     dc.w    FADE_FULL
; For each level 128 bytes: what becomes of the lower byte of a colour, green and blue,
; and in the first 8 of them of red. From tools/graphics/fade.ts.
fade_table:
        incbin  "fade.tab"
        even
