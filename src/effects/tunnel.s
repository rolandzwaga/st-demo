; Effect: a flight through a textured tunnel over the whole monitor, all four borders open,
; in blocks of 4 x 4 pixels. A new picture every second frame. The colours light up on every
; beat.
;
; Which place of the texture a block shows never changes, and neither does its light.
; - The light is in planes 2 and 3. tunnel_init draws it once, dithered.
; - The texture is in planes 0 and 1. To move, it is read from another starting point. Four
;   blocks beside each other are one long for each of their 4 lines:
;       move.l  <place>(<texture for block 0>),dn       ; 16 cycles
;       or.l    <place>(<texture for block 1>),dn       ; 20, and the same for 2 and 3
;       move.l  dn,<address>(a2)                        ; 16, once for each line
;
; Drawing is one long routine without loops for each half of the picture. It also has the
; switches that open the borders. The instructions are in such an order that they fill the
; time between the switches to the last cycle. tools/graphics/tunnel.ts works that out, and
; tunnel_init writes the two routines from it.
;
; Parameter: address of the view, made by encodeView in tools/graphics/tunnel.ts
; Memory:   TUNNEL_MEMORY: two screens, four textures of 32 KiB, the code, the colours
; Screen:   all borders open
; Interrupt: tunnel_vbl
; PSG:      not used; follows music_beat and the volume of voice B, the wobble
; Per frame: tunnel_vbl, until line 308, and tunnel_frame, 400 cycles after it
; Can be ended at any frame.
;
; Uses the macros of borders.s, open_top above all.
TUNNEL_ROWS     equ     68              ; of blocks
TUNNEL_GROUPS   equ     26              ; of 4 blocks, in a row
TUNNEL_TEXELS   equ     64*64
TUNNEL_TEXTURE  equ     2*TUNNEL_TEXELS*4 ; bytes: it is there twice
TUNNEL_GLOW     equ     8               ; palettes, from a beat on
TUNNEL_COLOURS  equ     TUNNEL_GLOW*PALETTE_COLOURS ; of all of them
TUNNEL_FIRST    equ     160             ; bytes of the first line, which has no blocks
TUNNEL_LINE     equ     230             ; and of the others
TUNNEL_MIDDLE   equ     32000           ; from here everything on the screen is within 32 KiB

; Its memory:
TUNNEL_SCREEN   equ     $f800           ; bytes from the first screen to the second
TUNNEL_TEXTURES equ     2*TUNNEL_SCREEN
TUNNEL_CODE     equ     TUNNEL_TEXTURES+4*TUNNEL_TEXTURE
TUNNEL_HALF     equ     33148           ; bytes of one of the two routines: programBytes
TUNNEL_SHADES   equ     TUNNEL_CODE+2*TUNNEL_HALF ; the palettes at every brightness
TUNNEL_MEMORY   equ     TUNNEL_SHADES+FADE_FULL*TUNNEL_COLOURS*2

effect_tunnel:
        dc.l    tunnel_init
        dc.l    tunnel_frame
        dc.l    tunnel_nothing
        dc.l    tunnel_vbl
        dc.l    TUNNEL_MEMORY

; tunnel_init
;
; In:       a5.l  its memory, cleared; d0.l  the view
; Out:      a0, a1  as the contract says
; Changes:  d0-d7, a0-a4, a6
; Stack:    12 bytes beyond the return address
tunnel_init:
        move.l  d0,-(sp)

; The textures. An entry has the pixels of one block in planes 0 and 1, a word each. The
; first texture has them at the left of the word, the others 4 pixels further each time.
        movea.l a5,a0
        adda.l  #TUNNEL_TEXTURES,a0
        lea     tunnel_texture,a1
        lea     tunnel_pixels(pc),a4
        movea.l a0,a2
        adda.l  #TUNNEL_TEXELS*4,a2
        move.w  #TUNNEL_TEXELS-1,d7
