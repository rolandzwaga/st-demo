; Effect: the inverted cross again, solid now. It turns on an ordinary screen, 50 pictures a
; second, and below it are two words in the letters of the title. vectors.s draws it.
;
; Some pictures take longer than a frame, so it works ahead: one screen is shown, one is for the
; next frame, and the others are ready or being drawn. solid_frame draws as long as there is a
; screen to draw to, however many frames that takes, and solid_vbl does what may not wait: it
; picks the screens, sets the colours, and follows fade_level. A frame for which no new picture
; was ready is counted in frames_missed.
;
; The cross throws its light on the letters: they get brighter and darker with those of its walls that
; do not face up. That is only a matter of the palette. And once, on a snare, the text is struck: for
; some pictures it says something else.
;
; Now and then the reception is bad. For some pictures bands of white noise lie over the cross. They
; are in plane 2, which it does not use, so they can be wiped off again without harm. And sometimes there
; is nothing but noise: then solid_vbl shows a part of the noise instead of the picture, every time
; another one. solid_breaks says when.
;
; Parameter: not used
; Memory:   SOLID_MEMORY: the screens, the tables of vectors.s and what crash.s has. And solid_spare
; Screen:   320 x 200. The cross in planes 0 and 1, above line VECTORS_LINES; the text below it.
;           It has none of the colours 1 to 3, which are the cross's own in every picture
; Interrupt: solid_vbl
; PSG:      not used; looks at where the tune is
; Per frame: solid_vbl, and a picture: 142,500 cycles on average, measured in Hatari
; Can be ended at any frame. It draws nothing any more that would not be seen.
        include "solid.i"               ; generated: where the parts of what is unpacked are
SOLID_BLACK     equ     VECTORS_MEMORY  ; a black palette
SOLID_NOISE     equ     (SOLID_BLACK+2*PALETTE_COLOURS+255)&-256 ; planes 0 to 2 are noise
SOLID_NOISE_PAGES equ   16              ; of 256 bytes: at so many places a screen of it can begin
SOLID_NOISE_BYTES equ   SCREEN_BYTES+(SOLID_NOISE_PAGES-1)*256
SOLID_NOISE_BLOCK equ   8192            ; then it repeats, which nobody sees: 51.2 lines
SOLID_MEMORY    equ     CRASH_END       ; crash.s goes on where this ends
SOLID_TEXT_GROUPS equ   14              ; of 16 pixels
SOLID_TEXT_LINES equ    31
SOLID_TEXT_AT   equ     VECTORS_LINES*SCREEN_LINE+(20-SOLID_TEXT_GROUPS)/2*8
SOLID_OTHER     equ     6               ; the first group in which the other text differs
SOLID_OTHER_GROUPS equ  SOLID_TEXT_GROUPS-SOLID_OTHER
SOLID_METAL     equ     7               ; the first colour of the letters, and how many they have
SOLID_METALS    equ     8
SOLID_LIGHTS    equ     16              ; levels of light on them
SOLID_TWIST     equ     3798            ; the frame of the tune in which the text is struck
; For each screen, 32 bytes:
SOLID_COLOURS   equ     0               ; 3 .w  colours 1 to 3 of its picture
SOLID_LIGHT     equ     6               ; .w  the light on the letters
SOLID_LINES     equ     8               ; .l  the lines that have the other text, the first one in bit 31
SOLID_BANDS     equ     12              ; .l  two bands of noise: first line and lines, a byte each
SOLID_SNOW      equ     16              ; .w  not 0 if noise is shown instead: from which page on
SOLID_PICTURE   equ     32
; The last picture. It freezes, and crash.s has the rest of the time.
SOLID_LAST      equ     404
SOLID_LAST_SCREEN equ   4               ; the rest of 404 by VECTORS_SCREENS
; What solid_breaks has for a picture, 8 bytes:
BREAK_PICTURE   equ     0               ; .w
BREAK_SNOW      equ     2               ; .b
BREAK_NOISE     equ     3               ; .b  the page from which the bands take theirs
BREAK_BANDS     equ     4               ; .l

