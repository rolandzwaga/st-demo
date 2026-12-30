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
; tunnel_init writes the two routines from it. A little of each half is drawn before the
; first line. In every line a sample of the music is played as well: samples.s.
;
; Parameter: the view, made by encodeView in tools/graphics/tunnel.ts and packed: address of the
;           addresses of its words and its bytes
; Memory:   TUNNEL_MEMORY: two screens, four textures of 16 KiB, the code, the colours
; Screen:   all borders open
; Interrupt: tunnel_vbl
; PSG:      plays the samples; follows the beat and the wobble of the tune
; Per frame: tunnel_vbl, until line 308. tunnel_frame does next to nothing
; Can be ended at any frame.
;
; Uses the macros of borders.s, open_top above all.
TUNNEL_ROWS     equ     68              ; of blocks
TUNNEL_GROUPS   equ     26              ; of 4 blocks, in a row
        include "tunnel.i"              ; generated: TUNNEL_TEXELS, TUNNEL_VIEW, TUNNEL_PROGRAM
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
TUNNEL_HALF     equ     38256           ; bytes for one of the halves: programBytes
TUNNEL_BEFORE   equ     4868            ; of these, the routine for before the first line
TUNNEL_SHADES   equ     TUNNEL_CODE+2*TUNNEL_HALF ; the palettes at every brightness
; What tunnel_init unpacks is needed until it works out the colours, and lies where those go to:
tunnel_seen     equ     effect_memory+TUNNEL_SHADES ; a word per block
tunnel_texture  equ     tunnel_seen+TUNNEL_VIEW ; a byte per texel, as far as it does not repeat
tunnel_program  equ     tunnel_texture+TUNNEL_TEXELS ; a byte per instruction
TUNNEL_MEMORY   equ     (tunnel_program+TUNNEL_PROGRAM-effect_memory+3)&-4

effect_tunnel:
        dc.l    tunnel_init
        dc.l    tunnel_frame
        dc.l    samples_end
        dc.l    tunnel_vbl
        dc.l    TUNNEL_MEMORY

; tunnel_init
;
; In:       a5.l  its memory, cleared; d0.l  the view
; Out:      a0, a1  as the contract says
; Changes:  d0-d7, a0-a4, a6
; Stack:    12 bytes beyond the return address
; Takes:    75 frames for the first tunnel, measured in Hatari, while the voice speaks
tunnel_init:
        move.l  d0,-(sp)
        bsr.w   samples_begin
        movea.l (sp)+,a4
        lea     tunnel_seen,a1
        movem.l (a4),a0/a2
        bsr.w   unpack
        lea     tunnel_sums(pc),a0
        bsr.w   unpack_sums
        lea     tunnel_words,a0
        lea     tunnel_texture,a1
        lea     tunnel_bytes,a2
        bsr.w   unpack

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
        lea     tunnel_seen,a1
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
        lea     tunnel_seen,a1          ; the blocks of the next group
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
        bne.w   .next
        dbra    d7,.half

        lea     tunnel_palettes,a1
        movea.l a5,a0
        adda.l  #TUNNEL_SHADES,a0
        move.w  #TUNNEL_COLOURS,d3
        bsr.w   fade_shades
        move.w  #1,fade_level
        clr.w   tunnel_number
        movea.l a5,a0                   ; the empty second screen, until the first picture is there
        adda.l  #TUNNEL_SCREEN,a0
        movea.l a5,a1
        adda.l  #TUNNEL_SHADES+(TUNNEL_GLOW-1)*PALETTE_COLOURS*2,a1
        rts

; How the block of each place in a group is fetched, and what to add to its place in the
; texture. a3 and a4 point into the second and the fourth texture.
tunnel_fetches:
        dc.w    $202b,-TUNNEL_TEXTURE   ; move.l x(a3),d0
        dc.w    $80ab,$0000             ; or.l x(a3),d0
        dc.w    $80ac,-TUNNEL_TEXTURE   ; or.l x(a4),d0
        dc.w    $80ac,$0000

; The view has only differences when it is unpacked: for unpack_sums.
TUNNEL_SUMS     equ     (TUNNEL_VIEW/2-1)&-16
tunnel_sums:
        dc.l    tunnel_seen+TUNNEL_VIEW-2*TUNNEL_SUMS-2
        dc.w    TUNNEL_SUMS,2
        dc.l    0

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
        dc.w    0                       ; the end of a half
        rts
        cnop    0,8
        dc.w    3-1                     ; a sample. a0 is not far from the sound chip.
        move.w  (a6)+,d7
        movep.w d7,psg_select-shift_mode(a0)
        cnop    0,8
        dc.w    0                       ; the end of what is before the first line
        rts

; Four pixels at the left of a word in each level, a word per plane.
tunnel_pixels:
        dc.l    $00000000,$f0000000,$0000f000,$f000f000

; tunnel_frame: which half of which picture is next. Everything else is up to tunnel_vbl.
;
; In:       d0.l  frame
; Changes:  d0
; Stack:    none beyond the return address
; Interrupts: safe with them on. Has to be done before the next frame, or that one is lost
tunnel_frame:
        addq.w  #1,d0
        move.w  d0,tunnel_number
        rts

tunnel_number:  ds.w    1               ; the frame to draw: an upper half if it is even
; What is drawn. The lower half has to be of the same picture as the upper one, so what is worked
; out for that goes to the second pair, where nobody reads it.
tunnel_from:    ds.l    1               ; where the second texture begins
tunnel_target:  ds.l    1               ; the screen to draw on, and TUNNEL_MIDDLE
                ds.l    2
