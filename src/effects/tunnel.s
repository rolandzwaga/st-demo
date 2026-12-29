; Effect: a flight through a textured tunnel, full screen, in blocks of 4 x 4 pixels.
; A new picture every second frame. The colours light up on every beat.
;
; Which place of the texture a block shows never changes. To move, the texture is
; read from another starting point. So drawing is one long routine without loops,
; TUNNEL_CODE, which tunnel_init writes: for each two blocks beside each other
;       move.l  <place>(<texture for left blocks>),d0
;       or.l    <place>(<texture for right blocks>),d0
;       movep.l d0,<address>(a2)        ; once for each of the 4 lines
; There is a texture for each of the 3 shades. A texel is a long, one byte per
; plane, as movep.l wants it. Rows and columns are there twice, so that every
; starting point has a whole texture after it.
;
; Parameter: address of the view, made by encodeView in tools/graphics/tunnel.ts
; Memory:   TUNNEL_MEMORY: two screens, six textures of 64 KiB, the code
; Screen:   320 x 200, borders closed
; Interrupt: vbl_handler
; PSG:      not used; follows music_beat and the volume of voice B, the wobble
; Per frame: see tunnel_frame
; Can be ended at any frame.
TUNNEL_PAIRS    equ     40*50           ; of blocks
TUNNEL_SIZE     equ     64              ; texels each way
TUNNEL_LEVELS   equ     5
TUNNEL_SHADES   equ     3
TUNNEL_ROW      equ     2*TUNNEL_SIZE*4 ; bytes
TUNNEL_TEXTURE  equ     2*TUNNEL_SIZE*TUNNEL_ROW
TUNNEL_GLOW     equ     8               ; palettes, from a beat on

; Its memory:
TUNNEL_LEFT     equ     2*SCREEN_BYTES  ; the textures for left blocks, a shade each
TUNNEL_RIGHT    equ     TUNNEL_LEFT+TUNNEL_SHADES*TUNNEL_TEXTURE
TUNNEL_CODE     equ     TUNNEL_RIGHT+TUNNEL_SHADES*TUNNEL_TEXTURE
TUNNEL_HALF     equ     TUNNEL_PAIRS/2*24+2
TUNNEL_MEMORY   equ     TUNNEL_CODE+2*TUNNEL_HALF

effect_tunnel:
        dc.l    tunnel_init
        dc.l    tunnel_frame
        dc.l    tunnel_shutdown
        dc.l    vbl_handler
        dc.l    TUNNEL_MEMORY

; tunnel_init
;
; In:       a5.l  its memory, cleared; d0.l  the view
; Out:      a0, a1  as the contract says
; Changes:  d0-d7, a0-a4
; Stack:    8 bytes beyond the return address
; Takes:    3.8 million cycles, 24 frames, measured in Hatari
tunnel_init:
        move.l  d0,-(sp)

; The textures.
        movea.l a5,a0
        adda.l  #TUNNEL_LEFT,a0
        lea     tunnel_pixels(pc),a4
        moveq   #1,d6                   ; first colour of the shade
.shade: lea     tunnel_texture,a1
        moveq   #TUNNEL_SIZE-1,d7
.row:   moveq   #TUNNEL_SIZE-1,d5
.texel: moveq   #0,d0
        move.b  (a1)+,d0
        add.w   d6,d0
        lsl.w   #2,d0
        move.l  (a4,d0.w),d0
        move.l  d0,(a0)+
        move.l  d0,TUNNEL_SIZE*4-4(a0)
        dbra    d5,.texel
        lea     TUNNEL_SIZE*4(a0),a0
        dbra    d7,.row
; Its rows once more, and all of it for the right blocks.
        lea     -TUNNEL_SIZE*TUNNEL_ROW(a0),a1
        movea.l a1,a2
        adda.l  #TUNNEL_SHADES*TUNNEL_TEXTURE,a2
        movea.l a2,a3
        adda.l  #TUNNEL_SIZE*TUNNEL_ROW,a3
        move.w  #TUNNEL_SIZE*TUNNEL_ROW/4-1,d7
.copy:  move.l  (a1)+,d0
        move.l  d0,(a0)+
        lsr.l   #4,d0
        move.l  d0,(a2)+
        move.l  d0,(a3)+
        dbra    d7,.copy
        addq.w  #TUNNEL_LEVELS,d6
        cmpi.w  #1+TUNNEL_SHADES*TUNNEL_LEVELS,d6
        bne.s   .shade

; The code, in two halves of 25 rows.
        movea.l (sp)+,a1
        movea.l a5,a0
        adda.l  #TUNNEL_CODE,a0
        moveq   #0,d1                   ; address on the screen
        moveq   #2-1,d7
.half:  moveq   #25-1,d6
.line:  moveq   #40-1,d5
.pair:  lea     tunnel_move(pc),a2
        bsr.s   tunnel_emit
        lea     tunnel_or(pc),a2
        bsr.s   tunnel_emit
        move.w  d1,d0
        moveq   #4-1,d2