effect_solid:
        dc.l    solid_init
        dc.l    solid_frame
        dc.l    samples_end             ; the end of RAM is for the samples of the plasma: crash_frame
        dc.l    solid_vbl
        dc.l    SOLID_MEMORY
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
; Takes:    12 frames from the end of the effect before it to the first picture, measured in Hatari
solid_init:
        movea.l #solid_words_there,a0
        movea.l #solid_unpacked,a1
        movea.l #solid_bytes_there,a2
        bsr.w   unpack
        lea     solid_sums(pc),a0
        bsr.w   unpack_sums
        bsr.w   vectors_init
        bsr.w   solid_noise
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

; A picture for every screen, so that there is a lead from the beginning. The engine shows the
; first one.
        lea     solid_ready(pc),a0
        clr.l   (a0)+                   ; solid_ready, solid_ready_screen
        clr.l   (a0)+                   ; solid_chosen, solid_chosen_screen
        move.w  #-1,(a0)+               ; solid_shown
        move.w  #-1,(a0)+               ; solid_glow
        move.w  #$7fff,(a0)             ; solid_struck
        move.l  #solid_breaks,solid_break
        bsr.w   crash_init
        lea     solid_pictures(pc),a0
        moveq   #VECTORS_SCREENS-1,d0
.same:  clr.l   SOLID_LINES(a0)
        clr.l   SOLID_BANDS(a0)
        clr.w   SOLID_SNOW(a0)
        lea     SOLID_PICTURE(a0),a0
        dbra    d0,.same
        moveq   #VECTORS_SCREENS-1,d0
.lead:  move.w  d0,-(sp)
        bsr.w   solid_picture
        move.w  (sp)+,d0
        dbra    d0,.lead

        lea     vectors_memory,a0
        lea     vectors_memory+SOLID_BLACK,a1 ; solid_vbl sets the colours
solid_nothing:
        rts

solid_sums:                             ; the tables of vectors.s are differences: for unpack_sums
        dc.l    solid_unpacked+SOLID_TEXT_PART-2*VECTORS_NEAR_SUMS-2
        dc.w    VECTORS_NEAR_SUMS,2
        dc.l    0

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
        move.w  solid_ready_screen(pc),d0
        lsl.w   #5,d0
        lea     solid_pictures(pc),a3
        adda.w  d0,a3
        move.l  vectors_colours.w,(a3)
        move.w  (vectors_colours+4).w,SOLID_COLOURS+4(a3)

; The light that falls on the letters: from the walls that face to the side, or those to the front,
; whichever catch more. It follows by one level per picture, as another wall may come into sight.
        move.w  vectors_lit.w,d0
        cmp.w   (vectors_lit+4).w,d0
        bge.s   .side
        move.w  (vectors_lit+4).w,d0
.side:  subi.w  #1024,d0
        bpl.s   .bright
        moveq   #0,d0
.bright: lsr.w  #6,d0
        cmpi.w  #SOLID_LIGHTS-1,d0
        bls.s   .level
        moveq   #SOLID_LIGHTS-1,d0
.level: lea     solid_ready(pc),a2
        move.w  solid_glow-solid_ready(a2),d1
        bmi.s   .lit                    ; the first one
        cmp.w   d1,d0
        beq.s   .lit
        bgt.s   .up
        subq.w  #2,d1
.up:    addq.w  #1,d1
        move.w  d1,d0
.lit:   move.w  d0,solid_glow-solid_ready(a2)

; Which lines of the text say something else.
        moveq   #0,d1
        move.w  (a2),d2
        sub.w   solid_struck-solid_ready(a2),d2
        bmi.s   .plain
        cmpi.w  #SOLID_STRIKES,d2
        bcc.s   .plain
        lsl.w   #2,d2
        lea     solid_twist(pc),a0
        move.l  (a0,d2.w),d1
        moveq   #-1,d2
        cmp.l   d2,d1
        beq.s   .plain
        moveq   #SOLID_LIGHTS-1,d0      ; while it is torn it glows