.texel: moveq   #0,d0
        move.b  (a1)+,d0
        add.w   d0,d0
        add.w   d0,d0
        move.l  (a4,d0.w),d0
        move.l  d0,(a0)+
        move.l  d0,(a2)+
        dbra    d7,.texel
        lea     -TUNNEL_TEXELS*4(a0),a1
        movea.l a2,a0                   ; the next texture
        move.w  #3*2*TUNNEL_TEXELS-1,d7
.shift: move.l  (a1)+,d0                ; TUNNEL_TEXTURE behind where it is read
        lsr.l   #4,d0
        move.l  d0,(a0)+
        dbra    d7,.shift

; The light, in planes 2 and 3 of both screens.
        movea.l (sp),a1
        lea     TUNNEL_FIRST+4(a5),a0
        movea.l a0,a3
        adda.l  #TUNNEL_SCREEN,a3
        moveq   #TUNNEL_ROWS-1,d7
.row:   moveq   #TUNNEL_GROUPS-1,d6
.group: moveq   #0,d0                   ; 16 times the light of each block
        moveq   #0,d1
        moveq   #0,d2
        moveq   #0,d3
        move.b  (a1),d0
        move.b  2(a1),d1
        move.b  4(a1),d2
        move.b  6(a1),d3
        addq.l  #8,a1
        moveq   #~15,d4
        and.w   d4,d0
        and.w   d4,d1
        and.w   d4,d2
        and.w   d4,d3
        lea     tunnel_lights,a2
tunnel_at       set     0
        rept    4
        move.l  (a2,d0.w),d4
        lsl.l   #4,d4
        or.l    (a2,d1.w),d4
        lsl.l   #4,d4
        or.l    (a2,d2.w),d4
        lsl.l   #4,d4
        or.l    (a2,d3.w),d4
        addq.l  #4,a2
        move.l  d4,tunnel_at(a0)
        move.l  d4,tunnel_at(a3)
tunnel_at       set     tunnel_at+TUNNEL_LINE
        endr
        addq.l  #8,a0
        addq.l  #8,a3
        dbra    d6,.group
        lea     4*TUNNEL_LINE-8*TUNNEL_GROUPS(a0),a0
        lea     4*TUNNEL_LINE-8*TUNNEL_GROUPS(a3),a3
        dbra    d7,.row

; The code. A program byte has a register in bits 0 to 2 and in bits 3 to 5 what to do:
; 0 to 3 fetch the next block, 4 store a line, 5 something else, which bits 0 to 2 tell.
        movea.l (sp)+,a1                ; the blocks of the next group
        move.w  #TUNNEL_FIRST-TUNNEL_MIDDLE,d5 ; its address on the screen
        moveq   #TUNNEL_GROUPS,d6       ; how many are left in the row
        movea.l a5,a0
        adda.l  #TUNNEL_CODE,a0
        lea     tunnel_groups(pc),a4
        moveq   #2-1,d7
.half:  lea     tunnel_program,a2
.next:  moveq   #0,d0
        move.b  (a2)+,d0
        moveq   #7,d1
        and.w   d0,d1
        lsr.w   #3,d0
        cmpi.w  #4,d0
        beq.s   .store
        bhi.s   .other

        lsl.w   #3,d1                   ; 8 bytes for each register
        lea     (a4,d1.w),a3
        tst.w   d0
        bne.s   .begun
        move.l  a1,(a3)
        addq.l  #8,a1
        move.w  d5,4(a3)
        addq.w  #8,d5
        subq.w  #1,d6
        bne.s   .begun
        moveq   #TUNNEL_GROUPS,d6
        addi.w  #4*TUNNEL_LINE-8*TUNNEL_GROUPS,d5
.begun: movea.l (a3),a6
        move.w  (a6)+,d2
        move.l  a6,(a3)
        lsl.w   #6,d1                   ; the register, in bits 9 to 11
        add.w   d0,d0
        add.w   d0,d0
        or.w    tunnel_fetches(pc,d0.w),d1
        move.w  d1,(a0)+
        lsl.w   #2,d2
        andi.w  #TUNNEL_TEXELS*4-1,d2
        or.w    tunnel_fetches+2(pc,d0.w),d2
        move.w  d2,(a0)+
        bra.s   .next

