; Effect: a box of 32 x 32 pixels that bounces around an ordinary screen. It is here
; to use what the picture does not: memory, two screen buffers, work in every frame,
; and the music: the background lights up on every beat.
;
; Parameter: the box's colour, 1 to 15
; Memory:   two screens and a few variables
; Screen:   320 x 200, borders closed
; Interrupt: vbl_handler
; PSG:      not used; follows music_beat
; Per frame: see box_frame
; Can be ended at any frame.
BOX_SIZE        equ     32
BOX_X_MAX       equ     286             ; the last position that fits: 48 pixels, the
BOX_Y_MAX       equ     168             ; widest it gets, from a multiple of 16

; Its memory: the screens, then:
BOX_DRAWN       equ     2*SCREEN_BYTES  ; .l x 2  where the box is in each screen, or 0
BOX_PLANES      equ     BOX_DRAWN+8     ; .l x 2  $ffff for each plane the colour has
BOX_BUFFER      equ     BOX_PLANES+8    ; .l      screen to draw in, 0 or 1
BOX_MEMORY      equ     BOX_BUFFER+4

effect_box:
        dc.l    box_init
        dc.l    box_frame
        dc.l    box_shutdown
        dc.l    vbl_handler
        dc.l    BOX_MEMORY
        dc.l    BOX_MEMORY

; box_init
;
; In:       a5.l  its memory, cleared; d0.l  colour
; Out:      a0, a1  as the contract says
; Changes:  d0-d2, a2
; Stack:    none beyond the return address
box_init:
        movea.l a5,a0
        adda.l  #BOX_PLANES,a5
        movea.l a5,a2
        moveq   #4-1,d1
.plane: lsr.w   #1,d0                   ; the lowest plane first
        scs     d2
        ext.w   d2
        move.w  d2,(a2)+
        dbra    d1,.plane
        moveq   #1,d0
        move.l  d0,BOX_BUFFER-BOX_PLANES(a5)
        lea     box_colours,a1
box_shutdown:
        rts

; box_frame: draw the box where it belongs in this frame, in the screen that is not
; shown, and have that one shown from the next frame on. The position follows from
; the frame number alone, so a missed frame does not lose the way.
;
; In:       a5.l  its memory; d0.l  frame
; Changes:  d0-d7, a0-a2, a4
; Stack:    8 bytes beyond the return address
; Memory:   its own; the video base address; colour 0
; Interrupts: safe with them on
; Takes:    about 6,220 cycles, 4% of a PAL frame, measured in Hatari
box_frame:
        moveq   #0,d1
        move.b  music_beat,d1
        lsr.w   #BEAT_SHIFT,d1
        cmpi.w  #BOX_GLOW,d1
        bls.s   .glow
        moveq   #BOX_GLOW,d1
.glow:  add.w   d1,d1
        lea     box_glow(pc),a0
        move.w  (a0,d1.w),d1
        bsr.w   fade_colour
        move.w  d1,palette.w

        move.l  d0,d1
        divu.w  #BOX_X_MAX,d0           ; 2 pixels per frame to the right, then back
        swap    d0
        add.w   d0,d0
        cmpi.w  #BOX_X_MAX,d0
        bls.s   .right
        subi.w  #2*BOX_X_MAX,d0
        neg.w   d0
.right: divu.w  #2*BOX_Y_MAX,d1         ; 1 pixel per frame down, then up
        swap    d1
        cmpi.w  #BOX_Y_MAX,d1
        bls.s   .down
        subi.w  #2*BOX_Y_MAX,d1
        neg.w   d1
.down:

; a4 = the screen to draw in, a2 = where to remember the box
        movea.l a5,a4
        adda.l  #BOX_DRAWN,a5           ; a5 = the variables from here on
        movea.l a5,a2
        tst.l   BOX_BUFFER-BOX_DRAWN(a5)
        beq.s   .first
        adda.w  #SCREEN_BYTES,a4
        addq.l  #4,a2
.first: eori.l  #1,BOX_BUFFER-BOX_DRAWN(a5)

; Take away the one it has.
        move.l  (a2),d2
        beq.s   .draw
        movea.l d2,a0
        moveq   #0,d2
        moveq   #BOX_SIZE-1,d3
.erase: move.l  d2,(a0)+
        move.l  d2,(a0)+
        move.l  d2,(a0)+
        move.l  d2,(a0)+
        move.l  d2,(a0)+
        move.l  d2,(a0)+
        lea     SCREEN_LINE-24(a0),a0
        dbra    d3,.erase

.draw:  mulu.w  #SCREEN_LINE,d1
        lea     (a4,d1.l),a0
        move.w  d0,d1
        lsr.w   #4,d1
        lsl.w   #3,d1
        adda.w  d1,a0                   ; the group of 16 pixels it starts in
        move.l  a0,(a2)

; One line of it, 3 groups of 4 planes, in d2-d7. The first group has the right
; end of a full word, the third the rest of it.
        andi.w  #15,d0
        moveq   #-1,d2
        lsr.w   d0,d2
        move.w  d2,d6
        not.w   d6
        move.w  d2,d0
        swap    d2
        move.w  d0,d2
        move.w  d6,d0
        swap    d6
        move.w  d0,d6
        move.l  d2,d3
        move.l  d6,d7
        movem.l BOX_PLANES-BOX_DRAWN(a5),d4-d5
        and.l   d4,d2
        and.l   d5,d3
        and.l   d4,d6
        and.l   d5,d7
        moveq   #BOX_SIZE-1,d0
.line:  movem.l d2-d7,(a0)
        lea     SCREEN_LINE(a0),a0
        dbra    d0,.line

        movea.l a4,a0
        bra.w   screen_address

; The background for each frame after a beat; the last one stays.
BOX_GLOW        equ     6
box_glow:
        dc.w    $0357,$0246,$0235,$0135,$0124,$0024,$0013

box_colours:
        dc.w    $0013,$0777,$0700,$0070,$0007,$0770,$0077,$0707
        dc.w    $0111,$0222,$0333,$0444,$0555,$0666,$0730,$0037