.plain: move.w  d0,SOLID_LIGHT(a3)
        cmp.l   SOLID_LINES(a3),d1
        beq.s   .written
        move.l  d1,SOLID_LINES(a3)
        movea.l vectors_screen.w,a1
        adda.w  #SOLID_TEXT_AT+8*SOLID_OTHER,a1
        bsr.w   solid_write
.written:

; Whether the reception is bad.
        moveq   #0,d3                   ; the bands of noise
        moveq   #0,d4                   ; the page of noise that is shown instead
        moveq   #0,d5                   ; and the one the bands take theirs from
        movea.l solid_break(pc),a0
        move.w  solid_ready(pc),d0
        cmp.w   BREAK_PICTURE(a0),d0
        bne.s   .clear
        move.b  BREAK_SNOW(a0),d4
        move.b  BREAK_NOISE(a0),d5
        move.l  BREAK_BANDS(a0),d3
        addq.l  #8,a0
        move.l  a0,solid_break
.clear: move.w  d4,SOLID_SNOW(a3)
        move.l  SOLID_BANDS(a3),d6
        move.l  d3,SOLID_BANDS(a3)
        moveq   #0,d2
        bsr.s   solid_wipe              ; the last ones on this screen
        bsr.s   solid_wipe
        move.l  d3,d6
        lsl.l   #8,d5
        lea     vectors_memory+SOLID_NOISE,a0
        adda.l  d5,a0
        bsr.w   solid_band
        bsr.w   solid_band
        lea     solid_ready(pc),a1
        move.w  solid_ready_screen(pc),d0
        solid_next_screen d0
        move.w  d0,solid_ready_screen-solid_ready(a1)
        addq.w  #1,(a1)                 ; only now, as solid_vbl may take it at once
        rts

; solid_band_place: where the next band is. Ends the caller if it has no lines.
;
; In:       d6.l  its first line and how many it has in the highest two bytes
; Out:      a1.l  its first word in plane 2; d0.w  its lines, less 1; d6.l  the next band
; Changes:  d1
solid_band_place macro
        rol.l   #8,d6
        moveq   #0,d1
        move.b  d6,d1
        rol.l   #8,d6
        moveq   #0,d0
        move.b  d6,d0
        subq.w  #1,d0
        bmi.w   \1
        mulu.w  #SCREEN_LINE,d1
        movea.l vectors_screen.w,a1
        lea     4(a1,d1.l),a1
        endm

; solid_wipe: plane 2 of a band of lines gets empty.
;
; In:       d2.w = 0; d6.l  as solid_band_place says
; Out:      d6.l  the next band
; Changes:  d0, d1, a1
; Stack:    none beyond the return address
; Interrupts: safe
; Takes:    about 270 cycles for each line, by the 68000's nominal figures
solid_wipe:
        solid_band_place .none
.line:
group   set     0
        rept    20
        move.w  d2,group(a1)
group   set     group+8
        endr
        lea     SCREEN_LINE(a1),a1
        dbra    d0,.line
.none:  rts

; solid_band: noise in plane 2 of a band of lines.
;
; In:       a0.l  the noise; d6.l  as solid_band_place says
; Out:      a0.l  the noise that follows; d6.l  the next band
; Changes:  d0, d1, a1
; Stack:    none beyond the return address
; Interrupts: safe
; Takes:    about 430 cycles for each line, by the 68000's nominal figures
solid_band:
        solid_band_place .none
.line:
group   set     0
        rept    20
        move.w  group+4(a0),group(a1)
group   set     group+8
        endr
        lea     SCREEN_LINE(a0),a0
        lea     SCREEN_LINE(a1),a1
        dbra    d0,.line
.none:  rts

; solid_noise: make the noise. Half of the pixels are lit: they have colour 5 or 6.
;
; Changes:  d0-d5, a0, a1
; Stack:    none beyond the return address
; Interrupts: safe
; Takes:    about a frame and a half, by the 68000's nominal figures
solid_noise:
        lea     vectors_memory+SOLID_NOISE,a0
        movea.l a0,a1
        move.l  #$5afec0de,d0
        move.l  #$13579bdf,d1
        moveq   #0,d5
        move.w  #SOLID_NOISE_BLOCK/8-1,d2
