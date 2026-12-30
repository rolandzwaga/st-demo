; Effect: the inverted cross again, solid now. It turns on an ordinary screen, 50 pictures a
; second, and below it are two words in the letters of the title. vectors.s draws it.
;
; Some pictures take longer than a frame, so it works ahead: one screen is shown, one is for the
; next frame, and the others are ready or being drawn. solid_frame draws as long as there is a
; screen to draw to, however many frames that takes, and solid_vbl does what may not wait: it
; picks the screens, sets the colours, and follows fade_level. A frame for which no new picture
; was ready is counted in frames_missed.
;
; Parameter: not used
; Memory:   SOLID_MEMORY: the screens and the tables of vectors.s, the colours of the text
; Screen:   320 x 200. The cross in planes 0 and 1, above line VECTORS_LINES; the text below it.
;           It has none of the colours 1 to 3, which are the cross's own in every picture
; Interrupt: solid_vbl
; PSG:      not used
; Per frame: solid_vbl, and a picture: 142,500 cycles on average, measured in Hatari
; Can be ended at any frame. It draws nothing any more that would not be seen.
SOLID_SHADES    equ     VECTORS_MEMORY  ; the palette in every brightness
SOLID_MEMORY    equ     (SOLID_SHADES+FADE_FULL*32+3)&-4
SOLID_TEXT_GROUPS equ   14              ; of 16 pixels
SOLID_TEXT_LINES equ    (solid_text_end-solid_text)/(8*SOLID_TEXT_GROUPS)
SOLID_TEXT_AT   equ     VECTORS_LINES*SCREEN_LINE+(20-SOLID_TEXT_GROUPS)/2*8

effect_solid:
        dc.l    solid_init
        dc.l    solid_frame
        dc.l    solid_nothing
        dc.l    solid_vbl
        dc.l    SOLID_MEMORY

; solid_next_screen: the screen after \1
solid_next_screen macro
        addq.w  #1,\1
        cmpi.w  #VECTORS_SCREENS,\1
        bne.s   .there\@
        moveq   #0,\1
.there\@:
        endm

; solid_init
;
; In:       a5.l  its memory, cleared: vectors_memory
; Out:      a0, a1  as the contract says
; Changes:  d0-d7, a2-a6
; Stack:    20 bytes beyond the return address
; Memory:   its own; the variables of vectors.s
; Takes:    3 frames with the engine's clearing of its memory, measured in Hatari
solid_init:
        bsr.w   vectors_init
        lea     vectors_memory+SOLID_TEXT_AT,a1
        moveq   #VECTORS_SCREENS-1,d2
.screen:
        lea     solid_text,a0
        moveq   #SOLID_TEXT_LINES-1,d1
.line:  rept    2*SOLID_TEXT_GROUPS
        move.l  (a0)+,(a1)+
        endr
        lea     SCREEN_LINE-8*SOLID_TEXT_GROUPS(a1),a1
        dbra    d1,.line
        lea     SCREEN_BYTES-SOLID_TEXT_LINES*SCREEN_LINE(a1),a1
        dbra    d2,.screen

        lea     loading_colours,a1
        lea     vectors_memory+SOLID_SHADES,a0
        moveq   #PALETTE_COLOURS,d3
        bsr.w   fade_shades

; A picture for every screen, so that there is a lead from the beginning. The engine shows the
; first one.
        lea     solid_ready(pc),a0
        clr.l   (a0)+                   ; solid_ready, solid_ready_screen
        clr.l   (a0)+                   ; solid_chosen, solid_chosen_screen
        move.w  #-1,(a0)                ; solid_shown
        moveq   #VECTORS_SCREENS-1,d0
.lead:  move.w  d0,-(sp)
        bsr.s   solid_picture
        move.w  (sp)+,d0
        dbra    d0,.lead

        moveq   #1,d0                   ; its colours at the first level of the fade
        bsr.w   fade_table_of
        lea     solid_pictures(pc),a1
        lea     vectors_memory+SOLID_SHADES+2,a0
        moveq   #3-1,d2
        bsr.w   fade_words
        lea     vectors_memory,a0
        lea     vectors_memory+SOLID_SHADES,a1
solid_nothing:
        rts