.store: move.w  #$2540,d0               ; move.l d0,x(a2)
        or.w    d1,d0
        move.w  d0,(a0)+
        lsl.w   #3,d1
        lea     4(a4,d1.w),a3
        move.w  (a3),(a0)+
        addi.w  #TUNNEL_LINE,(a3)
        bra.s   .next

.other: lsl.w   #3,d1
        lea     tunnel_others(pc,d1.w),a3
        move.w  (a3)+,d0                ; words, less 1
.word:  move.w  (a3)+,(a0)+
        dbra    d0,.word
        cmpi.w  #5*8,d1
        bne.s   .next
        dbra    d7,.half

        lea     tunnel_palettes,a1
        movea.l a5,a0
        adda.l  #TUNNEL_SHADES,a0
        move.w  #TUNNEL_COLOURS,d3
        bsr.w   fade_shades
        move.w  #1,fade_level
        moveq   #-1,d0                  ; the first two calls of tunnel_vbl draw an upper half
        bsr.w   tunnel_prepare
        movea.l a5,a0
        movea.l tunnel_shade(pc),a1
tunnel_nothing:
        rts

; How the block of each place in a group is fetched, and what to add to its place in the
; texture. a3 and a4 point into the second and the fourth texture.
tunnel_fetches:
        dc.w    $202b,$8000             ; move.l x(a3),d0
        dc.w    $80ab,$0000             ; or.l x(a3),d0
        dc.w    $80ac,$8000             ; or.l x(a4),d0
        dc.w    $80ac,$0000

; Everything else in a program: the number of words less 1, and the instructions. The
; addresses in a0 and a1, $ffff8260 and $ffff820a, have in their bits 8 and 9 just what high
; resolution and 50 Hz need, and a5 is 0. So no data register is needed.
        cnop    0,8
tunnel_others:
        dc.w    0
        nop
        cnop    0,8
        dc.w    3-1                     ; the left border, and the stabiliser
        move.w  a0,(a0)
        nop
        move.w  a5,(a0)
        dc.w    2-1                     ; the right border
        move.w  a5,(a1)
        move.w  a1,(a1)
        cnop    0,8
        dc.w    0                       ; the lower border
        move.w  a5,(a1)
        cnop    0,8
        dc.w    0
        move.w  a1,(a1)
        cnop    0,8
        dc.w    0
        rts

; Four pixels at the left of a word in each level, a word per plane.
tunnel_pixels:
        dc.l    $00000000,$f0000000,$0000f000,$f000f000

; tunnel_frame: after each half of a picture. After the second one it is shown.
;
; In:       a5.l  its memory; d0.l  frame
; Changes:  d0-d3, a0
; Stack:    8 bytes beyond the return address
; Memory:   the video base address; what tunnel_vbl reads
; Interrupts: safe with them on. Has to be done before the next one: see borders.s
tunnel_frame:
        btst    #0,d0
        beq.s   tunnel_prepare
        movea.l tunnel_target(pc),a0
        lea     -TUNNEL_MIDDLE(a0),a0
        move.w  d0,d3
        bsr.w   screen_address
        moveq   #0,d0
        move.w  d3,d0
        ; fall through

; tunnel_prepare: everything tunnel_vbl needs in the next frame.
;
; In:       a5.l  the memory; d0.w  frame
; Changes:  d0-d2, a0
; Stack:    none beyond the return address
tunnel_prepare:
        movea.l a5,a0
        adda.l  #TUNNEL_CODE,a0
        addq.w  #1,d0
        btst    #0,d0
        beq.s   .upper
        adda.l  #TUNNEL_HALF,a0
        move.l  a0,tunnel_code
        bra.s   .colours
.upper: move.l  a0,tunnel_code