.group: rol.l   #5,d0
        add.l   d1,d0
        eor.l   d0,d1
        move.l  d0,d3
        swap    d3
        and.w   d0,d3
        move.w  d3,(a1)+                ; plane 0
        eor.w   d0,d3
        move.w  d3,(a1)+                ; plane 1: where plane 0 is not
        move.w  d0,(a1)+                ; plane 2: both
        move.w  d5,(a1)+
        dbra    d2,.group
        move.w  #(SOLID_NOISE_BYTES-SOLID_NOISE_BLOCK)/16-1,d2
.again: rept    4
        move.l  (a0)+,(a1)+
        endr
        dbra    d2,.again
        rts

; Picture by picture from when it is struck: SOLID_LINES.
solid_twist:
        dc.l    $f0f00ff0,$0ff0f00f,$ccf333cc
        dcb.l   12,-1
        dc.l    $ccf333cc,$0ff0f00f,$f0f00ff0
SOLID_STRIKES   equ     (*-solid_twist)/4

; solid_write: the part of the text that can change.
;
; In:       d1.l  the lines that have the other text, the first one in bit 31; a1.l  where to
; Changes:  d0-d1, a0-a2
; Stack:    none beyond the return address
; Interrupts: safe
; Takes:    about 12,000 cycles, by the 68000's nominal figures
solid_write:
        lea     solid_text+8*SOLID_OTHER,a0
        lea     solid_text+SOLID_TEXT_LINES*SOLID_TEXT_GROUPS*8,a2
        moveq   #SOLID_TEXT_LINES-1,d0
.line:  add.l   d1,d1
        bcs.s   .other
        rept    2*SOLID_OTHER_GROUPS
        move.l  (a0)+,(a1)+
        endr
        lea     8*SOLID_OTHER_GROUPS(a2),a2
        lea     8*SOLID_OTHER(a0),a0
        lea     SCREEN_LINE-8*SOLID_OTHER_GROUPS(a1),a1
        dbra    d0,.line
        rts
.other: rept    2*SOLID_OTHER_GROUPS
        move.l  (a2)+,(a1)+
        endr
        lea     8*SOLID_TEXT_GROUPS(a0),a0
        lea     SCREEN_LINE-8*SOLID_OTHER_GROUPS(a1),a1
        dbra    d0,.line
        rts

; solid_frame: draw until all screens have a picture, or enough to the end.
;
; Changes:  all registers but a7
; Stack:    18 bytes beyond the return address
solid_frame:
        move.w  solid_ready(pc),d0
        cmpi.w  #SOLID_LAST+1,d0
        beq.w   crash_frame
        sub.w   solid_shown(pc),d0      ; the one that is seen, and those after it
        cmpi.w  #VECTORS_SCREENS,d0
        bcc.s   .done
        move.l  sequence_due,d1
        sub.l   _frclock.w,d1           ; frames that are left
        bls.s   .done
        ext.l   d0
        cmp.l   d1,d0
        bhi.s   .done
        bsr.w   solid_picture
        bra.s   solid_frame
.done:  rts

; solid_vbl: interrupt handler, level 4, once per frame: gives the picture its colours, and
; chooses the one for the next frame. The video chip fetches the address before this interrupt
; comes, so what is set here is seen a frame later.
;
; Changes:  nothing
; Stack:    44 bytes beyond the exception frame
; Memory:   _frclock, fade_level, effect_frame, frames_missed, the palette, the video base, the
;           variables below, what music_tick changes
solid_vbl:
        addq.l  #1,_frclock.w
        movem.l d0-d2/a0-a3,-(sp)
        bsr.w   music_tick
        lea     solid_ready(pc),a3
        tst.w   solid_shown-solid_ready(a3)
        bpl.s   .begun
        bsr.w   music_position          ; the effect's time has not begun yet
        neg.w   d0                      ; the first picture came with the frame before that one
        addi.w  #SOLID_TWIST+1,d0
        move.w  d0,solid_struck-solid_ready(a3)
        bra.s   .colours