; solid_picture: draw the next picture.
;
; Changes:  all registers but a7
; Stack:    14 bytes beyond the return address
; Memory:   the screen at solid_ready_screen, solid_ready and what follows, solid_pictures
; Interrupts: safe
solid_picture:
        move.w  solid_ready(pc),d0
        move.w  solid_ready_screen(pc),d1
        bsr.w   vectors_draw
        lea     solid_ready(pc),a1
        move.w  solid_ready_screen(pc),d0
        move.w  d0,d1
        lsl.w   #3,d1
        lea     solid_pictures(pc),a0
        adda.w  d1,a0
        move.l  vectors_colours.w,(a0)+
        move.w  (vectors_colours+4).w,(a0)
        solid_next_screen d0
        move.w  d0,solid_ready_screen-solid_ready(a1)
        addq.w  #1,(a1)                 ; only now, as solid_vbl may take it at once
        rts

; solid_frame: draw until all screens have a picture, or enough to the end.
;
; Changes:  all registers but a7
; Stack:    18 bytes beyond the return address
solid_frame:
        move.w  solid_ready(pc),d0
        sub.w   solid_shown(pc),d0      ; the one that is seen, and those after it
        cmpi.w  #VECTORS_SCREENS,d0
        bcc.s   .done
        move.l  sequence_due,d1
        sub.l   _frclock.w,d1           ; frames that are left
        bls.s   .done
        ext.l   d0
        cmp.l   d1,d0
        bhi.s   .done
        bsr.s   solid_picture
        bra.s   solid_frame
.done:  rts

; solid_vbl: interrupt handler, level 4, once per frame: gives the picture its colours, and
; chooses the one for the next frame. The video chip fetches the address before this interrupt
; comes, so what is set here is seen a frame later.
;
; Changes:  nothing
; Stack:    40 bytes beyond the exception frame
; Memory:   _frclock, fade_level, effect_frame, frames_missed, the palette, the video base, the
;           variables below, what music_tick changes
solid_vbl:
        addq.l  #1,_frclock.w
        movem.l d0-d2/a0-a3,-(sp)
        bsr.w   music_tick
        lea     solid_ready(pc),a3
        tst.w   solid_shown-solid_ready(a3)
        bmi.s   .colours                ; the effect's time has not begun yet

; The engine is not there to do this while solid_frame is at work. No frame is missed by that.
        move.l  _frclock.w,d0
        move.l  sequence_due,d1
        sub.l   d0,d1
        bls.s   .colours                ; the effect is over
        sub.l   effect_started,d0
        move.l  d0,d2
        subq.l  #1,d2
        move.l  d2,effect_frame
        bsr.w   fade_follow

.colours:
        move.w  solid_chosen-solid_ready(a3),d0
        move.w  d0,solid_shown-solid_ready(a3)
        lea     vectors_memory+SOLID_SHADES-32,a1
        move.w  fade_level(pc),d0
        lsl.w   #5,d0
        adda.w  d0,a1
        move.w  solid_chosen_screen-solid_ready(a3),d0
        lsl.w   #3,d0
        lea     solid_pictures(pc),a0
        adda.w  d0,a0
        move.l  a0,d2
        lea     palette.w,a0
        move.w  (a1),(a0)+
        addq.l  #8,a1
        exg     d2,a1
        rept    3
        move.w  (a1)+,d1
        bsr.w   fade_colour
        move.w  d1,(a0)+
        endr
        movea.l d2,a1
        rept    6
        move.l  (a1)+,(a0)+
        endr

        move.w  solid_chosen-solid_ready(a3),d0
        addq.w  #1,d0
        cmp.w   (a3),d0
        bcc.s   .late
        move.w  d0,solid_chosen-solid_ready(a3)
        move.w  solid_chosen_screen-solid_ready(a3),d1
        solid_next_screen d1
        move.w  d1,solid_chosen_screen-solid_ready(a3)
        mulu.w  #SCREEN_BYTES,d1
        lea     vectors_memory,a0
        adda.l  d1,a0
        bsr.w   screen_address
.done:  movem.l (sp)+,d0-d2/a0-a3
        rte
.late:  move.l  sequence_due,d1         ; the picture stays, which nobody sees at the end
        sub.l   _frclock.w,d1
        subq.l  #1,d1
        ble.s   .done
        addq.l  #1,frames_missed
        bra.s   .done

solid_ready:    ds.w    1               ; pictures that are finished
solid_ready_screen: ds.w 1              ; and the screen for the next one
solid_chosen:   ds.w    1               ; the picture whose address is set
solid_chosen_screen: ds.w 1             ; and its screen
solid_shown:    ds.w    1               ; the one that is seen, -1 before the first
solid_pictures: ds.w    4*VECTORS_SCREENS ; three colours for each screen, and one that is not used