; The place of the code, 8 bytes apart, and between them room for the screens to be shown next.
tunnel_halves:  dc.l    TUNNEL_CODE,0,TUNNEL_CODE+TUNNEL_HALF,0
tunnel_groups:  ds.l    2*8             ; for tunnel_init: the group in each register: where
                                        ; its next block is in the view, and its next line
                                        ; on the screen

; What is left to wait for the top border, in turns of 12 cycles, when everything is drawn that
; is drawn before it.
TUNNEL_DELAY    equ     10

; tunnel_vbl: level 4 interrupt handler, in place of borders_vbl, which explains the
; borders and what this needs.
;
; It works out what to draw, too. There is not enough time for that behind the last line. So
; it must not take longer for one picture than for another: there are no branches but those with
; two ways that are equally long.
;
; Changes:  nothing
; Stack:    80 bytes beyond the exception frame
; Memory:   as borders_vbl, all of the palette, the video base address, the screen that is not
;           shown, the variables above, and what samples_open and samples_close change
; PAL:      as borders_vbl. It draws in lines 4 to 21, and while lines 34 to 307 are displayed.
; Takes:    until line 308; 512 cycles for every line, of which 428 draw. Measured in Hatari.
tunnel_vbl:
        samples_open
        addq.l  #1,_frclock.w
        move.l  music_next(pc),d7       ; what this frame plays
        bsr.w   music_tick              ; always takes the same time
        samples_play                    ; line 1

; Where the texture begins. Forwards all the time, further when the bass opens, and turning from
; side to side.
        lea     effect_memory,a5
        lea     tunnel_number(pc),a0
        move.w  (a0),d0
        addq.w  #1,(a0)                 ; tunnel_frame is not there yet for the second frame
        move.w  d0,d1
        lsr.w   #1,d1                   ; the picture
        movea.l d7,a0
        moveq   #0,d2
        move.b  PLAY_WOBBLE(a0),d2
        lsr.w   #1,d2
        add.w   d1,d2
        add.w   d1,d2                   ; 2 texels per picture
        lsl.w   #6,d2
        moveq   #0,d3
        move.b  d1,d3
        add.w   d3,d3
        lea     tunnel_turn,a0
        add.w   (a0,d3.w),d2
        andi.w  #TUNNEL_TEXELS-1,d2
        add.w   d2,d2
        add.w   d2,d2
        movea.l a5,a3
        adda.l  #TUNNEL_TEXTURES+TUNNEL_TEXTURE,a3
        adda.w  d2,a3

; Which screen: d4.l from the first one to it, d5.l to the other one. d3.w is 0 for an upper half,
; 8 for a lower one.
        moveq   #1,d3
        and.w   d1,d3
        neg.w   d3
        moveq   #0,d4
        move.w  d3,d4
        andi.w  #TUNNEL_SCREEN,d4
        move.l  #TUNNEL_SCREEN,d5
        sub.l   d4,d5
        lea     TUNNEL_MIDDLE(a5),a2
        adda.l  d4,a2
        moveq   #1,d3
        and.w   d0,d3
        lsl.w   #3,d3
        lea     tunnel_from(pc),a0
        move.l  a3,(a0,d3.w)
        move.l  a2,4(a0,d3.w)
        wait_nops 26
        samples_play                    ; line 2

; When its lower half is drawn, the picture is shown from the next frame on. Until then the other.
        lea     tunnel_halves(pc),a1
        move.l  d5,4(a1)
        move.l  d4,8+4(a1)
        move.l  4(a1,d3.w),d4
        move.l  a5,d5
        add.l   d4,d5
        lsr.l   #8,d5
        move.b  d5,video_base_low.w
        lsr.w   #8,d5
        move.b  d5,video_base_high.w
        move.l  (a1,d3.w),d6
        add.l   a5,d6                   ; the code

; The colours, brightest on a beat.
        rol.l   #8,d7
        moveq   #0,d1
        move.b  d7,d1                   ; frames since it
        cmpi.w  #TUNNEL_GLOW-1,d1
        bls.s   .glow                   ; 12
        moveq   #TUNNEL_GLOW-1,d1       ; or 8 and 4
.glow:  move.w  fade_level(pc),d2
        subq.w  #1,d2
        lsl.w   #3,d2                   ; TUNNEL_GLOW palettes
        add.w   d2,d1
        lsl.w   #5,d1
        movea.l a5,a1
        adda.l  #TUNNEL_SHADES,a1
        adda.w  d1,a1
        movea.l (a0),a3
        movea.l 4(a0),a2
        samples_follow
        wait_nops 1
        samples_play                    ; line 3

; Everything that is still to be called, the last first. So the way into the drawing in the first
; line takes only an rts.
        pea     .drawn(pc)
        move.l  d6,d0
        addi.l  #TUNNEL_BEFORE,d0
        move.l  d0,-(sp)
        pea     .border(pc)
        move.l  d6,-(sp)
        movem.l (a1),d0-d7
        movem.l d0-d7,palette.w
        lea     shift_mode.w,a0
        lea     sync_mode.w,a1
        suba.l  a5,a5
        movea.l a3,a4
        adda.l  #2*TUNNEL_TEXTURE,a4
        wait_nops 33
        rts

.border: moveq  #2,d0                   ; high resolution, 50 Hz
        moveq   #0,d1                   ; low resolution, 60 Hz
        open_top TUNNEL_DELAY
; From here to cycle 508 of the first line it is SYNC_NOPS+2 nops, 276 cycles: 16 for this
; and 260 in which the routine draws already.
        rts

.done:  addq.l  #8,sp                   ; the border did not open: nothing is drawn
.drawn: samples_close