; A new picture. Forwards all the time, further when the wobble opens, and turning from side
; to side.
        lsr.w   #1,d0
        movea.l music_next,a0
        moveq   #0,d2
        move.b  PLAY_VOLUME_B(a0),d2
        lsr.w   #1,d2
        add.w   d0,d2
        add.w   d0,d2                   ; 2 texels per picture
        lsl.w   #6,d2
        moveq   #0,d1
        move.b  d0,d1
        add.w   d1,d1
        lea     tunnel_turn,a0
        add.w   (a0,d1.w),d2
        andi.w  #TUNNEL_TEXELS-1,d2
        add.w   d2,d2
        add.w   d2,d2
        movea.l a5,a0
        adda.l  #TUNNEL_TEXTURES+TUNNEL_TEXTURE,a0
        adda.w  d2,a0
        move.l  a0,tunnel_from
        lea     TUNNEL_MIDDLE(a5),a0
        btst    #0,d0
        beq.s   .screen
        adda.l  #TUNNEL_SCREEN,a0
.screen: move.l a0,tunnel_target

.colours:
        moveq   #0,d1
        move.b  music_beat,d1
        cmpi.w  #TUNNEL_GLOW-1,d1
        bls.s   .glow
        moveq   #TUNNEL_GLOW-1,d1
.glow:  move.w  fade_level(pc),d2
        subq.w  #1,d2
        lsl.w   #3,d2                   ; TUNNEL_GLOW palettes
        add.w   d2,d1
        lsl.w   #5,d1
        movea.l a5,a0
        adda.l  #TUNNEL_SHADES,a0
        adda.w  d1,a0
        move.l  a0,tunnel_shade
        rts

tunnel_code:    ds.l    1               ; the half to draw
tunnel_from:    ds.l    1               ; where the second texture begins
tunnel_target:  ds.l    1               ; the screen to draw on, and TUNNEL_MIDDLE
tunnel_shade:   ds.l    1               ; the palette
tunnel_groups:  ds.l    2*8             ; for tunnel_init: the group in each register: where
                                        ; its next block is in the view, and its next line
                                        ; on the screen

; Turns of the delay in borders_vbl: this handler does 264 cycles more before it.
TUNNEL_DELAY    equ     TOP_DELAY-22

; tunnel_vbl: level 4 interrupt handler, in place of borders_vbl, which explains the
; borders and what this needs.
;
; Changes:  nothing
; Stack:    72 bytes beyond the exception frame
; Memory:   as borders_vbl, all of the palette, and the screen that is not shown
; PAL:      as borders_vbl. It draws while lines 34 to 307 are displayed.
; Takes:    until line 308; 512 cycles for every line, of which 456 draw. 17,300 before them,
;           nearly all of it waiting for the first one. Measured in Hatari.
tunnel_vbl:
        movem.l d0-d7/a0-a6,-(sp)
        addq.l  #1,_frclock.w
        bsr.w   music_tick              ; always takes the same time
        movea.l tunnel_shade(pc),a2     ; 16
        movem.l (a2),d0-d7              ; 76
        movem.l d0-d7,palette.w         ; 76
        lea     shift_mode.w,a0         ; 8
        lea     sync_mode.w,a1          ; 8
        suba.l  a5,a5                   ; 8
        movea.l tunnel_target(pc),a2    ; 16
        movea.l tunnel_from(pc),a3      ; 16
        movea.l a3,a4                   ; 4
        adda.l  #2*TUNNEL_TEXTURE,a4    ; 16
        movea.l tunnel_code(pc),a6      ; 16
        moveq   #2,d0                   ; high resolution, 50 Hz
        moveq   #0,d1                   ; low resolution, 60 Hz
        wait_nops 2

        open_top TUNNEL_DELAY
; From here to cycle 508 of the first line it is SYNC_NOPS+2 nops, 276 cycles: 16 for this
; and 260 in which the routine draws already.
        jsr     (a6)

.done:  movem.l (sp)+,d0-d7/a0-a6
        rte