.store: move.w  #$01ca,(a0)+            ; movep.l d0,x(a2)
        move.w  d0,(a0)+
        addi.w  #SCREEN_LINE,d0
        dbra    d2,.store
        addq.w  #1,d1                   ; the other byte of the 16 pixels, or
        btst    #0,d1
        bne.s   .same
        addq.w  #8-2,d1                 ; the next 16
.same:  dbra    d5,.pair
        addi.w  #3*SCREEN_LINE,d1
        dbra    d6,.line
        move.w  #$4e75,(a0)+            ; rts
        dbra    d7,.half

        movea.l a5,a0
        lea     tunnel_palettes+(TUNNEL_GLOW-1)*32,a1
tunnel_shutdown:
        rts

; tunnel_emit: an instruction that reads the texel of the next block.
;
; In:       a0 = the code, a1 = the view, both moved on; a2 = its form for each shade
; Changes:  d0, d3
tunnel_emit:
        move.w  (a1)+,d0
        move.w  d0,d3
        rol.w   #2,d3
        andi.w  #3,d3                   ; the shade
        add.w   d3,d3
        move.w  (a2,d3.w),(a0)+
        lsl.w   #2,d0                   ; pushes the shade out
        move.w  d0,(a0)+
        rts

tunnel_move:                            ; move.l x(a0),d0, with a0, a1, a3
        dc.w    $2028,$2029,$202b
tunnel_or:                              ; or.l x(a4),d0, with a4, a5, a6
        dc.w    $80ac,$80ad,$80ae

; Four pixels at the left of a byte in each colour, one byte per plane.
tunnel_pixels:
        dc.l    $00000000,$f0000000,$00f00000,$f0f00000
        dc.l    $0000f000,$f000f000,$00f0f000,$f0f0f000
        dc.l    $000000f0,$f00000f0,$00f000f0,$f0f000f0
        dc.l    $0000f0f0,$f000f0f0,$00f0f0f0,$f0f0f0f0

tunnel_push:    dc.w    0               ; how far the wobble moves this picture, 0 to 7

; tunnel_frame: draw the upper half of the next picture in an even frame, and the
; lower half in an odd one, after which the picture is shown.
;
; In:       a5.l  its memory; d0.l  frame
; Changes:  d0-d3, a0-a6
; Stack:    12 bytes beyond the return address
; Memory:   its own; the palette; the video base address
; Interrupts: safe with them on
; Takes:    132,700 cycles, 83% of a PAL frame, measured in Hatari
tunnel_frame:
        moveq   #0,d1
        move.b  music_beat,d1
        cmpi.w  #TUNNEL_GLOW-1,d1
        bls.s   .glow
        moveq   #TUNNEL_GLOW-1,d1
.glow:  lsl.w   #5,d1
        lea     tunnel_palettes,a1
        adda.w  d1,a1
        lea     palette.w,a0
        rept    8
        move.l  (a1)+,(a0)+
        endr

        move.l  d0,d3
        lsr.l   #1,d0                   ; number of the picture

; Where the texture starts: forwards all the time, further when the wobble opens, and
; turning from side to side. Both halves of a picture have to agree on it.
        btst    #0,d3
        bne.s   .pushed
        movea.l music_next,a0
        moveq   #0,d1
        move.b  PLAY_VOLUME_B(a0),d1
        lsr.w   #1,d1
        lea     tunnel_push(pc),a0
        move.w  d1,(a0)
.pushed:
        move.w  d0,d1
        andi.w  #$ff,d1
        add.w   d1,d1
        lea     tunnel_turn,a0
        move.w  (a0,d1.w),d1
        andi.w  #TUNNEL_SIZE-1,d1
        move.w  d0,d2
        add.w   d2,d2                   ; 2 texels per picture
        add.w   tunnel_push(pc),d2
        andi.w  #TUNNEL_SIZE-1,d2
        lsl.w   #7,d2
        add.w   d2,d1
        add.w   d1,d1
        add.w   d1,d1                   ; up to 32764

        movea.l a5,a2                   ; the screen
        btst    #0,d0
        beq.s   .screen
        adda.l  #SCREEN_BYTES,a2
.screen:
        movea.l a5,a0
        adda.l  #TUNNEL_CODE,a0
        btst    #0,d3
        beq.s   .upper
        move.l  a2,-(sp)
        adda.w  #TUNNEL_HALF,a0
.upper: move.w  d3,-(sp)
        pea     .drawn(pc)
        move.l  a0,-(sp)                ; to be jumped to by the rts below

        adda.l  #TUNNEL_LEFT,a5
        lea     (a5,d1.w),a0
        move.l  #TUNNEL_TEXTURE,d2
        movea.l a0,a1
        adda.l  d2,a1
        movea.l a1,a3
        adda.l  d2,a3
        movea.l a3,a4
        adda.l  d2,a4
        movea.l a4,a5
        adda.l  d2,a5
        movea.l a5,a6
        adda.l  d2,a6
        rts                             ; to the code

.drawn: move.w  (sp)+,d3
        btst    #0,d3
        beq.s   .done
        movea.l (sp)+,a0
        bsr.w   screen_address
.done:  rts