.begun: bsr.w   solid_follow
.colours:
        move.w  solid_chosen-solid_ready(a3),d0
        move.w  d0,solid_shown-solid_ready(a3)
        bsr.w   solid_palette

        move.w  solid_chosen-solid_ready(a3),d0
        addq.w  #1,d0
        cmp.w   (a3),d0
        bcc.s   .late
        move.w  d0,solid_chosen-solid_ready(a3)
        move.w  solid_chosen_screen-solid_ready(a3),d1
        solid_next_screen d1
        move.w  d1,solid_chosen_screen-solid_ready(a3)
        move.w  d1,d0
        lsl.w   #5,d0
        lea     solid_pictures(pc),a0
        moveq   #0,d2
        move.w  SOLID_SNOW(a0,d0.w),d2
        beq.s   .picture
        lsl.l   #8,d2
        lea     vectors_memory+SOLID_NOISE,a0
        adda.l  d2,a0
        bra.s   .address
.picture:
        mulu.w  #SCREEN_BYTES,d1
        lea     vectors_memory,a0
        adda.l  d1,a0
.address:
        bsr.w   screen_address
.done:  movem.l (sp)+,d0-d2/a0-a3
        rte
.late:  subq.w  #1,d0
        cmpi.w  #SOLID_LAST,d0
        bne.s   .missed
        move.l  #crash_vbl,vbl_vector.w ; it stays, on purpose
        bra.s   .done
.missed:
        addq.l  #1,frames_missed
        bra.s   .done

; solid_follow: what the engine cannot do while solid_frame is at work: count the effect's frames, and
; set fade_level. No frame is missed by that.
;
; Changes:  d0-d2
; Stack:    4 bytes beyond the return address
; Memory:   effect_frame, fade_level
solid_follow:
        move.l  _frclock.w,d0
        move.l  sequence_due,d1
        sub.l   d0,d1
        bls.s   .over
        sub.l   effect_started,d0
        move.l  d0,d2
        subq.l  #1,d2
        move.l  d2,effect_frame
        bra.w   fade_follow
.over:  rts

; solid_palette: the colours of the picture on solid_chosen_screen, as bright as fade_level says.
;
; Changes:  d0-d2, a0-a2
; Stack:    16 bytes beyond the return address
; Memory:   colours 1 to 14 of the palette
solid_palette:
        move.w  solid_chosen_screen(pc),d0
        lsl.w   #5,d0
        lea     solid_pictures(pc),a1
        adda.w  d0,a1
        lea     (palette+2).w,a0
        moveq   #3-1,d2
        bsr.s   solid_colours
        move.w  (a1),d0                 ; SOLID_LIGHT
        lea     solid_whites(pc),a1     ; the noise
        moveq   #3-1,d2
        bsr.s   solid_colours
        lsl.w   #4,d0
        lea     solid_lights,a1
        adda.w  d0,a1
        moveq   #SOLID_METALS-1,d2
        ; fall through

; solid_colours: set some of the colours as they should be now.
;
; In:       a1.l  the colours; a0.l  the first register; d2.w  how many, less 1
; Changes:  d1, d2, a0, a1, a2
; Stack:    12 bytes beyond the return address
solid_colours:
        move.w  (a1)+,d1
        bsr.w   fade_colour
        move.w  d1,(a0)+
        dbra    d2,solid_colours
        rts

solid_whites:   dc.w    $0666,$0777,$0444 ; colours 4 to 6
solid_ready:    ds.w    1               ; pictures that are finished
solid_ready_screen: ds.w 1              ; and the screen for the next one
solid_chosen:   ds.w    1               ; the picture whose address is set
solid_chosen_screen: ds.w 1             ; and its screen
solid_shown:    ds.w    1               ; the one that is seen, -1 before the first
solid_glow:     ds.w    1               ; the light on the letters in the last picture, -1 before the first
solid_struck:   ds.w    1               ; the picture in which the text is struck
solid_break:    ds.l    1               ; in solid_breaks: the next picture with bad reception
solid_pictures: ds.b    SOLID_PICTURE*VECTORS_SCREENS
